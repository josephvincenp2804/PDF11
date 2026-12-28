import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ImgFileHandoffProvider } from "@/components/providers/img-file-handoff-provider";
import { PHOTO_KEYWORDS, SITE_URL } from "@/lib/seo";

export const metadata: Metadata = {
  title: {
    default: "IMG11 — Free Online Photo Editor, Image Compressor & Photo Tools",
    template: "%s | IMG11",
  },
  description:
    "Free, fast, zero-storage online photo editor and image tools. Compress photos to exact KB/MB, convert JPG/PNG/WebP/AVIF/HEIC, resize, crop, scrub EXIF & GPS metadata, blur/redact, watermark, and create passport photo sheets privately in Chrome or any browser.",
  alternates: {
    canonical: "/img",
  },
  openGraph: {
    type: "website",
    url: `${SITE_URL}/img`,
    siteName: "IMG11 by PDF11",
    title: "IMG11 — Free Online Photo Editor & Image Tools",
    description:
      "Compress photos to exact KB/MB, convert HEIC/WebP/AVIF, resize, crop, remove EXIF/GPS metadata, redact, watermark, and build passport photo sheets — 100% client-side.",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "IMG11 — Free Online Photo Editor & Image Tools",
    description:
      "Zero-storage browser photo tools: target-KB compression, HEIC converter, EXIF scrubber, blur redaction & passport sheets.",
  },
  keywords: PHOTO_KEYWORDS,
};

export default function ImgLayout({ children }: { children: ReactNode }) {
  return <ImgFileHandoffProvider>{children}</ImgFileHandoffProvider>;
}
