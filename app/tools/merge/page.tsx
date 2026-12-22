import type { Metadata } from "next";
import { MergeTool } from "@/components/tools/merge-tool";

export const metadata: Metadata = {
  title: "Merge PDF",
  description:
    "Combine multiple PDF documents into one file. Preview page counts, drag to reorder, and download privately.",
};

export default function MergePage() {
  return <MergeTool />;
}

