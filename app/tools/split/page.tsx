import type { Metadata } from "next";
import { SplitTool } from "@/components/tools/split-tool";

export const metadata: Metadata = {
  title: "Split & Extract Pages",
  description:
    "Visually select PDF pages, extract custom ranges like 1-3, 5, or split every page into separate PDF files as a ZIP.",
};

export default function SplitPage() {
  return <SplitTool />;
}

