import JSZip from "jszip";
import { downloadBlob, sanitizeFilename } from "@/lib/utils";
import type { ProcessedImageResult } from "./types";

export async function downloadResultsAsZip(
  results: ProcessedImageResult[],
  zipName = "img11-export.zip"
): Promise<void> {
  const zip = new JSZip();
  const seen = new Map<string, number>();

  for (const item of results) {
    let name = sanitizeFilename(item.outputName);
    const count = seen.get(name) ?? 0;
    if (count > 0) {
      const dot = name.lastIndexOf(".");
      name =
        dot > 0
          ? `${name.slice(0, dot)}-${count}${name.slice(dot)}`
          : `${name}-${count}`;
    }
    seen.set(sanitizeFilename(item.outputName), count + 1);
    zip.file(name, item.blob);
  }

  const blob = await zip.generateAsync({ type: "blob" });
  downloadBlob(blob, zipName);
}
