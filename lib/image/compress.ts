import { extensionForMime, formatBytes, sanitizeFilename, stripExtension } from "@/lib/utils";
import { canvasToBlob, decodeImageFile, drawToCanvas } from "./decode";
import type { OutputMime, ProcessedImageResult } from "./types";

export type CompressMode = "preset" | "target";
export type CompressPreset = "extreme" | "recommended" | "high";

export interface CompressOptions {
  mode: CompressMode;
  preset: CompressPreset;
  targetBytes?: number;
  outputMime: OutputMime | "auto";
  maxWidth?: number;
  grayscale?: boolean;
  allowDownscale?: boolean;
}

const PRESET_CONFIG: Record<CompressPreset, { quality: number; maxDim: number }> = {
  extreme: { quality: 0.52, maxDim: 1600 },
  recommended: { quality: 0.78, maxDim: 2400 },
  high: { quality: 0.9, maxDim: 4096 },
};

function resolveOutputMime(inputMime: string, choice: OutputMime | "auto"): OutputMime {
  if (choice !== "auto") return choice;
  if (inputMime === "image/webp") return "image/webp";
  if (inputMime === "image/png") return "image/webp";
  return "image/jpeg";
}

function fitWithin(w: number, h: number, maxDim: number): { width: number; height: number } {
  if (maxDim <= 0 || (w <= maxDim && h <= maxDim)) {
    return { width: w, height: h };
  }
  const ratio = Math.min(maxDim / w, maxDim / h);
  return {
    width: Math.max(1, Math.round(w * ratio)),
    height: Math.max(1, Math.round(h * ratio)),
  };
}

/**
 * Compresses a single image using either quality presets or a binary search
 * over encoder quality (+ graceful scale ladder) to stay <= targetBytes.
 */
export async function compressImageFile(
  file: File,
  options: CompressOptions,
  signal?: AbortSignal
): Promise<ProcessedImageResult> {
  const decoded = await decodeImageFile(file);
  try {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

    const mimeType = resolveOutputMime(decoded.mimeType, options.outputMime);
    // PNG ignores quality in canvas.toBlob, so if user chose target mode on PNG we note it.
    const lossy = mimeType !== "image/png";
    const bg = mimeType === "image/jpeg" ? "#ffffff" : undefined;

    if (options.mode === "preset") {
      const cfg = PRESET_CONFIG[options.preset];
      const cap = options.maxWidth && options.maxWidth > 0 ? options.maxWidth : cfg.maxDim;
      const { width, height } = fitWithin(decoded.width, decoded.height, cap);
      const canvas = drawToCanvas(decoded.source, width, height, {
        background: bg,
        grayscale: options.grayscale,
      });
      const blob = await canvasToBlob(canvas, mimeType, lossy ? cfg.quality : undefined);
      const base = sanitizeFilename(stripExtension(file.name));
      return {
        id: `${file.name}-${file.size}-${Date.now()}`,
        originalName: file.name,
        outputName: `${base}-compressed.${extensionForMime(mimeType)}`,
        originalSize: file.size,
        outputSize: blob.size,
        originalWidth: decoded.width,
        originalHeight: decoded.height,
        width,
        height,
        mimeType,
        blob,
        previewUrl: URL.createObjectURL(blob),
      };
    }

    // Target KB/MB mode
    const targetBytes = Math.max(4 * 1024, options.targetBytes ?? 100 * 1024);
    const scaleLadder = options.allowDownscale === false
      ? [1]
      : [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.22, 0.16];

    let bestUnder: { blob: Blob; width: number; height: number } | null = null;
    let smallestOverall: { blob: Blob; width: number; height: number } | null = null;

    for (const scale of scaleLadder) {
      if (signal?.aborted) throw new DOMException("Aborted", "AbortError");

      const baseW = options.maxWidth ? Math.min(decoded.width, options.maxWidth) : decoded.width;
      const baseRatio = baseW / decoded.width;
      const width = Math.max(32, Math.round(decoded.width * baseRatio * scale));
      const height = Math.max(32, Math.round(decoded.height * baseRatio * scale));

      const canvas = drawToCanvas(decoded.source, width, height, {
        background: bg,
        grayscale: options.grayscale,
      });

      if (!lossy) {
        const blob = await canvasToBlob(canvas, mimeType);
        if (!smallestOverall || blob.size < smallestOverall.blob.size) {
          smallestOverall = { blob, width, height };
        }
        if (blob.size <= targetBytes) {
          bestUnder = { blob, width, height };
          break;
        }
        continue;
      }

      // Check high quality first — if it already fits, skip binary search
      const highBlob = await canvasToBlob(canvas, mimeType, 0.95);
      if (highBlob.size <= targetBytes) {
        bestUnder = { blob: highBlob, width, height };
        break;
      }

      // Check minimum usable quality at this scale
      const minQ = 0.08;
      const lowBlob = await canvasToBlob(canvas, mimeType, minQ);
      if (!smallestOverall || lowBlob.size < smallestOverall.blob.size) {
        smallestOverall = { blob: lowBlob, width, height };
      }

      if (lowBlob.size > targetBytes) {
        // Even min quality is too big at this resolution; step down scale
        continue;
      }

      // Binary search between minQ and 0.95 (8 iterations gives <0.004 precision)
      let lo = minQ;
      let hi = 0.95;
      let candidate = lowBlob;

      for (let i = 0; i < 8; i++) {
        if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
        const mid = (lo + hi) / 2;
        const probe = await canvasToBlob(canvas, mimeType, mid);
        if (probe.size <= targetBytes) {
          candidate = probe;
          lo = mid;
        } else {
          hi = mid;
        }
      }

      bestUnder = { blob: candidate, width, height };
      break;
    }

    const chosen = bestUnder ?? smallestOverall!;
    const hit = Boolean(bestUnder);
    const base = sanitizeFilename(stripExtension(file.name));

    return {
      id: `${file.name}-${file.size}-${Date.now()}`,
      originalName: file.name,
      outputName: `${base}-compressed.${extensionForMime(mimeType)}`,
      originalSize: file.size,
      outputSize: chosen.blob.size,
      originalWidth: decoded.width,
      originalHeight: decoded.height,
      width: chosen.width,
      height: chosen.height,
      mimeType,
      blob: chosen.blob,
      previewUrl: URL.createObjectURL(chosen.blob),
      targetHit: hit,
      note: hit
        ? undefined
        : `Smallest achievable size is ${formatBytes(chosen.blob.size)} (target was ${formatBytes(targetBytes)}).`,
    };
  } finally {
    decoded.dispose();
  }
}
