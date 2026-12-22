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

// Higher DPI & JPEG quality presets so text stays sharp and artifact-free
const PRESET_CONFIG = {
  extreme: { scale: 1.25, quality: 0.58 },     // ~90 DPI, strong compression without unreadable blur
  recommended: { scale: 1.85, quality: 0.78 }, // ~133 DPI, crisp text & balanced size
  low: { scale: 2.5, quality: 0.90 },          // ~180 DPI, near-original visual clarity
} as const;

// Smooth DPI scale ladder (relative to 72pt PDF units; e.g., 2.0 ≈ 144 DPI, 2.6 ≈ 187 DPI)
const TARGET_SCALE_LADDER = [
  2.6, 2.2, 1.9, 1.65, 1.4, 1.2, 1.0, 0.85, 0.72, 0.6, 0.48, 0.36,
];
// Print-grade upscale ladder used when the target budget still has headroom above 187 DPI
const HIGH_RES_SCALE_LADDER = [3.1, 3.7, 4.3, 4.8];
const MAX_CACHED_PIXELS = 56_000_000; // Safe browser canvas RAM budget
const MAX_RENDER_DIMENSION = 4800; // Allows up to ~346 DPI on A4/Letter without clamping

// Perceptual quality tiers: prioritize sharp JPEG quality at slightly lower DPI
// over muddy low-Q artifacts at huge DPI.
const QUALITY_TIERS = [
  { minQuality: 0.62, maxQuality: 0.94 }, // Tier 1: crisp text, minimal artifacts
  { minQuality: 0.38, maxQuality: 0.64 }, // Tier 2: moderate compression fallback
  { minQuality: 0.16, maxQuality: 0.40 }, // Tier 3: extreme target last resort
] as const;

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

async function binarySearchQuality(
  cachedPages: CachedPageCanvas[],
  minQuality: number,
  maxQuality: number,
  minBytes: Uint8Array,
  targetBytes: number,
  stripMetadata: boolean,
  scale: number,
  attempts: CompressionAttempt[],
  baseProgress: number,
  onProgress?: CompressionOptions["onProgress"],
  signal?: AbortSignal
): Promise<{ bytes: Uint8Array; quality: number }> {
  let lo = minQuality;
  let hi = maxQuality;
  let bestAtScale = { bytes: minBytes, quality: minQuality };

  // Check top of tier first — if maxQuality already fits, take maximum crispness immediately
  const maxBytes = await buildPdfFromCanvases(
    cachedPages,
    maxQuality,
    stripMetadata,
    signal
  );
  attempts.push({
    dpiScale: scale,
    quality: maxQuality,
    bytes: maxBytes.byteLength,
  });
  if (maxBytes.byteLength <= targetBytes) {
    return { bytes: maxBytes, quality: maxQuality };
  }

  for (let iter = 0; iter < 6; iter++) {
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
      percent: Math.round(baseProgress + ((iter + 1) / 6) * 12),
      label: `Tuning quality (${Math.round(mid * 100)}%) at ${Math.round(scale * 72)} DPI…`,
      detail: `${Math.round(candidateBytes.byteLength / 1024)} KB / ${Math.round(targetBytes / 1024)} KB target`,
    });

    if (candidateBytes.byteLength <= targetBytes) {
      bestAtScale = { bytes: candidateBytes, quality: mid };
      lo = mid;
      // Use nearly the full target budget so we don't leave visual sharpness on the table
      if (candidateBytes.byteLength >= targetBytes * 0.94) {
        break;
      }
    } else {
      hi = mid;
    }
  }

  return bestAtScale;
}

/**
 * Compresses a PDF completely client-side using either presets or a
 * quality-preserving iterative target-byte algorithm.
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

  // Fast lossless structural pass (preserves 100% vector text sharpness)
  let structuralResult: { bytes: Uint8Array; pageCount: number } | null = null;
  if (!grayscale) {
    onProgress?.({
      percent: 5,
      label: "Checking lossless optimization…",
    });
    try {
      structuralResult = await stripAndResavePdf(inputBytes, stripMetadata);
      if (
        preset === "target" &&
        targetBytes &&
        targetBytes > 0 &&
        structuralResult.bytes.byteLength <= targetBytes
      ) {
        onProgress?.({ percent: 100, label: "Target reached losslessly!" });
        return {
          bytes: structuralResult.bytes,
          originalBytes,
          compressedBytes: structuralResult.bytes.byteLength,
          savedPercent: percentSaved(originalBytes, structuralResult.bytes.byteLength),
          pageCount: structuralResult.pageCount,
          targetBytes,
          targetMet: true,
          usedScale: 1,
          usedQuality: 1,
          method: "structural",
          attempts: [
            { dpiScale: 1, quality: 1, bytes: structuralResult.bytes.byteLength },
          ],
        };
      }
    } catch {
      structuralResult = null;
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
        label: "Rendering pages at high clarity…",
        detail: `${pageCount} page${pageCount === 1 ? "" : "s"} · ${Math.round(cfg.scale * 72)} DPI`,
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
          { grayscale, maxDimension: MAX_RENDER_DIMENSION }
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

      // Prefer lossless structural save if it is smaller than (or nearly matches) raster output
      if (
        !grayscale &&
        structuralResult &&
        structuralResult.bytes.byteLength < originalBytes &&
        (structuralResult.bytes.byteLength <= compressed.byteLength ||
          (preset === "low" &&
            structuralResult.bytes.byteLength <= originalBytes * 0.92))
      ) {
        onProgress?.({ percent: 100, label: "Optimized losslessly" });
        return {
          bytes: structuralResult.bytes,
          originalBytes,
          compressedBytes: structuralResult.bytes.byteLength,
          savedPercent: percentSaved(originalBytes, structuralResult.bytes.byteLength),
          pageCount,
          targetMet: true,
          usedScale: 1,
          usedQuality: 1,
          method: "structural",
          attempts,
        };
      }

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

    // ── TARGET KB/MB ITERATIVE MODE (QUALITY-FIRST TIERS) ─────────────────────
    // Only skip very high DPIs when bytes-per-page is genuinely tiny
    const targetPerPage = targetBytes / Math.max(pageCount, 1);
    let startIdx = 0;
    if (targetPerPage < 18_000) startIdx = 6;
    else if (targetPerPage < 35_000) startIdx = 4;
    else if (targetPerPage < 65_000) startIdx = 3;
    else if (targetPerPage < 120_000) startIdx = 2;
    else if (targetPerPage < 220_000) startIdx = 1;

    const ladder = TARGET_SCALE_LADDER.slice(startIdx);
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

    // Tier 1 tries crisp quality (0.62–0.94) across readable scales first;
    // Tiers 2 & 3 only run if the requested target physically requires stronger compression.
    for (let tIdx = 0; tIdx < QUALITY_TIERS.length && !bestCandidate; tIdx++) {
      const tier = QUALITY_TIERS[tIdx];
      // Avoid ultra-blurry tiny scales in Tier 1 so Tier 2 can try sharper DPI if needed
      const tierLadder =
        tIdx === 0
          ? ladder.filter((s) => s >= 0.85)
          : tIdx === 1
          ? ladder.filter((s) => s >= 0.6)
          : ladder;

      const activeLadder = tierLadder.length > 0 ? tierLadder : ladder;

      for (let sIdx = 0; sIdx < activeLadder.length; sIdx++) {
        checkAborted(signal);
        const scale = activeLadder[sIdx];
        const baseProgress = Math.min(
          86,
          12 + tIdx * 24 + (sIdx / Math.max(activeLadder.length, 1)) * 28
        );

        onProgress?.({
          percent: Math.round(baseProgress),
          label: `Optimizing at ${Math.round(scale * 72)} DPI…`,
          detail: `Target: ${Math.round(targetBytes / 1024)} KB · pass ${tIdx + 1}`,
        });

        const cachedPages: CachedPageCanvas[] = [];
        let totalPixels = 0;
        let exceededMemoryBudget = false;

        for (let p = 1; p <= pageCount; p++) {
          checkAborted(signal);
          const rendered = await renderPageToCanvas(pdfDoc, p, scale, {
            grayscale,
            maxDimension: MAX_RENDER_DIMENSION,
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
          const minBytes = await buildPdfFromCanvases(
            cachedPages,
            tier.minQuality,
            stripMetadata,
            signal
          );
          attempts.push({
            dpiScale: scale,
            quality: tier.minQuality,
            bytes: minBytes.byteLength,
          });

          if (
            !smallestCandidate ||
            minBytes.byteLength < smallestCandidate.bytes.byteLength
          ) {
            smallestCandidate = {
              bytes: minBytes,
              scale,
              quality: tier.minQuality,
            };
          }

          if (minBytes.byteLength > targetBytes) {
            continue;
          }

          // Fits within this quality tier! Maximize sharpness up to targetBytes.
          const refined = await binarySearchQuality(
            cachedPages,
            tier.minQuality,
            tier.maxQuality,
            minBytes,
            targetBytes,
            stripMetadata,
            scale,
            attempts,
            baseProgress,
            onProgress,
            signal
          );

          bestCandidate = {
            bytes: refined.bytes,
            scale,
            quality: refined.quality,
          };
          break;
        } finally {
          freeCachedCanvases(cachedPages);
        }
      }
    }

    // If the top standard scale (187 DPI · Q94) still left plenty of target headroom
    // (e.g. 109 KB vs 250 KB target), step UP to print-grade DPI so we deliver maximum sharpness.
    if (
      bestCandidate &&
      bestCandidate.scale >= 2.5 &&
      bestCandidate.bytes.byteLength < targetBytes * 0.82 &&
      bestCandidate.bytes.byteLength < originalBytes
    ) {
      for (let uIdx = 0; uIdx < HIGH_RES_SCALE_LADDER.length; uIdx++) {
        checkAborted(signal);
        const scale = HIGH_RES_SCALE_LADDER[uIdx];
        const baseProgress = 82 + (uIdx / HIGH_RES_SCALE_LADDER.length) * 14;

        onProgress?.({
          percent: Math.round(baseProgress),
          label: `Boosting sharpness to ${Math.round(scale * 72)} DPI…`,
          detail: `${Math.round(bestCandidate.bytes.byteLength / 1024)} KB / ${Math.round(targetBytes / 1024)} KB target`,
        });

        const cachedPages: CachedPageCanvas[] = [];
        let totalPixels = 0;
        let exceededMemoryBudget = false;

        for (let p = 1; p <= pageCount; p++) {
          checkAborted(signal);
          const rendered = await renderPageToCanvas(pdfDoc, p, scale, {
            grayscale,
            maxDimension: MAX_RENDER_DIMENSION,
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
          break;
        }

        try {
          const minQuality = 0.78;
          const maxQuality = 0.98;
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

          if (minBytes.byteLength > targetBytes) {
            // Too big at this higher DPI; previous candidate is already optimal
            break;
          }

          const refined = await binarySearchQuality(
            cachedPages,
            minQuality,
            maxQuality,
            minBytes,
            targetBytes,
            stripMetadata,
            scale,
            attempts,
            baseProgress,
            onProgress,
            signal
          );

          // Keep the higher-DPI result as long as it fits under target and stays smaller than original
          if (
            refined.bytes.byteLength <= targetBytes &&
            refined.bytes.byteLength < originalBytes &&
            refined.bytes.byteLength > bestCandidate.bytes.byteLength
          ) {
            bestCandidate = {
              bytes: refined.bytes,
              scale,
              quality: refined.quality,
            };
          }

          // Stop once we're comfortably close to target (88%–100%)
          if (bestCandidate.bytes.byteLength >= targetBytes * 0.88) {
            break;
          }
        } finally {
          freeCachedCanvases(cachedPages);
        }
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
