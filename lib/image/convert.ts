import { extensionForMime, sanitizeFilename, stripExtension } from "@/lib/utils";
import { canvasToBlob, decodeImageFile, drawToCanvas } from "./decode";
import type { OutputMime, ProcessedImageResult } from "./types";

export interface ConvertOptions {
  targetMime: OutputMime;
  quality: number;
  background: string;
}

export async function convertImageFile(
  file: File,
  options: ConvertOptions
): Promise<ProcessedImageResult> {
  const decoded = await decodeImageFile(file);
  try {
    const bg = options.targetMime === "image/jpeg" ? options.background : undefined;
    const canvas = drawToCanvas(decoded.source, decoded.width, decoded.height, {
      background: bg,
    });
    const lossy = options.targetMime !== "image/png";
    const blob = await canvasToBlob(
      canvas,
      options.targetMime,
      lossy ? options.quality : undefined
    );
    const base = sanitizeFilename(stripExtension(file.name));
    return {
      id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      originalName: file.name,
      outputName: `${base}.${extensionForMime(options.targetMime)}`,
      originalSize: file.size,
      outputSize: blob.size,
      originalWidth: decoded.width,
      originalHeight: decoded.height,
      width: decoded.width,
      height: decoded.height,
      mimeType: options.targetMime,
      blob,
      previewUrl: URL.createObjectURL(blob),
    };
  } finally {
    decoded.dispose();
  }
}
