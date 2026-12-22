import type { Metadata } from "next";
import { ImageToPdfTool } from "@/components/tools/image-to-pdf-tool";

export const metadata: Metadata = {
  title: "Image to PDF (JPG, PNG, WebP)",
  description:
    "Convert multiple JPG, PNG, and WebP images into a single PDF with custom page sizes, orientation, and margins — 100% locally.",
};

export default function ImageToPdfPage() {
  return <ImageToPdfTool />;
}

