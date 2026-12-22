import { degrees, PDFDocument } from "pdf-lib";
import type { OrganizePageItem, ProgressCallback } from "./types";

export async function applyOrganizeChanges(
  sourceBytes: Uint8Array,
  items: OrganizePageItem[],
  onProgress?: ProgressCallback
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const active = items.filter((item) => !item.deleted);
  if (active.length === 0) {
    throw new Error("At least one page must remain in the document.");
  }

  onProgress?.({ percent: 15, label: "Loading PDF…" });
  const srcDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: false });
  const outDoc = await PDFDocument.create();
  outDoc.setCreator("PDF11");
  outDoc.setProducer("PDF11");

  const indices = active.map((item) => item.sourcePageIndex);
  const copiedPages = await outDoc.copyPages(srcDoc, indices);

  for (let i = 0; i < copiedPages.length; i++) {
    const page = copiedPages[i];
    const delta = ((active[i].rotation % 360) + 360) % 360;
    if (delta !== 0) {
      const currentAngle = page.getRotation().angle;
      page.setRotation(degrees((currentAngle + delta) % 360));
    }
    outDoc.addPage(page);

    onProgress?.({
      percent: Math.round(25 + ((i + 1) / copiedPages.length) * 65),
      label: `Applying changes to page ${i + 1} of ${copiedPages.length}…`,
    });
  }

  onProgress?.({ percent: 95, label: "Saving organized PDF…" });
  const saved = await outDoc.save({ useObjectStreams: true });
  onProgress?.({ percent: 100, label: "Done" });

  return { bytes: saved, pageCount: outDoc.getPageCount() };
}

