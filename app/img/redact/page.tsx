import type { Metadata } from "next";
import { RedactTool } from "@/components/img/redact-tool";

export const metadata: Metadata = {
  title: "Redact & Blur Images",
  description:
    "Draw blur, pixelate, or solid black redaction boxes over sensitive information in screenshots and photos.",
};

export default function ImgRedactPage() {
  return <RedactTool />;
}
