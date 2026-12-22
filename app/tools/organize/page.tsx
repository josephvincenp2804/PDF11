import type { Metadata } from "next";
import { OrganizeTool } from "@/components/tools/organize-tool";

export const metadata: Metadata = {
  title: "Organize, Rotate & Delete Pages",
  description:
    "Reorder pages with drag-and-drop, rotate individual pages 90° CW/CCW, and delete unwanted pages privately inside your browser.",
};

export default function OrganizePage() {
  return <OrganizeTool />;
}

