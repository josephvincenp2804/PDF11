import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import { sanitizeFilename, stripExtension } from "@/lib/utils";
import type { ProgressCallback } from "./types";

export async function extractPagesToPdf(
  sourceBytes: Uint8Array,
  zeroIndexedPages: number[],
  onProgress?: ProgressCallback
): Promise<Uint8Array> {
  if (zeroIndexedPages.length === 0) {
    throw new Error("Select at least one page to extract.");
  }

  onProgress?.({ percent: 15, label: "Loading source PDF…" });
  const srcDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: false });
  const totalPages = srcDoc.getPageCount();

  const validIndices = zeroIndexedPages.filter((idx) => idx >= 0 && idx < totalPages);
  if (validIndices.length === 0) {
    throw new Error("Selected page numbers are out of range.");
  }

  const outDoc = await PDFDocument.create();
  outDoc.setCreator("PDF11");
  outDoc.setProducer("PDF11");

  onProgress?.({ percent: 50, label: `Extracting ${validIndices.length} page(s)…` });
  const copied = await outDoc.copyPages(srcDoc, validIndices);
  for (const page of copied) {
    outDoc.addPage(page);
  }

  onProgress?.({ percent: 90, label: "Saving extracted PDF…" });
  const saved = await outDoc.save({ useObjectStreams: true });
  onProgress?.({ percent: 100, label: "Extraction complete" });
  return saved;
}

export async function splitAllPagesToZip(
  sourceBytes: Uint8Array,
  originalFilename: string,
  onProgress?: ProgressCallback
): Promise<{ blob: Blob; pageCount: number }> {
  const srcDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: false });
  const pageCount = srcDoc.getPageCount();
  const baseName = sanitizeFilename(stripExtension(originalFilename));
  const zip = new JSZip();
  const padLen = String(pageCount).length;

  for (let i = 0; i < pageCount; i++) {
    const single = await PDFDocument.create();
    single.setCreator("PDF11");
    single.setProducer("PDF11");
    const [copiedPage] = await single.copyPages(srcDoc, [i]);
    single.addPage(copiedPage);
    const bytes = await single.save({ useObjectStreams: true });
    zip.file(`${baseName}-page-${String(i + 1).padStart(padLen, "0")}.pdf`, bytes);

    onProgress?.({
      percent: Math.round(((i + 1) / pageCount) * 85),
      label: `Splitting page ${i + 1} of ${pageCount}…`,
    });
  }

  onProgress?.({ percent: 92, label: "Packaging ZIP archive…" });
  const blob = await zip.generateAsync({ type: "blob" });
  onProgress?.({ percent: 100, label: "Split complete" });

  return { blob, pageCount };
}

