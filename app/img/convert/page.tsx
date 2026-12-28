import type { Metadata } from "next";
import { ConvertTool } from "@/components/img/convert-tool";

export const metadata: Metadata = {
  title: "Format Converter",
  description:
    "Batch convert JPG, PNG, WebP, AVIF, and HEIC images privately in your browser.",
};

export default function ImgConvertPage() {
  return <ConvertTool />;
}
