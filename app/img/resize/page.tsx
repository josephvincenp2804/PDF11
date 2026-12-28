import type { Metadata } from "next";
import { ResizeTool } from "@/components/img/resize-tool";

export const metadata: Metadata = {
  title: "Resize & Fit Images",
  description:
    "Batch resize images by exact pixels, percentage, max edge, or social media presets in your browser.",
};

export default function ImgResizePage() {
  return <ResizeTool />;
}
