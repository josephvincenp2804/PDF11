import type { Metadata } from "next";
import { PassportTool } from "@/components/img/passport-tool";

export const metadata: Metadata = {
  title: "Passport & ID Photo Sheet",
  description:
    "Create standard passport, visa, exam form photos with exact KB limits or an A4 300 DPI print sheet in your browser.",
};

export default function ImgPassportPage() {
  return <PassportTool />;
}
