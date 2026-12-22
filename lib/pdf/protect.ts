import { PDFDocument } from "pdf-lib";
import { encryptPDF } from "@pdfsmaller/pdf-encrypt-lite";
import {
  canvasToBlob,
  closePdfDocument,
  isPasswordError,
  openPdfDocument,
  releaseCanvas,
  renderPageToCanvas,
} from "./pdfjs-loader";
import type { ProtectOptions, UnlockOptions, UnlockResult } from "./types";

/**
 * Encrypts a PDF locally in the browser with 128-bit RC4 PDF encryption.
 */
export async function protectPdf(
  sourceBytes: Uint8Array,
  options: ProtectOptions
): Promise<Uint8Array> {
  const {
    userPassword,
    ownerPassword,
    allowPrinting = true,
    allowCopying = true,
    allowModifying = true,
    onProgress,
  } = options;
  if (!userPassword.trim()) {
    throw new Error("Please enter a password to protect the PDF.");
  }

  onProgress?.({ percent: 20, label: "Validating PDF structure…" });
  // Ensure file is valid and unencrypted before encrypting
  try {
    await PDFDocument.load(sourceBytes, { ignoreEncryption: false });
  } catch (err) {
    if (isPasswordError(err)) {
      throw new Error("This PDF is already password-protected. Unlock it first.");
    }
    throw new Error("Could not parse this PDF file.");
  }

  onProgress?.({ percent: 55, label: "Encrypting with 128-bit security…" });
  const encrypted = await encryptPDF(sourceBytes.slice(), userPassword, {
    ownerPassword: ownerPassword?.trim() || userPassword,
    allowPrinting,
    allowCopying,
    allowModifying,
  });

  onProgress?.({ percent: 100, label: "PDF encrypted successfully" });
  return encrypted;
}

/**
 * Decrypts a password-protected PDF completely client-side using pdfjs-dist
 * and rebuilds a clean, unlocked PDF via pdf-lib.
 */
export async function unlockPdf(
  sourceBytes: Uint8Array,
  options: UnlockOptions
): Promise<UnlockResult> {
  const { password, renderScale = 2.0, quality = 0.92, onProgress } = options;

  onProgress?.({ percent: 10, label: "Verifying password…" });

  // First check if the PDF is actually encrypted
  let wasEncrypted = false;
  try {
    const plain = await PDFDocument.load(sourceBytes, { ignoreEncryption: false });
    const bytes = await plain.save({ useObjectStreams: true });
    onProgress?.({ percent: 100, label: "PDF was not password-protected" });
    return { bytes, pageCount: plain.getPageCount(), wasEncrypted: false };
  } catch {
    wasEncrypted = true;
  }

  let doc;
  try {
    doc = await openPdfDocument(sourceBytes, { password });
  } catch (err) {
    if (isPasswordError(err)) {
      throw new Error("Incorrect password. Please check and try again.");
    }
    throw new Error("Could not open this PDF file.");
  }

  try {
    const pageCount = doc.numPages;
    const outDoc = await PDFDocument.create();
    outDoc.setCreator("PDF11");
    outDoc.setProducer("PDF11");

    for (let p = 1; p <= pageCount; p++) {
      onProgress?.({
        percent: Math.round(15 + (p / pageCount) * 80),
        label: `Unlocking page ${p} of ${pageCount}…`,
      });

      const { canvas, pageWidthPt, pageHeightPt } = await renderPageToCanvas(
        doc,
        p,
        renderScale,
        { maxDimension: 3600 }
      );
      const blob = await canvasToBlob(canvas, "image/jpeg", quality);
      releaseCanvas(canvas);

      const imgBytes = new Uint8Array(await blob.arrayBuffer());
      const embedded = await outDoc.embedJpg(imgBytes);
      const page = outDoc.addPage([pageWidthPt, pageHeightPt]);
      page.drawImage(embedded, {
        x: 0,
        y: 0,
        width: pageWidthPt,
        height: pageHeightPt,
      });
    }

    onProgress?.({ percent: 97, label: "Saving unlocked PDF…" });
    const bytes = await outDoc.save({ useObjectStreams: true });
    onProgress?.({ percent: 100, label: "PDF unlocked successfully" });

    return { bytes, pageCount, wasEncrypted };
  } finally {
    await closePdfDocument(doc);
  }
}
