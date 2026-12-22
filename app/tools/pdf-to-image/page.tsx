import type { Metadata } from "next";
import { PdfToImageTool } from "@/components/tools/pdf-to-image-tool";

export const metadata: Metadata = {
  title: "PDF to Image (PNG & JPG)",
  description:
    "Convert PDF pages into crisp PNG or JPG images and download individually or bundled as a ZIP file right in your browser.",
};

export default function PdfToImagePage() {
  return <PdfToImageTool />;
}

