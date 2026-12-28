import { extensionForMime, sanitizeFilename, stripExtension } from "@/lib/utils";
import { canvasToBlob, decodeImageFile, drawToCanvas } from "./decode";
import type { OutputMime, ProcessedImageResult } from "./types";

export type RedactStyle = "pixelate" | "blur" | "solid";

export interface RedactBox {
  id: string;
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
  style: RedactStyle;
  strength: number; // 1..40 (block size or blur radius)
  color?: string;
}

export function applyRedactionsToCanvas(
  canvas: HTMLCanvasElement,
  boxes: RedactBox[]
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  for (const box of boxes) {
    const bx = Math.max(0, Math.round(box.x * canvas.width));
    const by = Math.max(0, Math.round(box.y * canvas.height));
    const bw = Math.max(1, Math.min(canvas.width - bx, Math.round(box.w * canvas.width)));
    const bh = Math.max(1, Math.min(canvas.height - by, Math.round(box.h * canvas.height)));

    if (box.style === "solid") {
      ctx.fillStyle = box.color || "#09090b";
      ctx.fillRect(bx, by, bw, bh);
      continue;
    }

    if (box.style === "pixelate") {
      const pixelSize = Math.max(4, Math.round(box.strength));
      const smallW = Math.max(1, Math.ceil(bw / pixelSize));
      const smallH = Math.max(1, Math.ceil(bh / pixelSize));
      const tmp = document.createElement("canvas");
      tmp.width = smallW;
      tmp.height = smallH;
      const tctx = tmp.getContext("2d");
      if (!tctx) continue;
      tctx.imageSmoothingEnabled = false;
      tctx.drawImage(canvas, bx, by, bw, bh, 0, 0, smallW, smallH);

      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tmp, 0, 0, smallW, smallH, bx, by, bw, bh);
      ctx.restore();
      continue;
    }

    // Blur
    const radius = Math.max(4, Math.round(box.strength));
    const tmp = document.createElement("canvas");
    tmp.width = bw;
    tmp.height = bh;
    const tctx = tmp.getContext("2d");
    if (!tctx) continue;
    tctx.filter = `blur(${radius}px)`;
    // Draw slightly padded region to avoid dark edge halo
    const pad = radius * 2;
    const sx = Math.max(0, bx - pad);
    const sy = Math.max(0, by - pad);
    const sw = Math.min(canvas.width - sx, bw + (bx - sx) + pad);
    const sh = Math.min(canvas.height - sy, bh + (by - sy) + pad);
    tctx.drawImage(canvas, sx, sy, sw, sh, sx - bx, sy - by, sw, sh);

    ctx.drawImage(tmp, bx, by);
  }
}

export async function exportRedactedFile(
  file: File,
  boxes: RedactBox[],
  outputMime?: OutputMime
): Promise<ProcessedImageResult> {
  const decoded = await decodeImageFile(file);
  try {
    const outMime: OutputMime =
      outputMime ??
      (decoded.mimeType === "image/png" || decoded.mimeType === "image/webp"
        ? decoded.mimeType
        : "image/jpeg");

    const canvas = drawToCanvas(decoded.source, decoded.width, decoded.height, {
      background: outMime === "image/jpeg" ? "#ffffff" : undefined,
    });
    applyRedactionsToCanvas(canvas, boxes);

    const blob = await canvasToBlob(
      canvas,
      outMime,
      outMime === "image/png" ? undefined : 0.92
    );
    const base = sanitizeFilename(stripExtension(file.name));

    return {
      id: `${file.name}-${Date.now()}`,
      originalName: file.name,
      outputName: `${base}-redacted.${extensionForMime(outMime)}`,
      originalSize: file.size,
      outputSize: blob.size,
      originalWidth: decoded.width,
      originalHeight: decoded.height,
      width: decoded.width,
      height: decoded.height,
      mimeType: outMime,
      blob,
      previewUrl: URL.createObjectURL(blob),
    };
  } finally {
    decoded.dispose();
  }
}
