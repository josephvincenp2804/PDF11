import { extensionForMime, sanitizeFilename, stripExtension } from "@/lib/utils";
import { canvasToBlob, decodeImageFile, drawToCanvas } from "./decode";
import type { OutputMime, ProcessedImageResult } from "./types";

export type ResizeMode = "dimensions" | "percent" | "max-edge";

export interface ResizeOptions {
  mode: ResizeMode;
  width?: number;
  height?: number;
  percent?: number;
  maxEdge?: number;
  lockAspect: boolean;
  fitMode?: "stretch" | "contain" | "cover";
  background?: string;
  outputMime?: OutputMime | "keep";
  quality?: number;
}

export async function resizeImageFile(
  file: File,
  options: ResizeOptions
): Promise<ProcessedImageResult> {
  const decoded = await decodeImageFile(file);
  try {
    const srcW = decoded.width;
    const srcH = decoded.height;
    let targetW = srcW;
    let targetH = srcH;

    if (options.mode === "percent") {
      const pct = Math.max(1, Math.min(400, options.percent ?? 50)) / 100;
      targetW = Math.max(1, Math.round(srcW * pct));
      targetH = Math.max(1, Math.round(srcH * pct));
    } else if (options.mode === "max-edge") {
      const cap = Math.max(16, Math.round(options.maxEdge ?? 1200));
      const longest = Math.max(srcW, srcH);
      if (longest > cap) {
        const ratio = cap / longest;
        targetW = Math.max(1, Math.round(srcW * ratio));
        targetH = Math.max(1, Math.round(srcH * ratio));
      }
    } else {
      const reqW = options.width && options.width > 0 ? Math.round(options.width) : undefined;
      const reqH = options.height && options.height > 0 ? Math.round(options.height) : undefined;

      if (options.lockAspect) {
        if (reqW && !reqH) {
          targetW = reqW;
          targetH = Math.max(1, Math.round((srcH * reqW) / srcW));
        } else if (reqH && !reqW) {
          targetH = reqH;
          targetW = Math.max(1, Math.round((srcW * reqH) / srcH));
        } else if (reqW && reqH) {
          const ratio = Math.min(reqW / srcW, reqH / srcH);
          targetW = Math.max(1, Math.round(srcW * ratio));
          targetH = Math.max(1, Math.round(srcH * ratio));
        }
      } else {
        targetW = reqW ?? srcW;
        targetH = reqH ?? srcH;
      }
    }

    const chosenMime: OutputMime =
      options.outputMime && options.outputMime !== "keep"
        ? options.outputMime
        : decoded.mimeType === "image/png" || decoded.mimeType === "image/webp"
          ? decoded.mimeType
          : "image/jpeg";

    const bg = chosenMime === "image/jpeg" ? options.background || "#ffffff" : undefined;

    let canvas: HTMLCanvasElement;
    if (options.mode === "dimensions" && !options.lockAspect && options.fitMode === "cover") {
      const scale = Math.max(targetW / srcW, targetH / srcH);
      const sw = targetW / scale;
      const sh = targetH / scale;
      const sx = (srcW - sw) / 2;
      const sy = (srcH - sh) / 2;
      canvas = drawToCanvas(decoded.source, targetW, targetH, {
        background: bg,
        sx,
        sy,
        sw,
        sh,
      });
    } else if (options.mode === "dimensions" && !options.lockAspect && options.fitMode === "contain") {
      canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable.");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      if (bg || options.background) {
        ctx.fillStyle = bg || options.background!;
        ctx.fillRect(0, 0, targetW, targetH);
      }
      const scale = Math.min(targetW / srcW, targetH / srcH);
      const dw = srcW * scale;
      const dh = srcH * scale;
      ctx.drawImage(decoded.source, (targetW - dw) / 2, (targetH - dh) / 2, dw, dh);
    } else {
      canvas = drawToCanvas(decoded.source, targetW, targetH, { background: bg });
    }

    const blob = await canvasToBlob(
      canvas,
      chosenMime,
      chosenMime === "image/png" ? undefined : options.quality ?? 0.92
    );
    const base = sanitizeFilename(stripExtension(file.name));

    return {
      id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      originalName: file.name,
      outputName: `${base}-${targetW}x${targetH}.${extensionForMime(chosenMime)}`,
      originalSize: file.size,
      outputSize: blob.size,
      originalWidth: srcW,
      originalHeight: srcH,
      width: targetW,
      height: targetH,
      mimeType: chosenMime,
      blob,
      previewUrl: URL.createObjectURL(blob),
    };
  } finally {
    decoded.dispose();
  }
}
