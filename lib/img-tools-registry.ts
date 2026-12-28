export type ImgToolId =
  | "compress"
  | "convert"
  | "resize"
  | "crop"
  | "metadata"
  | "redact"
  | "watermark"
  | "passport";

export type ImgToolCategory = "optimize" | "convert" | "edit" | "privacy";

export interface ImgToolDefinition {
  id: ImgToolId;
  title: string;
  shortTitle: string;
  href: string;
  description: string;
  category: ImgToolCategory;
  multiple: boolean;
  badge?: string;
  accentClass: string;
  iconBgClass: string;
  keywords: string[];
}

export const IMG_TOOLS: ImgToolDefinition[] = [
  {
    id: "compress",
    title: "Smart Image Compressor",
    shortTitle: "Compress",
    href: "/img/compress",
    description:
      "Shrink images with presets or dial in an exact target size like 50 KB, 100 KB, or 500 KB.",
    category: "optimize",
    multiple: true,
    badge: "KB",
    accentClass: "text-sky-600 dark:text-sky-400",
    iconBgClass: "bg-sky-500/10 text-sky-600 dark:text-sky-400 ring-sky-500/20",
    keywords: ["compress", "shrink", "reduce", "size", "kb", "mb", "optimize", "target"],
  },
  {
    id: "convert",
    title: "Format Converter",
    shortTitle: "Convert",
    href: "/img/convert",
    description:
      "Batch convert JPG, PNG, WebP, AVIF, and HEIC photos locally with quality controls and ZIP export.",
    category: "convert",
    multiple: true,
    accentClass: "text-amber-600 dark:text-amber-400",
    iconBgClass: "bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-amber-500/20",
    keywords: ["convert", "jpg", "jpeg", "png", "webp", "avif", "heic", "format"],
  },
  {
    id: "resize",
    title: "Resize & Fit",
    shortTitle: "Resize",
    href: "/img/resize",
    description:
      "Resize batches by exact pixels, percentage, or social presets while locking aspect ratio.",
    category: "edit",
    multiple: true,
    accentClass: "text-emerald-600 dark:text-emerald-400",
    iconBgClass: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-emerald-500/20",
    keywords: ["resize", "scale", "dimensions", "width", "height", "px", "percent"],
  },
  {
    id: "crop",
    title: "Crop & Rotate",
    shortTitle: "Crop & Rotate",
    href: "/img/crop",
    description:
      "Interactive cropper with aspect ratio presets, 90° rotation, and horizontal or vertical flip.",
    category: "edit",
    multiple: false,
    accentClass: "text-violet-600 dark:text-violet-400",
    iconBgClass: "bg-violet-500/10 text-violet-600 dark:text-violet-400 ring-violet-500/20",
    keywords: ["crop", "rotate", "flip", "trim", "aspect", "ratio", "square"],
  },
  {
    id: "metadata",
    title: "EXIF & Metadata Scrubber",
    shortTitle: "EXIF Scrubber",
    href: "/img/metadata",
    description:
      "Inspect camera, lens, timestamp, and GPS metadata, then strip it completely in one click.",
    category: "privacy",
    multiple: true,
    badge: "GPS",
    accentClass: "text-indigo-600 dark:text-indigo-400",
    iconBgClass: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 ring-indigo-500/20",
    keywords: ["exif", "metadata", "gps", "location", "privacy", "strip", "remove", "camera"],
  },
  {
    id: "redact",
    title: "Redact & Blur",
    shortTitle: "Redact & Blur",
    href: "/img/redact",
    description:
      "Draw blur, pixelate, or solid black redaction boxes over sensitive details in screenshots and IDs.",
    category: "privacy",
    multiple: false,
    accentClass: "text-rose-600 dark:text-rose-400",
    iconBgClass: "bg-rose-500/10 text-rose-600 dark:text-rose-400 ring-rose-500/20",
    keywords: ["redact", "blur", "pixelate", "hide", "censor", "mask", "privacy"],
  },
  {
    id: "watermark",
    title: "Watermark & Stamp",
    shortTitle: "Watermark",
    href: "/img/watermark",
    description:
      "Stamp custom text or logo watermarks in corners, diagonally, or tiled across batches.",
    category: "edit",
    multiple: true,
    accentClass: "text-teal-600 dark:text-teal-400",
    iconBgClass: "bg-teal-500/10 text-teal-600 dark:text-teal-400 ring-teal-500/20",
    keywords: ["watermark", "stamp", "logo", "text", "opacity", "tile", "brand"],
  },
  {
    id: "passport",
    title: "Passport & ID Sheet",
    shortTitle: "ID & Passport",
    href: "/img/passport",
    description:
      "Fit photos to standard passport or visa dimensions, cap file size in KB, or export an A4 print sheet.",
    category: "convert",
    multiple: false,
    accentClass: "text-zinc-900 dark:text-zinc-100",
    iconBgClass: "bg-zinc-500/10 text-zinc-800 dark:text-zinc-200 ring-zinc-500/20",
    keywords: ["passport", "visa", "id", "photo", "sheet", "a4", "print", "signature"],
  },
];

export const IMG_TOOL_BY_ID: Record<ImgToolId, ImgToolDefinition> = IMG_TOOLS.reduce(
  (acc, tool) => {
    acc[tool.id] = tool;
    return acc;
  },
  {} as Record<ImgToolId, ImgToolDefinition>
);

export const IMAGE_ACCEPT =
  "image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,image/bmp,.jpg,.jpeg,.png,.webp,.avif,.heic,.heif,.bmp";
