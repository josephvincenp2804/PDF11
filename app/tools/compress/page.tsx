import type { Metadata } from "next";
import { CompressTool } from "@/components/tools/compress-tool";

export const metadata: Metadata = {
  title: "Smart PDF Compressor (Target KB/MB)",
  description:
    "Compress PDF files to an exact KB or MB target size (e.g. 100 KB, 250 KB, 2 MB) completely in your browser with zero uploads.",
};

export default function CompressPage() {
  return <CompressTool />;
}

