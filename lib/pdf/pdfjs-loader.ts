import type { PDFDocumentProxy } from "pdfjs-dist";
import type { ProgressCallback } from "./types";

let pdfjsPromise: Promise<typeof import("pdfjs-dist")> | null = null;
const loadingTasks = new WeakMap<PDFDocumentProxy, { destroy: () => Promise<void> }>();

export async function getPdfjs(): Promise<typeof import("pdfjs-dist")> {
  if (typeof window === "undefined") {
    throw new Error("pdfjs-dist can only be loaded in the browser.");
  }
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then((pdfjs) => {
      // Serve worker locally from /public so Vercel & offline PWA work with zero CDN issues
      if (pdfjs.GlobalWorkerOptions) {
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      }
      return pdfjs;
    });
  }
  return pdfjsPromise;
}

export async function openPdfDocument(
  bytes: Uint8Array,
  options?: { password?: string }
): Promise<PDFDocumentProxy> {
  const pdfjs = await getPdfjs();
  // Always clone buffer so pdf.js worker transfer never detaches the caller's Uint8Array
  const data = bytes.slice();
  const loadingTask = pdfjs.getDocument({
    data,
    password: options?.password,
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
    useSystemFonts: true,
  });

  const doc = await loadingTask.promise;
  loadingTasks.set(doc, loadingTask);
  return doc;
}

export async function closePdfDocument(doc: PDFDocumentProxy): Promise<void> {
  try {
    await doc.cleanup();
  } catch {
    // Ignore cleanup errors
  }
  const task = loadingTasks.get(doc);
  if (task) {
    loadingTasks.delete(doc);
    await task.destroy().catch(() => {});
  }
}

export async function getPdfPageCount(bytes: Uint8Array): Promise<number> {
  const doc = await openPdfDocument(bytes);
  try {
    return doc.numPages;
  } finally {
    await closePdfDocument(doc);
  }
}

export function applyGrayscale(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const imgData = ctx.getImageData(0, 0, width, height);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    // Perceived luminance (Rec. 601)
    const lum = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
    d[i] = lum;
    d[i + 1] = lum;
    d[i + 2] = lum;
  }
  ctx.putImageData(imgData, 0, 0);
}

export async function renderPageToCanvas(
  doc: PDFDocumentProxy,
  pageNumber: number,
  scale: number,
  options?: { grayscale?: boolean; maxDimension?: number; background?: string }
): Promise<{ canvas: HTMLCanvasElement; pageWidthPt: number; pageHeightPt: number }> {
  const page = await doc.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });
  let effectiveScale = scale;

  const maxDim = options?.maxDimension ?? 4096;
  const maxSide = Math.max(baseViewport.width * scale, baseViewport.height * scale);
  if (maxSide > maxDim) {
    effectiveScale = (maxDim / Math.max(baseViewport.width, baseViewport.height));
  }

  const viewport = page.getViewport({ scale: effectiveScale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));

  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    throw new Error("Unable to acquire 2D canvas context.");
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = options?.background ?? "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvas,
    canvasContext: ctx,
    viewport,
  }).promise;

  if (options?.grayscale) {
    applyGrayscale(ctx, canvas.width, canvas.height);
  }

  page.cleanup();
  return {
    canvas,
    pageWidthPt: baseViewport.width,
    pageHeightPt: baseViewport.height,
  };
}

export function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

export async function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: "image/jpeg" | "image/png",
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Canvas encoding failed."));
          return;
        }
        resolve(blob);
      },
      mimeType,
      mimeType === "image/jpeg" ? quality : undefined
    );
  });
}

export async function renderSingleThumbnail(
  bytes: Uint8Array,
  pageNumber = 1,
  maxWidth = 220
): Promise<{ dataUrl: string; pageCount: number }> {
  const doc = await openPdfDocument(bytes);
  try {
    const page = await doc.getPage(Math.min(pageNumber, doc.numPages));
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = Math.min(1.5, maxWidth / Math.max(baseViewport.width, 1));
    const { canvas } = await renderPageToCanvas(doc, pageNumber, scale);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
    releaseCanvas(canvas);
    return { dataUrl, pageCount: doc.numPages };
  } finally {
    await closePdfDocument(doc);
  }
}

export async function generateAllThumbnails(
  bytes: Uint8Array,
  maxWidth = 220,
  onProgress?: ProgressCallback
): Promise<{ thumbnails: string[]; pageCount: number }> {
  const doc = await openPdfDocument(bytes);
  const thumbnails: string[] = [];
  try {
    for (let p = 1; p <= doc.numPages; p++) {
      const page = await doc.getPage(p);
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(1.5, maxWidth / Math.max(baseViewport.width, 1));
      const { canvas } = await renderPageToCanvas(doc, p, scale);
      thumbnails.push(canvas.toDataURL("image/jpeg", 0.7));
      releaseCanvas(canvas);
      onProgress?.({
        percent: Math.round((p / doc.numPages) * 100),
        label: `Rendering page previews (${p}/${doc.numPages})`,
      });
    }
    return { thumbnails, pageCount: doc.numPages };
  } finally {
    await closePdfDocument(doc);
  }
}

export function isPasswordError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = "name" in err ? String(err.name) : "";
  const msg = "message" in err ? String(err.message) : "";
  return (
    name === "PasswordException" ||
    /password/i.test(msg) ||
    /encrypted/i.test(msg)
  );
}
