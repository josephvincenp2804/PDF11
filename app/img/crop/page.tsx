import type { Metadata } from "next";
import { CropTool } from "@/components/img/crop-tool";

export const metadata: Metadata = {
  title: "Crop & Rotate Images",
  description:
    "Crop images with aspect ratio presets, rotate 90°, and flip horizontally or vertically in your browser.",
};

export default function ImgCropPage() {
  return <CropTool />;
}
