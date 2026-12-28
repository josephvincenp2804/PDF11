import type { Metadata } from "next";
import { MetadataTool } from "@/components/img/metadata-tool";

export const metadata: Metadata = {
  title: "EXIF & Metadata Scrubber",
  description:
    "Inspect and permanently strip EXIF, GPS location, camera, and XMP metadata from images in your browser.",
};

export default function ImgMetadataPage() {
  return <MetadataTool />;
}
