// supabase/functions/_shared/pdfPageExtractor.ts
// Extraction texte page par page [PAGE 1]...[PAGE N] sans DOM ni Web Worker (Deno Edge Functions).

import { getDocumentProxy } from "npm:unpdf@0.12.1";
import {
  cleanupExtractedText,
  formatPagesWithMarkers,
  normalizeLigatures,
  reconstructPageText,
  SCANNED_CHAR_THRESHOLD,
  tryLoadIndexedCourseText,
  type RawPdfTextItem,
} from "./pdfPageTextUtils.ts";

export {
  cleanupExtractedText,
  formatPagesWithMarkers,
  normalizeLigatures,
  reconstructPageText,
  SCANNED_CHAR_THRESHOLD,
  tryLoadIndexedCourseText,
  type RawPdfTextItem,
};

export interface ExtractedPdfPage {
  pageNumber: number;
  rawText: string;
  charCount: number;
  isScanned: boolean;
}

export interface PdfExtractionResult {
  pageCount: number;
  scannedPageCount: number;
  pages: ExtractedPdfPage[];
}

export async function extractPdfPages(pdfBytes: Uint8Array): Promise<PdfExtractionResult> {
  const pdf = await getDocumentProxy(new Uint8Array(pdfBytes));
  const pages: ExtractedPdfPage[] = [];
  let scannedPageCount = 0;

  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      try {
        const textContent = await page.getTextContent();
        const items = (textContent.items as unknown[]).filter(
          (it): it is RawPdfTextItem =>
            typeof it === "object" && it !== null && "str" in it && "transform" in it,
        );

        const rawText = reconstructPageText(items);
        const charCount = rawText.replace(/\s+/g, "").length;
        const isScanned = charCount < SCANNED_CHAR_THRESHOLD;

        if (isScanned) scannedPageCount++;

        pages.push({
          pageNumber,
          rawText,
          charCount,
          isScanned,
        });
      } finally {
        page.cleanup();
      }
    }

    return {
      pageCount: pdf.numPages,
      scannedPageCount,
      pages,
    };
  } finally {
    await pdf.destroy();
  }
}
