import { extensionForMime, sanitizeFilename, stripExtension } from "@/lib/utils";
import { canvasToBlob, decodeImageFile, drawToCanvas } from "./decode";
import type { OutputMime, ProcessedImageResult } from "./types";

export type WatermarkPosition =
  | "bottom-right"
  | "bottom-left"
  | "top-right"
  | "top-left"
  | "center"
  | "diagonal"
  | "tiled";

export interface WatermarkOptions {
  kind: "text" | "logo";
  text: string;
  color: string;
  fontSizePct: number; // % of image shorter side
  opacity: number; // 0.05..1
  position: WatermarkPosition;
  paddingPct: number; // % of image shorter side
  logoFile?: File | null;
  logoScalePct: number; // % of image width
  outputMime?: OutputMime | "keep";
}

export function drawWatermarkOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: WatermarkOptions,
  logoSource?: CanvasImageSource | null,
  logoW = 0,
  logoH = 0
): void {
  const shortSide = Math.min(width, height);
  const pad = Math.round((shortSide * options.paddingPct) / 100);

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, options.opacity));

  if (options.kind === "logo" && logoSource && logoW > 0 && logoH > 0) {
    const drawW = Math.max(16, (width * options.logoScalePct) / 100);
    const drawH = (logoH / logoW) * drawW;

    if (options.position === "tiled") {
      ctx.rotate((-25 * Math.PI) / 180);
      const stepX = drawW * 1.9;
      const stepY = drawH * 2.4;
      const diag = Math.hypot(width, height);
      for (let x = -diag; x < diag * 1.5; x += stepX) {
        for (let y = -diag; y < diag * 1.5; y += stepY) {
          ctx.drawImage(logoSource, x, y, drawW, drawH);
        }
      }
      ctx.restore();
      return;
    }

    if (options.position === "diagonal") {
      ctx.translate(width / 2, height / 2);
      ctx.rotate((-30 * Math.PI) / 180);
      ctx.drawImage(logoSource, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
      return;
    }

    let x = width - drawW - pad;
    let y = height - drawH - pad;
    if (options.position === "bottom-left") {
      x = pad;
      y = height - drawH - pad;
    } else if (options.position === "top-right") {
      x = width - drawW - pad;
      y = pad;
    } else if (options.position === "top-left") {
      x = pad;
      y = pad;
    } else if (options.position === "center") {
      x = (width - drawW) / 2;
      y = (height - drawH) / 2;
    }

    ctx.drawImage(logoSource, x, y, drawW, drawH);
    ctx.restore();
    return;
  }

  // Text watermark
  const label = options.text.trim();
  if (!label) {
    ctx.restore();
    return;
  }

  const fontSize = Math.max(12, Math.round((shortSide * options.fontSizePct) / 100));
  ctx.font = `600 ${fontSize}px ui-sans-serif, system-ui, -apple-system, sans-serif`;
  ctx.fillStyle = options.color || "#ffffff";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0,0,0,0.28)";
  ctx.shadowBlur = Math.max(2, fontSize * 0.14);

  if (options.position === "tiled") {
    const metrics = ctx.measureText(label);
    const stepX = Math.max(metrics.width * 1.6, shortSide * 0.35);
    const stepY = Math.max(fontSize * 3.8, shortSide * 0.22);
    const diag = Math.hypot(width, height);
    ctx.textAlign = "center";
    ctx.translate(width / 2, height / 2);
    ctx.rotate((-28 * Math.PI) / 180);
    for (let x = -diag; x < diag; x += stepX) {
      for (let y = -diag; y < diag; y += stepY) {
        ctx.fillText(label, x, y);
      }
    }
    ctx.restore();
    return;
  }

  if (options.position === "diagonal") {
    ctx.textAlign = "center";
    ctx.translate(width / 2, height / 2);
    ctx.rotate((-30 * Math.PI) / 180);
    ctx.fillText(label, 0, 0);
    ctx.restore();
    return;
  }

  if (options.position === "center") {
    ctx.textAlign = "center";
    ctx.fillText(label, width / 2, height / 2);
    ctx.restore();
    return;
  }

  let x = width - pad;
  let y = height - pad - fontSize * 0.5;
  ctx.textAlign = "right";

  if (options.position === "bottom-left") {
    x = pad;
    y = height - pad - fontSize * 0.5;
    ctx.textAlign = "left";
  } else if (options.position === "top-right") {
    x = width - pad;
    y = pad + fontSize * 0.5;
    ctx.textAlign = "right";
  } else if (options.position === "top-left") {
    x = pad;
    y = pad + fontSize * 0.5;
    ctx.textAlign = "left";
  }

  ctx.fillText(label, x, y);
  ctx.restore();
}

export async function watermarkImageFile(
  file: File,
  options: WatermarkOptions
): Promise<ProcessedImageResult> {
  const decoded = await decodeImageFile(file);
  const logoDecoded =
    options.kind === "logo" && options.logoFile
      ? await decodeImageFile(options.logoFile)
      : null;

  try {
    const outMime: OutputMime =
      options.outputMime && options.outputMime !== "keep"
        ? options.outputMime
        : decoded.mimeType === "image/png" || decoded.mimeType === "image/webp"
          ? decoded.mimeType
          : "image/jpeg";

    const canvas = drawToCanvas(decoded.source, decoded.width, decoded.height, {
      background: outMime === "image/jpeg" ? "#ffffff" : undefined,
    });
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable.");

    drawWatermarkOnCanvas(
      ctx,
      canvas.width,
      canvas.height,
      options,
      logoDecoded?.source,
      logoDecoded?.width ?? 0,
      logoDecoded?.height ?? 0
    );

    const blob = await canvasToBlob(
      canvas,
      outMime,
      outMime === "image/png" ? undefined : 0.92
    );
    const base = sanitizeFilename(stripExtension(file.name));

    return {
      id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      originalName: file.name,
      outputName: `${base}-watermarked.${extensionForMime(outMime)}`,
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
    logoDecoded?.dispose();
  }
}
