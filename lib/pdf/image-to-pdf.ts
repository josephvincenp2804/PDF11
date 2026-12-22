import imageCompression from "browser-image-compression";
import { PDFDocument } from "pdf-lib";
import type { ImageItem, ImageToPdfOptions, MarginSize } from "./types";

// Standard PDF page dimensions in points (72 pt = 1 inch)
const PAGE_DIMENSIONS = {
  a4: { width: 595.28, height: 841.89 },
  letter: { width: 612, height: 792 },
} as const;

const MARGIN_POINTS: Record<MarginSize, number> = {
  none: 0,
  small: 18,
  medium: 36,
  large: 56,
};

async function convertImageToJpegBytes(
  file: File,
  quality: number
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode image: ${file.name}`));
      el.src = url;
    });

    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable.");

    // White background so transparent PNG/WebP areas don't turn black in JPEG
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Image encoding failed"))),
        "image/jpeg",
        quality
      );
    });

    canvas.width = 0;
    canvas.height = 0;

    return {
      bytes: new Uint8Array(await blob.arrayBuffer()),
      width: img.naturalWidth,
      height: img.naturalHeight,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function readImageDimensions(
  file: File
): Promise<{ width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Invalid image: ${file.name}`));
      el.src = url;
    });
    return { width: img.naturalWidth, height: img.naturalHeight };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function imagesToPdf(
  items: ImageItem[],
  options: ImageToPdfOptions
): Promise<Uint8Array> {
  if (items.length === 0) {
    throw new Error("Please add at least one image.");
  }

  const {
    pageSize,
    orientation,
    margin,
    optimizeImages = false,
    imageQuality = 0.88,
    onProgress,
  } = options;

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setCreator("PDF11");
  pdfDoc.setProducer("PDF11");

  const marginPt = MARGIN_POINTS[margin];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    let sourceFile = item.file;

    if (optimizeImages && sourceFile.size > 120 * 1024) {
      try {
        sourceFile = await imageCompression(sourceFile, {
          maxSizeMB: 1.5,
          maxWidthOrHeight: 2400,
          useWebWorker: true,
          initialQuality: imageQuality,
        });
      } catch {
        // Fallback to original file if browser-image-compression fails
        sourceFile = item.file;
      }
    }

    const mime = sourceFile.type.toLowerCase();
    let embedded;

    if (mime === "image/png" && !optimizeImages) {
      const bytes = new Uint8Array(await sourceFile.arrayBuffer());
      embedded = await pdfDoc.embedPng(bytes);
    } else if ((mime === "image/jpeg" || mime === "image/jpg") && !optimizeImages) {
      const bytes = new Uint8Array(await sourceFile.arrayBuffer());
      embedded = await pdfDoc.embedJpg(bytes);
    } else {
      // WebP or optimized images -> cleanly convert to JPEG via canvas
      const converted = await convertImageToJpegBytes(sourceFile, imageQuality);
      embedded = await pdfDoc.embedJpg(converted.bytes);
    }

    const imgWidth = embedded.width;
    const imgHeight = embedded.height;

    if (pageSize === "fit") {
      const pageW = imgWidth + marginPt * 2;
      const pageH = imgHeight + marginPt * 2;
      const page = pdfDoc.addPage([pageW, pageH]);
      page.drawImage(embedded, {
        x: marginPt,
        y: marginPt,
        width: imgWidth,
        height: imgHeight,
      });
    } else {
      const base = PAGE_DIMENSIONS[pageSize];
      const effectiveOrientation =
        orientation === "auto"
          ? imgWidth > imgHeight
            ? "landscape"
            : "portrait"
          : orientation;
      const pageW = effectiveOrientation === "landscape" ? base.height : base.width;
      const pageH = effectiveOrientation === "landscape" ? base.width : base.height;
      const availW = Math.max(10, pageW - marginPt * 2);
      const availH = Math.max(10, pageH - marginPt * 2);

      const fitScale = Math.min(availW / imgWidth, availH / imgHeight);
      const drawW = imgWidth * fitScale;
      const drawH = imgHeight * fitScale;
      const x = (pageW - drawW) / 2;
      const y = (pageH - drawH) / 2;

      const page = pdfDoc.addPage([pageW, pageH]);
      page.drawImage(embedded, { x, y, width: drawW, height: drawH });
    }

    onProgress?.({
      percent: Math.round(((i + 1) / items.length) * 100),
      label: `Adding image ${i + 1} of ${items.length}…`,
      detail: item.name,
    });
  }

  return pdfDoc.save({ useObjectStreams: true });
}

