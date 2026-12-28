import type { Metadata } from "next";
import { CompressTool } from "@/components/img/compress-tool";

export const metadata: Metadata = {
  title: "Smart Image Compressor",
  description:
    "Compress JPG, PNG, WebP, AVIF, and HEIC images to an exact KB or MB target size privately in your browser.",
};

export default function ImgCompressPage() {
  return <CompressTool />;
}
