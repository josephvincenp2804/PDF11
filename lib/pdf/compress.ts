import { PDFDocument } from "pdf-lib";
import { percentSaved } from "@/lib/utils";
import {
  canvasToBlob,
  closePdfDocument,
  openPdfDocument,
  releaseCanvas,
  renderPageToCanvas,
} from "./pdfjs-loader";
import type {
  CompressionAttempt,
  CompressionOptions,
  CompressionResult,
} from "./types";

const PRESET_CONFIG = {
  extreme: { scale: 0.9, quality: 0.42 },
  recommended: { scale: 1.35, quality: 0.65 },
  low: { scale: 1.8, quality: 0.84 },
} as const;

// DPI scale ladder (relative to 72pt PDF units; e.g., 1.5 ≈ 108 DPI, 2.0 ≈ 144 DPI)
const TARGET_SCALE_LADDER = [2.0, 1.5, 1.25, 1.0, 0.82, 0.68, 0.54, 0.42, 0.32];
const MAX_CACHED_PIXELS = 42_000_000; // Safe browser canvas RAM budget

interface CachedPageCanvas {
  canvas: HTMLCanvasElement;
  pageWidthPt: number;
  pageHeightPt: number;
}

function checkAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException("Compression cancelled.", "AbortError");
  }
}

async function stripAndResavePdf(
  bytes: Uint8Array,
  stripMetadata: boolean
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: false });
  if (stripMetadata) {
    doc.setTitle("");
    doc.setAuthor("");
    doc.setSubject("");
    doc.setKeywords([]);
    doc.setProducer("PDF11");
    doc.setCreator("PDF11");
  }
  const saved = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes: saved, pageCount: doc.getPageCount() };
}

async function buildPdfFromCanvases(
  pages: CachedPageCanvas[],
  quality: number,
  stripMetadata: boolean,
  signal?: AbortSignal
): Promise<Uint8Array> {
  const outDoc = await PDFDocument.create();
  if (stripMetadata) {
    outDoc.setProducer("PDF11");
    outDoc.setCreator("PDF11");
  }

  for (const item of pages) {
    checkAborted(signal);
    const jpegBlob = await canvasToBlob(item.canvas, "image/jpeg", quality);
    const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
    const embedded = await outDoc.embedJpg(jpegBytes);
    const page = outDoc.addPage([item.pageWidthPt, item.pageHeightPt]);
    page.drawImage(embedded, {
      x: 0,
      y: 0,
      width: item.pageWidthPt,
      height: item.pageHeightPt,
    });
  }

  return outDoc.save({ useObjectStreams: true, addDefaultPage: false });
}

function freeCachedCanvases(pages: CachedPageCanvas[]): void {
  for (const p of pages) {
    releaseCanvas(p.canvas);
  }
  pages.length = 0;
}

/**
 * Compresses a PDF completely client-side using either presets or an iterative
 * target-byte algorithm (scale ladder + binary search over JPEG quality).
 */
export async function compressPdf(
  inputBytes: Uint8Array,
  options: CompressionOptions
): Promise<CompressionResult> {
  const originalBytes = inputBytes.byteLength;
  const {
    preset,
    targetBytes,
    grayscale = false,
    stripMetadata = true,
    onProgress,
    signal,
  } = options;

  const attempts: CompressionAttempt[] = [];
  checkAborted(signal);

  // Fast structural pass for target mode (preserves vectors if already small enough)
  if (preset === "target" && targetBytes && targetBytes > 0) {
    onProgress?.({
      percent: 5,
      label: "Analyzing PDF structure…",
      detail: "Checking if lossless optimization hits your target",
    });

    try {
      const structural = await stripAndResavePdf(inputBytes, stripMetadata);
      if (structural.bytes.byteLength <= targetBytes && !grayscale) {
        onProgress?.({ percent: 100, label: "Target reached losslessly!" });
        return {
          bytes: structural.bytes,
          originalBytes,
          compressedBytes: structural.bytes.byteLength,
          savedPercent: percentSaved(originalBytes, structural.bytes.byteLength),
          pageCount: structural.pageCount,
          targetBytes,
          targetMet: true,
          usedScale: 1,
          usedQuality: 1,
          method: "structural",
          attempts: [{ dpiScale: 1, quality: 1, bytes: structural.bytes.byteLength }],
        };
      }
    } catch {
      // Proceed to raster compression if structural save fails
    }
  }

  const pdfDoc = await openPdfDocument(inputBytes);
  const pageCount = pdfDoc.numPages;

  try {
    // ── PRESET MODE ────────────────────────────────────────────────────────────
    if (preset !== "target" || !targetBytes || targetBytes <= 0) {
      const cfg = PRESET_CONFIG[preset === "target" ? "recommended" : preset];
      onProgress?.({
        percent: 10,
        label: "Rendering pages for compression…",
        detail: `${pageCount} page${pageCount === 1 ? "" : "s"}`,
      });

      const outDoc = await PDFDocument.create();
      if (stripMetadata) {
        outDoc.setProducer("PDF11");
        outDoc.setCreator("PDF11");
      }

      for (let p = 1; p <= pageCount; p++) {
        checkAborted(signal);
        const { canvas, pageWidthPt, pageHeightPt } = await renderPageToCanvas(
          pdfDoc,
          p,
          cfg.scale,
          { grayscale, maxDimension: 3000 }
        );
        const blob = await canvasToBlob(canvas, "image/jpeg", cfg.quality);
        releaseCanvas(canvas);

        const imgBytes = new Uint8Array(await blob.arrayBuffer());
        const embedded = await outDoc.embedJpg(imgBytes);
        const page = outDoc.addPage([pageWidthPt, pageHeightPt]);
        page.drawImage(embedded, {
          x: 0,
          y: 0,
          width: pageWidthPt,
          height: pageHeightPt,
        });

        onProgress?.({
          percent: Math.round(10 + (p / pageCount) * 85),
          label: `Compressing page ${p} of ${pageCount}…`,
        });
      }

      const compressed = await outDoc.save({
        useObjectStreams: true,
        addDefaultPage: false,
      });

      attempts.push({
        dpiScale: cfg.scale,
        quality: cfg.quality,
        bytes: compressed.byteLength,
      });

      // Keep original if preset produced a larger file (unless user asked for grayscale)
      if (!grayscale && compressed.byteLength >= originalBytes) {
        onProgress?.({ percent: 100, label: "Original file is already optimal" });
        return {
          bytes: inputBytes.slice(),
          originalBytes,
          compressedBytes: originalBytes,
          savedPercent: 0,
          pageCount,
          targetMet: true,
          usedScale: 1,
          usedQuality: 1,
          method: "original",
          attempts,
        };
      }

      onProgress?.({ percent: 100, label: "Compression complete" });
      return {
        bytes: compressed,
        originalBytes,
        compressedBytes: compressed.byteLength,
        savedPercent: percentSaved(originalBytes, compressed.byteLength),
        pageCount,
        targetMet: true,
        usedScale: cfg.scale,
        usedQuality: cfg.quality,
        method: "rasterized",
        attempts,
      };
    }

    // ── TARGET KB/MB ITERATIVE MODE ───────────────────────────────────────────
    // Estimate a smart starting scale based on target bytes per page
    const targetPerPage = targetBytes / Math.max(pageCount, 1);
    let startIdx = 0;
    if (targetPerPage < 15_000) startIdx = 5;
    else if (targetPerPage < 30_000) startIdx = 4;
    else if (targetPerPage < 55_000) startIdx = 3;
    else if (targetPerPage < 110_000) startIdx = 2;
    else if (targetPerPage < 220_000) startIdx = 1;

    const ladder = TARGET_SCALE_LADDER.slice(startIdx);
    const totalLadderSteps = ladder.length;

    let bestCandidate: {
      bytes: Uint8Array;
      scale: number;
      quality: number;
    } | null = null;

    let smallestCandidate: {
      bytes: Uint8Array;
      scale: number;
      quality: number;
    } | null = null;

    for (let sIdx = 0; sIdx < totalLadderSteps; sIdx++) {
      checkAborted(signal);
      const scale = ladder[sIdx];
      const baseProgress = 12 + (sIdx / totalLadderSteps) * 78;

      onProgress?.({
        percent: Math.round(baseProgress),
        label: `Optimizing at ${Math.round(scale * 72)} DPI…`,
        detail: `Target: ${Math.round(targetBytes / 1024)} KB`,
      });

      // Render pages for this scale once, reuse across binary-search JPEG quality iterations
      const cachedPages: CachedPageCanvas[] = [];
      let totalPixels = 0;
      let exceededMemoryBudget = false;

      for (let p = 1; p <= pageCount; p++) {
        checkAborted(signal);
        const rendered = await renderPageToCanvas(pdfDoc, p, scale, {
          grayscale,
          maxDimension: 2600,
        });
        totalPixels += rendered.canvas.width * rendered.canvas.height;
        cachedPages.push(rendered);
        if (totalPixels > MAX_CACHED_PIXELS) {
          exceededMemoryBudget = true;
          break;
        }
      }

      if (exceededMemoryBudget) {
        freeCachedCanvases(cachedPages);
        continue;
      }

      try {
        // First check lowest reasonable quality at this scale — if still too big, step down DPI immediately
        const minQuality = 0.14;
        const maxQuality = 0.9;

        const minBytes = await buildPdfFromCanvases(
          cachedPages,
          minQuality,
          stripMetadata,
          signal
        );
        attempts.push({
          dpiScale: scale,
          quality: minQuality,
          bytes: minBytes.byteLength,
        });

        if (!smallestCandidate || minBytes.byteLength < smallestCandidate.bytes.byteLength) {
          smallestCandidate = { bytes: minBytes, scale, quality: minQuality };
        }

        if (minBytes.byteLength > targetBytes) {
          // Even lowest JPEG quality at this scale exceeds target; move to smaller scale
          continue;
        }

        // It fits! Now binary-search JPEG quality upward to maximize crispness under targetBytes
        let lo = minQuality;
        let hi = maxQuality;
        let bestAtScale = { bytes: minBytes, quality: minQuality };

        for (let iter = 0; iter < 5; iter++) {
          checkAborted(signal);
          const mid = Number(((lo + hi) / 2).toFixed(3));
          const candidateBytes = await buildPdfFromCanvases(
            cachedPages,
            mid,
            stripMetadata,
            signal
          );
          attempts.push({
            dpiScale: scale,
            quality: mid,
            bytes: candidateBytes.byteLength,
          });

          onProgress?.({
            percent: Math.round(baseProgress + ((iter + 1) / 5) * 14),
            label: `Dialing quality (${Math.round(mid * 100)}%) at ${Math.round(scale * 72)} DPI…`,
            detail: `${Math.round(candidateBytes.byteLength / 1024)} KB / ${Math.round(targetBytes / 1024)} KB target`,
          });

          if (candidateBytes.byteLength <= targetBytes) {
            bestAtScale = { bytes: candidateBytes, quality: mid };
            lo = mid;
            // Sweet spot: between 92% and 100% of target size
            if (candidateBytes.byteLength >= targetBytes * 0.92) {
              break;
            }
          } else {
            hi = mid;
          }
        }

        bestCandidate = {
          bytes: bestAtScale.bytes,
          scale,
          quality: bestAtScale.quality,
        };
        break;
      } finally {
        freeCachedCanvases(cachedPages);
      }
    }

    const chosen = bestCandidate ?? smallestCandidate;
    if (!chosen) {
      throw new Error("Could not compress this PDF in the browser.");
    }

    const targetMet = chosen.bytes.byteLength <= targetBytes;
    onProgress?.({
      percent: 100,
      label: targetMet
        ? "Target size reached!"
        : "Reached smallest achievable size",
    });

    return {
      bytes: chosen.bytes,
      originalBytes,
      compressedBytes: chosen.bytes.byteLength,
      savedPercent: percentSaved(originalBytes, chosen.bytes.byteLength),
      pageCount,
      targetBytes,
      targetMet,
      usedScale: chosen.scale,
      usedQuality: chosen.quality,
      method: "rasterized",
      attempts,
    };
  } finally {
    await closePdfDocument(pdfDoc);
  }
}
