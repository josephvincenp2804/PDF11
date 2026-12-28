import { extensionForMime, sanitizeFilename, stripExtension } from "@/lib/utils";
import { canvasToBlob, decodeImageFile } from "./decode";
import type { OutputMime, ProcessedImageResult } from "./types";

export interface NormalizedRect {
  x: number; // 0..1 relative to rotated/flipped image width
  y: number; // 0..1 relative to rotated/flipped image height
  w: number; // 0..1
  h: number; // 0..1
}

export interface CropTransformOptions {
  rotation: 0 | 90 | 180 | 270;
  flipX: boolean;
  flipY: boolean;
  crop: NormalizedRect;
  outputMime?: OutputMime;
  quality?: number;
}

export function renderTransformedCanvas(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  rotation: 0 | 90 | 180 | 270,
  flipX: boolean,
  flipY: boolean
): HTMLCanvasElement {
  const swapped = rotation === 90 || rotation === 270;
  const w = swapped ? srcH : srcW;
  const h = swapped ? srcW : srcH;

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable.");

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.translate(w / 2, h / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
  ctx.drawImage(source, -srcW / 2, -srcH / 2, srcW, srcH);

  return canvas;
}

export async function cropAndTransformFile(
  file: File,
  options: CropTransformOptions
): Promise<ProcessedImageResult> {
  const decoded = await decodeImageFile(file);
  try {
    const transformed = renderTransformedCanvas(
      decoded.source,
      decoded.width,
      decoded.height,
      options.rotation,
      options.flipX,
      options.flipY
    );

    const sx = Math.max(0, Math.round(options.crop.x * transformed.width));
    const sy = Math.max(0, Math.round(options.crop.y * transformed.height));
    const sw = Math.max(
      1,
      Math.min(transformed.width - sx, Math.round(options.crop.w * transformed.width))
    );
    const sh = Math.max(
      1,
      Math.min(transformed.height - sy, Math.round(options.crop.h * transformed.height))
    );

    const outMime: OutputMime =
      options.outputMime ??
      (decoded.mimeType === "image/png" || decoded.mimeType === "image/webp"
        ? decoded.mimeType
        : "image/jpeg");

    const out = document.createElement("canvas");
    out.width = sw;
    out.height = sh;
    const ctx = out.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable.");

    if (outMime === "image/jpeg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, sw, sh);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(transformed, sx, sy, sw, sh, 0, 0, sw, sh);

    const blob = await canvasToBlob(
      out,
      outMime,
      outMime === "image/png" ? undefined : options.quality ?? 0.92
    );
    const base = sanitizeFilename(stripExtension(file.name));

    return {
      id: `${file.name}-${Date.now()}`,
      originalName: file.name,
      outputName: `${base}-cropped.${extensionForMime(outMime)}`,
      originalSize: file.size,
      outputSize: blob.size,
      originalWidth: decoded.width,
      originalHeight: decoded.height,
      width: sw,
      height: sh,
      mimeType: outMime,
      blob,
      previewUrl: URL.createObjectURL(blob),
    };
  } finally {
    decoded.dispose();
  }
}
