import { extensionForMime, sanitizeFilename, stripExtension } from "@/lib/utils";
import { canvasToBlob, decodeImageFile, drawToCanvas } from "./decode";
import type { ProcessedImageResult } from "./types";

export interface MetadataEntry {
  group: "GPS" | "Camera" | "Capture" | "File";
  label: string;
  value: string;
}

export interface InspectedMetadata {
  hasGps: boolean;
  hasExif: boolean;
  latitude?: number;
  longitude?: number;
  entries: MetadataEntry[];
  rawCount: number;
}

function formatVal(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (val instanceof Date) return val.toISOString().replace("T", " ").slice(0, 19);
  if (Array.isArray(val)) return val.map(String).join(", ");
  if (typeof val === "number") return Number.isInteger(val) ? String(val) : val.toFixed(4);
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
}

export async function inspectImageMetadata(file: File): Promise<InspectedMetadata> {
  const entries: MetadataEntry[] = [];
  let hasGps = false;
  let latitude: number | undefined;
  let longitude: number | undefined;
  let rawCount = 0;

  try {
    const exifr = await import("exifr");
    const parsed = (await exifr.parse(file, {
      tiff: true,
      exif: true,
      gps: true,
      iptc: true,
      xmp: true,
      jfif: false,
    })) as Record<string, unknown> | null;

    if (parsed && typeof parsed === "object") {
      rawCount = Object.keys(parsed).length;

      if (typeof parsed.latitude === "number" && typeof parsed.longitude === "number") {
        hasGps = true;
        latitude = parsed.latitude;
        longitude = parsed.longitude;
        entries.push({
          group: "GPS",
          label: "Coordinates",
          value: `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`,
        });
      }
      if (parsed.GPSAltitude !== undefined) {
        hasGps = true;
        entries.push({
          group: "GPS",
          label: "Altitude",
          value: `${formatVal(parsed.GPSAltitude)} m`,
        });
      }

      const cameraKeys: Array<[string, string]> = [
        ["Make", "Make"],
        ["Model", "Model"],
        ["LensModel", "Lens"],
        ["Software", "Software"],
        ["Artist", "Artist"],
        ["Copyright", "Copyright"],
      ];
      for (const [key, label] of cameraKeys) {
        if (parsed[key] !== undefined && String(parsed[key]).trim()) {
          entries.push({ group: "Camera", label, value: formatVal(parsed[key]) });
        }
      }

      const captureKeys: Array<[string, string]> = [
        ["DateTimeOriginal", "Date Taken"],
        ["CreateDate", "Created"],
        ["ModifyDate", "Modified"],
        ["ExposureTime", "Shutter Speed"],
        ["FNumber", "Aperture"],
        ["ISO", "ISO"],
        ["FocalLength", "Focal Length"],
      ];
      for (const [key, label] of captureKeys) {
        if (parsed[key] !== undefined) {
          let v = formatVal(parsed[key]);
          if (key === "FNumber") v = `f/${v}`;
          if (key === "FocalLength") v = `${v} mm`;
          if (key === "ExposureTime" && typeof parsed[key] === "number" && parsed[key] < 1) {
            v = `1/${Math.round(1 / (parsed[key] as number))}s`;
          }
          entries.push({ group: "Capture", label, value: v });
        }
      }
    }
  } catch {
    // Non-fatal: file may not contain parseable EXIF blocks (e.g., PNG/WebP)
  }

  return {
    hasGps,
    hasExif: rawCount > 0 || entries.length > 0,
    latitude,
    longitude,
    entries,
    rawCount,
  };
}

/**
 * Re-encodes pixels through a clean Canvas so all EXIF, GPS, IPTC, XMP, and
 * camera maker-note chunks are permanently removed.
 */
export async function stripImageMetadata(file: File): Promise<ProcessedImageResult> {
  const decoded = await decodeImageFile(file);
  try {
    const outMime =
      decoded.mimeType === "image/png" || decoded.mimeType === "image/webp"
        ? decoded.mimeType
        : "image/jpeg";
    const bg = outMime === "image/jpeg" ? "#ffffff" : undefined;
    const canvas = drawToCanvas(decoded.source, decoded.width, decoded.height, {
      background: bg,
    });
    const blob = await canvasToBlob(
      canvas,
      outMime,
      outMime === "image/png" ? undefined : 0.94
    );
    const base = sanitizeFilename(stripExtension(file.name));
    return {
      id: `${file.name}-${Date.now()}`,
      originalName: file.name,
      outputName: `${base}-clean.${extensionForMime(outMime)}`,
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
