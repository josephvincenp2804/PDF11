import type { Metadata } from "next";
import { ProtectTool } from "@/components/tools/protect-tool";

export const metadata: Metadata = {
  title: "Protect & Unlock PDF",
  description:
    "Encrypt PDFs with 128-bit password protection or decrypt locked PDFs locally in your browser without uploading files.",
};

export default function ProtectPage() {
  return <ProtectTool />;
}

