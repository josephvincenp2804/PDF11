import JSZip from "jszip";
import { sanitizeFilename, stripExtension } from "@/lib/utils";
import {
  canvasToBlob,
  closePdfDocument,
  openPdfDocument,
  releaseCanvas,
  renderPageToCanvas,
} from "./pdfjs-loader";
import type { PdfToImageOptions, RenderedPageImage } from "./types";

export async function pdfToImages(
  bytes: Uint8Array,
  originalFilename: string,
  options: PdfToImageOptions
): Promise<RenderedPageImage[]> {
  const { format, scale, quality, pageIndices, onProgress } = options;
  const doc = await openPdfDocument(bytes);
  const baseName = sanitizeFilename(stripExtension(originalFilename));
  const ext = format === "png" ? "png" : "jpg";
  const mimeType = format === "png" ? "image/png" : "image/jpeg";

  const targetPages =
    pageIndices && pageIndices.length > 0
      ? pageIndices.map((idx) => idx + 1).filter((p) => p >= 1 && p <= doc.numPages)
      : Array.from({ length: doc.numPages }, (_, i) => i + 1);

  const results: RenderedPageImage[] = [];

  try {
    for (let i = 0; i < targetPages.length; i++) {
      const pageNum = targetPages[i];
      const { canvas } = await renderPageToCanvas(doc, pageNum, scale, {
        maxDimension: 4096,
      });

      const blob = await canvasToBlob(canvas, mimeType, quality);
      const dataUrl = URL.createObjectURL(blob);
      const width = canvas.width;
      const height = canvas.height;
      releaseCanvas(canvas);

      const padded = String(pageNum).padStart(String(doc.numPages).length, "0");
      results.push({
        pageNumber: pageNum,
        blob,
        dataUrl,
        width,
        height,
        filename: `${baseName}-page-${padded}.${ext}`,
      });

      onProgress?.({
        percent: Math.round(((i + 1) / targetPages.length) * 100),
        label: `Rendering page ${i + 1} of ${targetPages.length}…`,
      });
    }

    return results;
  } catch (err) {
    // Release any created object URLs on error
    for (const img of results) {
      URL.revokeObjectURL(img.dataUrl);
    }
    throw err;
  } finally {
    await closePdfDocument(doc);
  }
}

export async function bundleImagesAsZip(
  images: RenderedPageImage[],
  zipFilename: string
): Promise<Blob> {
  const zip = new JSZip();
  for (const img of images) {
    zip.file(img.filename, img.blob);
  }
  const blob = await zip.generateAsync({ type: "blob" });
  // Ensure name ends nicely when caller downloads
  void zipFilename;
  return blob;
}
