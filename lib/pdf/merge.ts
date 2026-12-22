import { PDFDocument } from "pdf-lib";
import type { MergeFileItem, ProgressCallback } from "./types";

export async function mergePdfs(
  items: MergeFileItem[],
  onProgress?: ProgressCallback
): Promise<{ bytes: Uint8Array; totalPages: number }> {
  if (items.length < 2) {
    throw new Error("Add at least two PDF files to merge.");
  }

  const merged = await PDFDocument.create();
  merged.setCreator("PDF11");
  merged.setProducer("PDF11");

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    onProgress?.({
      percent: Math.round((i / items.length) * 90),
      label: `Merging ${item.name} (${i + 1}/${items.length})…`,
    });

    const bytes = new Uint8Array(await item.file.arrayBuffer());
    let srcDoc: PDFDocument;
    try {
      srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: false });
    } catch {
      throw new Error(
        `Could not read "${item.name}". It may be password-protected or corrupted.`
      );
    }

    const indices = srcDoc.getPageIndices();
    const copied = await merged.copyPages(srcDoc, indices);
    for (const page of copied) {
      merged.addPage(page);
    }
  }

  onProgress?.({ percent: 95, label: "Finalizing merged PDF…" });
  const saved = await merged.save({ useObjectStreams: true });
  onProgress?.({ percent: 100, label: "Merge complete" });

  return { bytes: saved, totalPages: merged.getPageCount() };
}

