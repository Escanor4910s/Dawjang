// src/utils/remEditorialPdfExport.ts
// Téléchargement direct d'un fichier PDF vectoriel (.pdf) pour Mode 1 via `@react-pdf/renderer`.
// Zéro boîte de dialogue d'impression navigateur, zéro dépendance serveur, lazy-loadé (0 KB au démarrage).

import React from "react";
import type { Mode1VerbatimDocument } from "@/lib/summaryCompilerClient";
import {
  loadPdfExportPreferences,
  type PdfEditorialPaletteId,
} from "@/utils/pdfEditorialPalettes";

let cachedLogoDataUrl: string | null | undefined;

/**
 * Charge `/dawjang-mark.png` si l'utilisateur l'a placé dans `public/dawjang-mark.png`.
 * Vérifie strictement le Content-Type `image/*` afin d'ignorer les replis HTML SPA (200 text/html)
 * et de basculer automatiquement sur la marque vectorielle SVG native dans `RemEditorialPdfDocument`.
 */
async function loadBrandMarkDataUrl(): Promise<string | null> {
  if (cachedLogoDataUrl !== undefined) return cachedLogoDataUrl;
  try {
    const res = await fetch("/dawjang-mark.png", { cache: "force-cache" });
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (!res.ok || !contentType.startsWith("image/")) {
      cachedLogoDataUrl = null;
      return null;
    }
    const blob = await res.blob();
    const dataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    cachedLogoDataUrl = dataUrl;
    return dataUrl;
  } catch {
    cachedLogoDataUrl = null;
    return null;
  }
}

export function sanitizeEditorialPdfFilename(rawTitle: string): string {
  const base = String(rawTitle || "synthese")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80);
  return `DawJang_${base || "Synthese"}.pdf`;
}

function triggerDirectPdfDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.rel = "noopener";
  window.document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export interface DownloadRemPdfOptions {
  overrideTitle?: string;
  paletteId?: PdfEditorialPaletteId;
  includePart2?: boolean;
  showWatermark?: boolean;
}

/**
 * Génère et télécharge DIRECTEMENT un vrai fichier PDF vectoriel (.pdf).
 * N'ouvre JAMAIS la boîte de dialogue d'impression du navigateur.
 */
export async function downloadRemEditorialPdf(
  doc: Mode1VerbatimDocument,
  options?: DownloadRemPdfOptions
): Promise<{ fileName: string; sizeBytes: number }> {
  const savedPrefs = loadPdfExportPreferences();
  const paletteId = options?.paletteId ?? savedPrefs.paletteId;
  const includePart2 = options?.includePart2 ?? savedPrefs.includePart2;
  const showWatermark = options?.showWatermark ?? savedPrefs.showWatermark;

  const title = (options?.overrideTitle || doc.courseTitle).trim();
  const fileName = sanitizeEditorialPdfFilename(
    includePart2 ? title : `${title}_Objectifs`
  );

  const [{ pdf }, { RemEditorialPdfDocument }, logoDataUrl] = await Promise.all([
    import("@react-pdf/renderer"),
    import("@/components/pdf/RemEditorialPdfDocument"),
    loadBrandMarkDataUrl(),
  ]);

  const pdfElement = React.createElement(RemEditorialPdfDocument, {
    doc,
    overrideTitle: title,
    paletteId,
    includePart2,
    showWatermark,
    logoDataUrl,
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pdfBlob = await pdf(pdfElement as any).toBlob();
  triggerDirectPdfDownload(pdfBlob, fileName);

  return { fileName, sizeBytes: pdfBlob.size };
}
