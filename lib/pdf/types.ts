export type ProgressCallback = (progress: {
  percent: number;
  label: string;
  detail?: string;
}) => void;

export type CompressionPreset = "extreme" | "recommended" | "low" | "target";

export interface CompressionOptions {
  preset: CompressionPreset;
  targetBytes?: number; // Used when preset === "target"
  grayscale?: boolean;
  stripMetadata?: boolean;
  onProgress?: ProgressCallback;
  signal?: AbortSignal;
}

export interface CompressionAttempt {
  dpiScale: number;
  quality: number;
  bytes: number;
}

export interface CompressionResult {
  bytes: Uint8Array;
  originalBytes: number;
  compressedBytes: number;
  savedPercent: number;
  pageCount: number;
  targetBytes?: number;
  targetMet: boolean;
  usedScale: number;
  usedQuality: number;
  method: "rasterized" | "structural" | "original";
  attempts: CompressionAttempt[];
}

export type PageSizeOption = "a4" | "letter" | "fit";
export type PageOrientation = "auto" | "portrait" | "landscape";
export type MarginSize = "none" | "small" | "medium" | "large";

export interface ImageItem {
  id: string;
  file: File;
  name: string;
  size: number;
  previewUrl: string;
  width: number;
  height: number;
}

export interface ImageToPdfOptions {
  pageSize: PageSizeOption;
  orientation: PageOrientation;
  margin: MarginSize;
  optimizeImages?: boolean;
  imageQuality?: number; // 0.3..1
  onProgress?: ProgressCallback;
}

export interface PdfToImageOptions {
  format: "jpeg" | "png";
  scale: number; // e.g. 1, 1.5, 2, 3
  quality: number; // 0.5..1 for jpeg
  pageIndices?: number[]; // optional subset; defaults to all
  onProgress?: ProgressCallback;
}

export interface RenderedPageImage {
  pageNumber: number; // 1-indexed
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  filename: string;
}

export interface MergeFileItem {
  id: string;
  file: File;
  name: string;
  size: number;
  pageCount: number;
  thumbnailUrl?: string;
}

export interface OrganizePageItem {
  id: string;
  sourcePageIndex: number; // 0-indexed original page
  rotation: number; // additional rotation delta in degrees (0, 90, 180, 270)
  deleted: boolean;
  thumbnailUrl?: string;
}

export type WatermarkPosition = "center" | "diagonal" | "tile" | "top" | "bottom";
export type PageNumberPosition =
  | "bottom-center"
  | "bottom-right"
  | "bottom-left"
  | "top-center"
  | "top-right"
  | "top-left";

export interface WatermarkOptions {
  enableWatermark: boolean;
  text: string;
  fontSize: number;
  opacity: number; // 0.05..1
  color: string; // hex
  rotation: number; // degrees
  position: WatermarkPosition;
  enablePageNumbers: boolean;
  pageNumberFormat: "Page {n} of {total}" | "{n} / {total}" | "{n}" | "- {n} -";
  pageNumberPosition: PageNumberPosition;
  pageNumberFontSize: number;
  pageNumberColor: string;
  pageNumberMargin: number;
  startNumber: number;
  skipFirstPage: boolean;
  onProgress?: ProgressCallback;
}

export interface ProtectOptions {
  userPassword: string;
  ownerPassword?: string;
  allowPrinting?: boolean;
  allowCopying?: boolean;
  allowModifying?: boolean;
  onProgress?: ProgressCallback;
}

export interface UnlockOptions {
  password: string;
  renderScale?: number;
  quality?: number;
  onProgress?: ProgressCallback;
}

export interface UnlockResult {
  bytes: Uint8Array;
  pageCount: number;
  wasEncrypted: boolean;
}
