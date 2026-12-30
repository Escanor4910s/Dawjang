// src/utils/pdfEditorialPalettes.ts
// Palettes éditoriales suisses (NEJM × Stripe Press) & préférences PDF mémorisées pour Mode 1.

export type PdfEditorialPaletteId =
  | "cobalt_vermillion"
  | "marine_terracotta"
  | "laser_eco";

export interface PdfEditorialPalette {
  id: PdfEditorialPaletteId;
  name: string;
  subtitle: string;
  swatches: [string, string, string];
  /** Couleur principale structurelle (titres H2, puces, en-têtes tableaux) */
  primary: string;
  primarySoftBg: string;
  primaryBorder: string;
  /** Couleur d'accent vif (filet bicolore, pièges cachés, signaux forts) */
  accent: string;
  accentSoftBg: string;
  accentBorder: string;
  /** Couleur secondaire pour les passerelles / mécanismes transversaux */
  secondary: string;
  secondarySoftBg: string;
  secondaryBorder: string;
  /** Couleur tertiaire pour les réflexes pratiques */
  reflex: string;
  reflexSoftBg: string;
  reflexBorder: string;
  /** Encres de texte */
  inkStrong: string;
  inkBody: string;
  inkMuted: string;
  /** Surfaces et filets */
  paper: string;
  tableHeaderBg: string;
  tableStripeBg: string;
  borderLight: string;
}

export const PDF_EDITORIAL_PALETTES: Record<
  PdfEditorialPaletteId,
  PdfEditorialPalette
> = {
  cobalt_vermillion: {
    id: "cobalt_vermillion",
    name: "Cobalt & Vermillon",
    subtitle: "Vif, moderne et haute lisibilité",
    swatches: ["#1D4ED8", "#DC2626", "#0F172A"],
    primary: "#1D4ED8",
    primarySoftBg: "#EFF6FF",
    primaryBorder: "#BFDBFE",
    accent: "#DC2626",
    accentSoftBg: "#FEF2F2",
    accentBorder: "#FECACA",
    secondary: "#D97706",
    secondarySoftBg: "#FFFBEB",
    secondaryBorder: "#FDE68A",
    reflex: "#0369A1",
    reflexSoftBg: "#F0F9FF",
    reflexBorder: "#BAE6FD",
    inkStrong: "#0F172A",
    inkBody: "#273449",
    inkMuted: "#64748B",
    paper: "#FFFFFF",
    tableHeaderBg: "#EFF6FF",
    tableStripeBg: "#F8FAFC",
    borderLight: "#E2E8F0",
  },
  marine_terracotta: {
    id: "marine_terracotta",
    name: "Marine & Terracotta",
    subtitle: "Signature éditoriale chaleureuse",
    swatches: ["#1E3A8A", "#C84B31", "#18181B"],
    primary: "#1E3A8A",
    primarySoftBg: "#EEF2FF",
    primaryBorder: "#C7D2FE",
    accent: "#C84B31",
    accentSoftBg: "#FFF5F2",
    accentBorder: "#F8CBBF",
    secondary: "#B45309",
    secondarySoftBg: "#FFFBEB",
    secondaryBorder: "#FDE68A",
    reflex: "#1D4ED8",
    reflexSoftBg: "#EFF6FF",
    reflexBorder: "#BFDBFE",
    inkStrong: "#18181B",
    inkBody: "#333338",
    inkMuted: "#71717A",
    paper: "#FFFFFF",
    tableHeaderBg: "#F1F5F9",
    tableStripeBg: "#FAF9F7",
    borderLight: "#E4E4E7",
  },
  laser_eco: {
    id: "laser_eco",
    name: "Imprimerie Laser",
    subtitle: "Contraste net, économe en encre",
    swatches: ["#111827", "#2563EB", "#6B7280"],
    primary: "#111827",
    primarySoftBg: "#F9FAFB",
    primaryBorder: "#D1D5DB",
    accent: "#2563EB",
    accentSoftBg: "#F8FAFC",
    accentBorder: "#BFDBFE",
    secondary: "#374151",
    secondarySoftBg: "#F9FAFB",
    secondaryBorder: "#D1D5DB",
    reflex: "#1F2937",
    reflexSoftBg: "#F9FAFB",
    reflexBorder: "#D1D5DB",
    inkStrong: "#111827",
    inkBody: "#1F2937",
    inkMuted: "#6B7280",
    paper: "#FFFFFF",
    tableHeaderBg: "#F3F4F6",
    tableStripeBg: "#FAFAFA",
    borderLight: "#E5E7EB",
  },
};

export interface PdfExportPreferences {
  paletteId: PdfEditorialPaletteId;
  includePart2: boolean;
  showWatermark: boolean;
}

const PREFS_STORAGE_KEY = "dawjang_pdf_editorial_prefs_v1";

export const DEFAULT_PDF_PREFERENCES: PdfExportPreferences = {
  paletteId: "cobalt_vermillion",
  includePart2: true,
  showWatermark: true,
};

export function loadPdfExportPreferences(): PdfExportPreferences {
  try {
    if (typeof localStorage === "undefined") return DEFAULT_PDF_PREFERENCES;
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PDF_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<PdfExportPreferences>;
    const paletteId =
      parsed.paletteId && parsed.paletteId in PDF_EDITORIAL_PALETTES
        ? parsed.paletteId
        : DEFAULT_PDF_PREFERENCES.paletteId;
    return {
      paletteId,
      includePart2:
        typeof parsed.includePart2 === "boolean"
          ? parsed.includePart2
          : DEFAULT_PDF_PREFERENCES.includePart2,
      showWatermark:
        typeof parsed.showWatermark === "boolean"
          ? parsed.showWatermark
          : DEFAULT_PDF_PREFERENCES.showWatermark,
    };
  } catch {
    return DEFAULT_PDF_PREFERENCES;
  }
}

export function savePdfExportPreferences(prefs: PdfExportPreferences): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota
  }
}
