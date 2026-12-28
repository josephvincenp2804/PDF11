export type OutputMime =
  | "image/jpeg"
  | "image/webp"
  | "image/png"
  | "image/avif";

export interface DecodedImage {
  file: File;
  name: string;
  width: number;
  height: number;
  mimeType: string;
  originalSize: number;
  source: HTMLImageElement | ImageBitmap;
  previewUrl: string;
  dispose: () => void;
}

export interface ProgressEvent {
  percent: number;
  label: string;
  detail?: string;
}

export interface ProcessedImageResult {
  id: string;
  originalName: string;
  outputName: string;
  originalSize: number;
  outputSize: number;
  originalWidth: number;
  originalHeight: number;
  width: number;
  height: number;
  mimeType: string;
  blob: Blob;
  previewUrl: string;
  targetHit?: boolean;
  note?: string;
}
