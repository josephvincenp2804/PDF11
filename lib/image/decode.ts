import { isHeicFile } from "@/lib/utils";
import type { DecodedImage } from "./types";

/**
 * Decodes any browser-supported image (plus HEIC/HEIF via lazy-loaded heic2any)
 * into an orientation-safe ImageBitmap or HTMLImageElement.
 */
export async function normalizeImageBlob(file: File): Promise<{
  blob: Blob;
  mimeType: string;
}> {
  if (!isHeicFile(file)) {
    return {
      blob: file,
      mimeType: file.type || "image/jpeg",
    };
  }

  const mod = await import("heic2any");
  const heic2any = mod.default;
  const converted = await heic2any({
    blob: file,
    toType: "image/png",
    quality: 0.96,
  });
  const blob = Array.isArray(converted) ? converted[0] : converted;
  return { blob, mimeType: "image/png" };
}

export async function decodeImageFile(file: File): Promise<DecodedImage> {
  const { blob, mimeType } = await normalizeImageBlob(file);
  const previewUrl = URL.createObjectURL(blob);

  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob, {
        imageOrientation: "from-image",
      });
      return {
        file,
        name: file.name,
        width: bitmap.width,
        height: bitmap.height,
        mimeType,
        originalSize: file.size,
        source: bitmap,
        previewUrl,
        dispose: () => {
          bitmap.close();
          URL.revokeObjectURL(previewUrl);
        },
      };
    } catch {
      // Fall back to HTMLImageElement
    }
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error(`Could not decode "${file.name}".`));
    el.src = previewUrl;
  });

  return {
    file,
    name: file.name,
    width: img.naturalWidth,
    height: img.naturalHeight,
    mimeType,
    originalSize: file.size,
    source: img,
    previewUrl,
    dispose: () => {
      URL.revokeObjectURL(previewUrl);
    },
  };
}

export function drawToCanvas(
  source: CanvasImageSource,
  width: number,
  height: number,
  options?: {
    background?: string;
    grayscale?: boolean;
    sx?: number;
    sy?: number;
    sw?: number;
    sh?: number;
    srcWidth?: number;
    srcHeight?: number;
  }
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context is unavailable.");

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  if (options?.background) {
    ctx.fillStyle = options.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  if (options?.grayscale) {
    ctx.filter = "grayscale(100%)";
  }

  if (
    options?.sx !== undefined &&
    options?.sy !== undefined &&
    options?.sw !== undefined &&
    options?.sh !== undefined
  ) {
    ctx.drawImage(
      source,
      options.sx,
      options.sy,
      options.sw,
      options.sh,
      0,
      0,
      canvas.width,
      canvas.height
    );
  } else {
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  }

  return canvas;
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error(`Browser could not encode ${mimeType}.`));
          return;
        }
        resolve(blob);
      },
      mimeType,
      quality
    );
  });
}

let cachedAvifSupport: boolean | null = null;
export async function supportsAvifEncoding(): Promise<boolean> {
  if (cachedAvifSupport !== null) return cachedAvifSupport;
  if (typeof document === "undefined") return false;
  try {
    const c = document.createElement("canvas");
    c.width = 4;
    c.height = 4;
    const blob = await new Promise<Blob | null>((resolve) =>
      c.toBlob(resolve, "image/avif", 0.5)
    );
    cachedAvifSupport = Boolean(blob && blob.type === "image/avif");
  } catch {
    cachedAvifSupport = false;
  }
  return cachedAvifSupport;
}
