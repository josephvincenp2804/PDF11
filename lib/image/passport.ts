import { sanitizeFilename, stripExtension } from "@/lib/utils";
import { canvasToBlob, decodeImageFile } from "./decode";
import type { ProcessedImageResult } from "./types";

export interface PassportPreset {
  id: string;
  label: string;
  region: string;
  widthMm: number;
  heightMm: number;
  dpi: number;
  recommendedKb?: number;
}

export const PASSPORT_PRESETS: PassportPreset[] = [
  {
    id: "in-passport",
    label: "35 × 45 mm",
    region: "India / EU / UK",
    widthMm: 35,
    heightMm: 45,
    dpi: 300,
    recommendedKb: 100,
  },
  {
    id: "us-passport",
    label: "2 × 2 in",
    region: "US / Visa",
    widthMm: 50.8,
    heightMm: 50.8,
    dpi: 300,
    recommendedKb: 240,
  },
  {
    id: "in-exam",
    label: "35 × 45 mm (Exam)",
    region: "SSC / UPSC / Forms",
    widthMm: 35,
    heightMm: 45,
    dpi: 200,
    recommendedKb: 50,
  },
  {
    id: "signature",
    label: "140 × 60 px",
    region: "Signature Box",
    widthMm: 35,
    heightMm: 15,
    dpi: 102,
    recommendedKb: 20,
  },
  {
    id: "pan",
    label: "25 × 35 mm",
    region: "PAN / ID Card",
    widthMm: 25,
    heightMm: 35,
    dpi: 300,
    recommendedKb: 50,
  },
];

export function presetPixelSize(preset: PassportPreset): { width: number; height: number } {
  const pxPerMm = preset.dpi / 25.4;
  return {
    width: Math.max(60, Math.round(preset.widthMm * pxPerMm)),
    height: Math.max(40, Math.round(preset.heightMm * pxPerMm)),
  };
}

export interface PassportExportOptions {
  preset: PassportPreset;
  zoom: number; // 1..2.5
  offsetX: number; // -1..1
  offsetY: number; // -1..1
  background: string;
  targetKb?: number;
  sheetMode: "single" | "a4-sheet";
  copies?: number;
}

function renderSinglePhoto(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number,
  zoom: number,
  offsetX: number,
  offsetY: number,
  background: string
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable.");

  ctx.fillStyle = background;
  ctx.fillRect(0, 0, targetW, targetH);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const coverScale = Math.max(targetW / srcW, targetH / srcH) * Math.max(1, zoom);
  const drawW = srcW * coverScale;
  const drawH = srcH * coverScale;

  const maxShiftX = Math.max(0, (drawW - targetW) / 2);
  const maxShiftY = Math.max(0, (drawH - targetH) / 2);

  const dx = (targetW - drawW) / 2 - offsetX * maxShiftX;
  const dy = (targetH - drawH) / 2 - offsetY * maxShiftY;

  ctx.drawImage(source, dx, dy, drawW, drawH);
  return canvas;
}

async function encodeWithKbCap(
  canvas: HTMLCanvasElement,
  targetKb?: number
): Promise<{ blob: Blob; targetHit: boolean }> {
  if (!targetKb || targetKb <= 0) {
    const blob = await canvasToBlob(canvas, "image/jpeg", 0.94);
    return { blob, targetHit: true };
  }

  const targetBytes = targetKb * 1024;
  const high = await canvasToBlob(canvas, "image/jpeg", 0.95);
  if (high.size <= targetBytes) return { blob: high, targetHit: true };

  let lo = 0.08;
  let hi = 0.95;
  let best = await canvasToBlob(canvas, "image/jpeg", lo);
  if (best.size > targetBytes) return { blob: best, targetHit: false };

  for (let i = 0; i < 8; i++) {
    const mid = (lo + hi) / 2;
    const probe = await canvasToBlob(canvas, "image/jpeg", mid);
    if (probe.size <= targetBytes) {
      best = probe;
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return { blob: best, targetHit: true };
}

export async function generatePassportPhoto(
  file: File,
  options: PassportExportOptions
): Promise<ProcessedImageResult> {
  const decoded = await decodeImageFile(file);
  try {
    const { width: photoW, height: photoH } = presetPixelSize(options.preset);
    const single = renderSinglePhoto(
      decoded.source,
      decoded.width,
      decoded.height,
      photoW,
      photoH,
      options.zoom,
      options.offsetX,
      options.offsetY,
      options.background
    );

    const base = sanitizeFilename(stripExtension(file.name));

    if (options.sheetMode === "single") {
      const { blob, targetHit } = await encodeWithKbCap(single, options.targetKb);
      return {
        id: `${file.name}-${Date.now()}`,
        originalName: file.name,
        outputName: `${base}-${options.preset.id}.jpg`,
        originalSize: file.size,
        outputSize: blob.size,
        originalWidth: decoded.width,
        originalHeight: decoded.height,
        width: photoW,
        height: photoH,
        mimeType: "image/jpeg",
        blob,
        previewUrl: URL.createObjectURL(blob),
        targetHit,
      };
    }

    // A4 print sheet at 300 DPI (2480 x 3508 px)
    const sheetDpi = 300;
    const pxPerMm = sheetDpi / 25.4;
    const sheetW = Math.round(210 * pxPerMm);
    const sheetH = Math.round(297 * pxPerMm);
    const cellW = Math.round(options.preset.widthMm * pxPerMm);
    const cellH = Math.round(options.preset.heightMm * pxPerMm);
    const gap = Math.round(5 * pxPerMm);
    const margin = Math.round(12 * pxPerMm);

    const sheet = document.createElement("canvas");
    sheet.width = sheetW;
    sheet.height = sheetH;
    const ctx = sheet.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable.");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, sheetW, sheetH);

    const cols = Math.max(1, Math.floor((sheetW - margin * 2 + gap) / (cellW + gap)));
    const maxRows = Math.max(1, Math.floor((sheetH - margin * 2 + gap) / (cellH + gap)));
    const maxCopies = cols * maxRows;
    const count = Math.max(1, Math.min(maxCopies, options.copies ?? 8));

    for (let i = 0; i < count; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = margin + col * (cellW + gap);
      const y = margin + row * (cellH + gap);

      ctx.drawImage(single, x, y, cellW, cellH);

      // Subtle cut border
      ctx.strokeStyle = "#d4d4d8";
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, cellW, cellH);
    }

    const blob = await canvasToBlob(sheet, "image/jpeg", 0.94);
    return {
      id: `${file.name}-sheet-${Date.now()}`,
      originalName: file.name,
      outputName: `${base}-${options.preset.id}-a4-sheet.jpg`,
      originalSize: file.size,
      outputSize: blob.size,
      originalWidth: decoded.width,
      originalHeight: decoded.height,
      width: sheetW,
      height: sheetH,
      mimeType: "image/jpeg",
      blob,
      previewUrl: URL.createObjectURL(blob),
    };
  } finally {
    decoded.dispose();
  }
}
