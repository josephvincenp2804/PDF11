import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ImgFileHandoffProvider } from "@/components/providers/img-file-handoff-provider";

export const metadata: Metadata = {
  title: {
    default: "IMG11 — Fast, Zero-Storage Image Suite",
    template: "%s | IMG11",
  },
  description:
    "100% client-side image toolkit. Compress images to an exact KB/MB target, convert JPG/PNG/WebP/AVIF/HEIC, resize, crop, scrub EXIF metadata, redact, watermark, and create passport photo sheets privately in your browser.",
};

export default function ImgLayout({ children }: { children: ReactNode }) {
  return <ImgFileHandoffProvider>{children}</ImgFileHandoffProvider>;
}
