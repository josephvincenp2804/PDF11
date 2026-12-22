import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { hexToRgbNormalized } from "@/lib/utils";
import type { WatermarkOptions } from "./types";

export async function applyWatermarkAndPageNumbers(
  sourceBytes: Uint8Array,
  options: WatermarkOptions
): Promise<Uint8Array> {
  const {
    enableWatermark,
    text,
    fontSize,
    opacity,
    color,
    rotation,
    position,
    enablePageNumbers,
    pageNumberFormat,
    pageNumberPosition,
    pageNumberFontSize,
    pageNumberColor,
    pageNumberMargin,
    startNumber,
    skipFirstPage,
    onProgress,
  } = options;

  if (!enableWatermark && !enablePageNumbers) {
    throw new Error("Enable a watermark or page numbers before applying.");
  }

  const pdfDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: false });
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const pages = pdfDoc.getPages();
  const totalPages = pages.length;

  const wmRgb = hexToRgbNormalized(color);
  const pnRgb = hexToRgbNormalized(pageNumberColor);
  const wmText = text.trim();

  for (let i = 0; i < totalPages; i++) {
    const page = pages[i];
    const { width, height } = page.getSize();

    // ── Watermark ─────────────────────────────────────────────────────────────
    if (enableWatermark && wmText.length > 0) {
      const textWidth = boldFont.widthOfTextAtSize(wmText, fontSize);
      const textHeight = boldFont.heightAtSize(fontSize);
      const wmColor = rgb(wmRgb.r, wmRgb.g, wmRgb.b);

      if (position === "tile") {
        const angleRad = (rotation * Math.PI) / 180;
        const stepX = Math.max(textWidth * 1.45, 160);
        const stepY = Math.max(fontSize * 3.6, 130);
        for (let y = -height * 0.25; y < height * 1.25; y += stepY) {
          for (let x = -width * 0.25; x < width * 1.25; x += stepX) {
            page.drawText(wmText, {
              x,
              y,
              size: fontSize,
              font: boldFont,
              color: wmColor,
              opacity,
              rotate: degrees(rotation),
            });
          }
        }
        void angleRad;
      } else if (position === "diagonal" || position === "center") {
        const angleDeg = position === "diagonal" ? rotation || 45 : rotation;
        const rad = (angleDeg * Math.PI) / 180;
        // Compute centered origin accounting for text rotation
        const cx = width / 2;
        const cy = height / 2;
        const x =
          cx - (textWidth / 2) * Math.cos(rad) + (textHeight / 2) * Math.sin(rad);
        const y =
          cy - (textWidth / 2) * Math.sin(rad) - (textHeight / 2) * Math.cos(rad);

        page.drawText(wmText, {
          x,
          y,
          size: fontSize,
          font: boldFont,
          color: wmColor,
          opacity,
          rotate: degrees(angleDeg),
        });
      } else if (position === "top") {
        page.drawText(wmText, {
          x: (width - textWidth) / 2,
          y: height - fontSize - 36,
          size: fontSize,
          font: boldFont,
          color: wmColor,
          opacity,
        });
      } else {
        page.drawText(wmText, {
          x: (width - textWidth) / 2,
          y: 36,
          size: fontSize,
          font: boldFont,
          color: wmColor,
          opacity,
        });
      }
    }

    // ── Page Numbers ──────────────────────────────────────────────────────────
    if (enablePageNumbers && !(skipFirstPage && i === 0)) {
      const displayNumber = startNumber + i;
      const displayTotal = startNumber + totalPages - 1;
      const label = pageNumberFormat
        .replace("{n}", String(displayNumber))
        .replace("{total}", String(displayTotal));

      const labelWidth = regularFont.widthOfTextAtSize(label, pageNumberFontSize);
      const isTop = pageNumberPosition.startsWith("top");
      const y = isTop
        ? height - pageNumberMargin - pageNumberFontSize
        : pageNumberMargin;

      let x = (width - labelWidth) / 2;
      if (pageNumberPosition.endsWith("left")) {
        x = pageNumberMargin;
      } else if (pageNumberPosition.endsWith("right")) {
        x = width - labelWidth - pageNumberMargin;
      }

      page.drawText(label, {
        x,
        y,
        size: pageNumberFontSize,
        font: regularFont,
        color: rgb(pnRgb.r, pnRgb.g, pnRgb.b),
      });
    }

    onProgress?.({
      percent: Math.round(((i + 1) / totalPages) * 95),
      label: `Stamping page ${i + 1} of ${totalPages}…`,
    });
  }

  onProgress?.({ percent: 98, label: "Saving PDF…" });
  const saved = await pdfDoc.save({ useObjectStreams: true });
  onProgress?.({ percent: 100, label: "Complete" });
  return saved;
}

