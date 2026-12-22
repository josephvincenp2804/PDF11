import type { Metadata } from "next";
import { WatermarkTool } from "@/components/tools/watermark-tool";

export const metadata: Metadata = {
  title: "Watermark & Page Numbers",
  description:
    "Add customizable text watermarks and auto-numbered headers or footers with live page preview — zero server storage.",
};

export default function WatermarkPage() {
  return <WatermarkTool />;
}

