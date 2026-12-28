import type { Metadata } from "next";
import { WatermarkTool } from "@/components/img/watermark-tool";

export const metadata: Metadata = {
  title: "Watermark & Stamp Images",
  description:
    "Stamp text or logo watermarks on batches of images with live preview in your browser.",
};

export default function ImgWatermarkPage() {
  return <WatermarkTool />;
}
