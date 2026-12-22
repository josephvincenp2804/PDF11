export type ToolId =
  | "compress"
  | "image-to-pdf"
  | "pdf-to-image"
  | "merge"
  | "split"
  | "organize"
  | "watermark"
  | "protect";

export type ToolCategory = "optimize" | "convert" | "edit" | "security";

export interface ToolDefinition {
  id: ToolId;
  title: string;
  shortTitle: string;
  href: string;
  description: string;
  category: ToolCategory;
  accept: "pdf" | "image" | "pdf-multi";
  badge?: string;
  accentClass: string;
  iconBgClass: string;
  keywords: string[];
}

export const TOOLS: ToolDefinition[] = [
  {
    id: "compress",
    title: "Smart PDF Compressor",
    shortTitle: "Compress PDF",
    href: "/tools/compress",
    description:
      "Shrink PDFs with presets or dial in an exact target size like 100 KB, 250 KB, or 2 MB.",
    category: "optimize",
    accept: "pdf",
    badge: "Target KB",
    accentClass: "text-rose-600 dark:text-rose-400",
    iconBgClass: "bg-rose-500/10 text-rose-600 dark:text-rose-400 ring-rose-500/20",
    keywords: ["compress", "shrink", "reduce", "size", "kb", "mb", "optimize", "target"],
  },
  {
    id: "image-to-pdf",
    title: "Image to PDF",
    shortTitle: "Image to PDF",
    href: "/tools/image-to-pdf",
    description:
      "Combine JPG, PNG, and WebP images into a clean PDF with custom page size, orientation, and margins.",
    category: "convert",
    accept: "image",
    accentClass: "text-amber-600 dark:text-amber-400",
    iconBgClass: "bg-amber-500/10 text-amber-600 dark:text-amber-400 ring-amber-500/20",
    keywords: ["image", "jpg", "jpeg", "png", "webp", "photo", "convert", "pdf"],
  },
  {
    id: "pdf-to-image",
    title: "PDF to Image",
    shortTitle: "PDF to Image",
    href: "/tools/pdf-to-image",
    description:
      "Render every PDF page as crisp PNG or JPG images and save individually or as a single ZIP.",
    category: "convert",
    accept: "pdf",
    accentClass: "text-emerald-600 dark:text-emerald-400",
    iconBgClass: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-emerald-500/20",
    keywords: ["pdf", "image", "jpg", "png", "zip", "export", "render", "raster"],
  },
  {
    id: "merge",
    title: "Merge PDF",
    shortTitle: "Merge PDF",
    href: "/tools/merge",
    description:
      "Upload multiple PDFs, preview page counts, drag to reorder, and fuse into a single file.",
    category: "edit",
    accept: "pdf-multi",
    accentClass: "text-sky-600 dark:text-sky-400",
    iconBgClass: "bg-sky-500/10 text-sky-600 dark:text-sky-400 ring-sky-500/20",
    keywords: ["merge", "combine", "join", "concat", "multiple"],
  },
  {
    id: "split",
    title: "Split & Extract Pages",
    shortTitle: "Split & Extract",
    href: "/tools/split",
    description:
      "Select thumbnails visually, extract ranges like 1-3, 5, or split every page into separate PDFs.",
    category: "edit",
    accept: "pdf",
    accentClass: "text-violet-600 dark:text-violet-400",
    iconBgClass: "bg-violet-500/10 text-violet-600 dark:text-violet-400 ring-violet-500/20",
    keywords: ["split", "extract", "range", "separate", "cut", "pages"],
  },
  {
    id: "organize",
    title: "Organize, Rotate & Delete",
    shortTitle: "Organize Pages",
    href: "/tools/organize",
    description:
      "Reorder pages by dragging, rotate 90° clockwise or counter-clockwise, and delete unwanted pages.",
    category: "edit",
    accept: "pdf",
    accentClass: "text-indigo-600 dark:text-indigo-400",
    iconBgClass: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 ring-indigo-500/20",
    keywords: ["organize", "rotate", "delete", "reorder", "rearrange", "pages", "remove"],
  },
  {
    id: "watermark",
    title: "Watermark & Page Numbers",
    shortTitle: "Watermark",
    href: "/tools/watermark",
    description:
      "Stamp custom text watermarks and auto-numbered headers or footers with live page preview.",
    category: "edit",
    accept: "pdf",
    accentClass: "text-teal-600 dark:text-teal-400",
    iconBgClass: "bg-teal-500/10 text-teal-600 dark:text-teal-400 ring-teal-500/20",
    keywords: ["watermark", "stamp", "page numbers", "header", "footer", "opacity", "text"],
  },
  {
    id: "protect",
    title: "Protect & Unlock PDF",
    shortTitle: "Protect & Unlock",
    href: "/tools/protect",
    description:
      "Encrypt PDFs with a password locally or unlock password-protected PDFs right inside your browser.",
    category: "security",
    accept: "pdf",
    badge: "128-bit",
    accentClass: "text-zinc-900 dark:text-zinc-100",
    iconBgClass: "bg-zinc-500/10 text-zinc-800 dark:text-zinc-200 ring-zinc-500/20",
    keywords: ["protect", "encrypt", "password", "lock", "unlock", "decrypt", "security"],
  },
];

export const TOOL_BY_ID: Record<ToolId, ToolDefinition> = TOOLS.reduce(
  (acc, tool) => {
    acc[tool.id] = tool;
    return acc;
  },
  {} as Record<ToolId, ToolDefinition>
);

export const CATEGORY_LABELS: Record<ToolCategory | "all", string> = {
  all: "All Tools",
  optimize: "Optimize",
  convert: "Convert",
  edit: "Edit & Arrange",
  security: "Security",
};

