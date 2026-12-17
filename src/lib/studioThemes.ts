// src/lib/studioThemes.ts

export type StudioThemeId =
  | "gemini"
  | "claude"
  | "vercel"
  | "linear"
  | "emerald"
  | "nordic"
  | "crimson";

export const STUDIO_THEME_STORAGE_KEY = "dawjang_studio_color_theme_v1";
export const DEFAULT_STUDIO_THEME: StudioThemeId = "gemini";

export interface StudioBannerPalette {
  isAdaptiveLight?: boolean;
  bgStopsLight: [string, string];
  bgStopsDark: [string, string];
  tileRgbLight: string;
  tileRgbDark: string;
  waveStrokesLight: [string, string, string, string];
  waveStrokesDark: [string, string, string, string];
  accentGlowLight: string;
  accentGlowDark: string;
}

export interface StudioThemeDefinition {
  id: StudioThemeId;
  name: string;
  inspiration: string;
  tagline: string;
  /** Aperçu Light : [fond page, sidebar, surface carte, accent primaire] */
  previewLight: [string, string, string, string];
  /** Aperçu Dark : [fond page, sidebar, surface carte, accent primaire] */
  previewDark: [string, string, string, string];
  /** Pastille signature du thème (visible dans le sélecteur rapide) */
  swatchHex: string;
  /** Palette harmonisée pour la banderole animée du Dashboard */
  banner: StudioBannerPalette;
}

export const STUDIO_THEMES: StudioThemeDefinition[] = [
  {
    id: "gemini",
    name: "Gemini Albâtre",
    inspiration: "Blanc · Gris perle · Noir & Saphir",
    tagline: "Clarté pure blanc, gris minéral et bleu saphir calibré.",
    previewLight: ["#FFFFFF", "#F0F4F9", "#FFFFFF", "#1A73E8"],
    previewDark: ["#131314", "#1E1F20", "#1B1C1E", "#8AB4F8"],
    swatchHex: "#1A73E8",
    banner: {
      isAdaptiveLight: true,
      bgStopsLight: ["#EEF3FB", "#E4ECF8"],
      bgStopsDark: ["#141923", "#1C2434"],
      tileRgbLight: "26, 115, 232",
      tileRgbDark: "138, 180, 248",
      waveStrokesLight: [
        "rgba(26, 115, 232, 0.22)",
        "rgba(66, 133, 244, 0.18)",
        "rgba(31, 31, 31, 0.08)",
        "rgba(11, 87, 208, 0.12)",
      ],
      waveStrokesDark: [
        "rgba(138, 180, 248, 0.24)",
        "rgba(124, 172, 248, 0.18)",
        "rgba(255, 255, 255, 0.09)",
        "rgba(168, 199, 250, 0.14)",
      ],
      accentGlowLight: "rgba(26, 115, 232, 0.10)",
      accentGlowDark: "rgba(138, 180, 248, 0.14)",
    },
  },
  {
    id: "claude",
    name: "Claude Corail",
    inspiration: "Ivoire clair · Orange corail · Charbon",
    tagline: "Papier ivoire lumineux et vrai corail-orangé éditorial.",
    previewLight: ["#FAF9F5", "#F3F1EA", "#FFFFFF", "#D96236"],
    previewDark: ["#171716", "#1F1F1D", "#222220", "#EB7A4E"],
    swatchHex: "#D96236",
    banner: {
      bgStopsLight: ["#1D1715", "#2E201A"],
      bgStopsDark: ["#1C1614", "#2B1D18"],
      tileRgbLight: "242, 185, 155",
      tileRgbDark: "242, 185, 155",
      waveStrokesLight: [
        "rgba(235, 122, 78, 0.30)",
        "rgba(246, 204, 176, 0.22)",
        "rgba(217, 98, 54, 0.24)",
        "rgba(255, 255, 255, 0.11)",
      ],
      waveStrokesDark: [
        "rgba(235, 122, 78, 0.28)",
        "rgba(246, 204, 176, 0.20)",
        "rgba(217, 98, 54, 0.22)",
        "rgba(255, 255, 255, 0.10)",
      ],
      accentGlowLight: "rgba(235, 122, 78, 0.18)",
      accentGlowDark: "rgba(235, 122, 78, 0.16)",
    },
  },
  {
    id: "vercel",
    name: "Monochrome Studio",
    inspiration: "Blanc pur · Gris zinc · Noir absolu",
    tagline: "Minimalisme architectural sans bruit, style Apple & Vercel.",
    previewLight: ["#FAFAFA", "#F4F4F5", "#FFFFFF", "#18181B"],
    previewDark: ["#09090B", "#111113", "#151518", "#FAFAFA"],
    swatchHex: "#18181B",
    banner: {
      isAdaptiveLight: true,
      bgStopsLight: ["#F1F1F3", "#E7E7EB"],
      bgStopsDark: ["#121215", "#1A1A1F"],
      tileRgbLight: "24, 24, 27",
      tileRgbDark: "228, 228, 231",
      waveStrokesLight: [
        "rgba(24, 24, 27, 0.18)",
        "rgba(82, 82, 91, 0.15)",
        "rgba(24, 24, 27, 0.09)",
        "rgba(113, 113, 122, 0.12)",
      ],
      waveStrokesDark: [
        "rgba(250, 250, 250, 0.18)",
        "rgba(161, 161, 170, 0.16)",
        "rgba(255, 255, 255, 0.08)",
        "rgba(212, 212, 216, 0.12)",
      ],
      accentGlowLight: "rgba(24, 24, 27, 0.06)",
      accentGlowDark: "rgba(255, 255, 255, 0.07)",
    },
  },
  {
    id: "linear",
    name: "Linear Ardoise",
    inspiration: "Gris glacé · Indigo précision · Nuit ardoise",
    tagline: "Contraste chirurgical inspiré des meilleurs outils pro 2026.",
    previewLight: ["#F7F8FA", "#EFF1F5", "#FFFFFF", "#4F5BD5"],
    previewDark: ["#0D1017", "#121620", "#161B26", "#7B86F2"],
    swatchHex: "#4F5BD5",
    banner: {
      bgStopsLight: ["#121626", "#1D2440"],
      bgStopsDark: ["#111524", "#1B223C"],
      tileRgbLight: "165, 176, 252",
      tileRgbDark: "165, 176, 252",
      waveStrokesLight: [
        "rgba(123, 134, 242, 0.30)",
        "rgba(165, 180, 252, 0.22)",
        "rgba(94, 106, 210, 0.24)",
        "rgba(255, 255, 255, 0.11)",
      ],
      waveStrokesDark: [
        "rgba(123, 134, 242, 0.28)",
        "rgba(165, 180, 252, 0.20)",
        "rgba(94, 106, 210, 0.22)",
        "rgba(255, 255, 255, 0.10)",
      ],
      accentGlowLight: "rgba(123, 134, 242, 0.18)",
      accentGlowDark: "rgba(123, 134, 242, 0.16)",
    },
  },
  {
    id: "emerald",
    name: "Clinique Émeraude",
    inspiration: "Porcelaine · Sauge douce · Vert hôpital",
    tagline: "Fraîcheur clinique apaisante pensée pour les longues révisions.",
    previewLight: ["#F8FAF9", "#EFF4F1", "#FFFFFF", "#0F6A4F"],
    previewDark: ["#0B1310", "#101B17", "#14221D", "#34D399"],
    swatchHex: "#0F6A4F",
    banner: {
      bgStopsLight: ["#0F221C", "#16352A"],
      bgStopsDark: ["#0D1F19", "#153227"],
      tileRgbLight: "194, 228, 211",
      tileRgbDark: "194, 228, 211",
      waveStrokesLight: [
        "rgba(194, 228, 211, 0.24)",
        "rgba(52, 211, 153, 0.22)",
        "rgba(130, 198, 168, 0.18)",
        "rgba(255, 255, 255, 0.12)",
      ],
      waveStrokesDark: [
        "rgba(194, 228, 211, 0.22)",
        "rgba(52, 211, 153, 0.20)",
        "rgba(130, 198, 168, 0.16)",
        "rgba(255, 255, 255, 0.10)",
      ],
      accentGlowLight: "rgba(52, 211, 153, 0.14)",
      accentGlowDark: "rgba(52, 211, 153, 0.12)",
    },
  },
  {
    id: "nordic",
    name: "Nordique Océan",
    inspiration: "Brume polaire · Gris froid · Bleu pétrole",
    tagline: "Sérénité scandinave en brume claire et bleu pétrole profond.",
    previewLight: ["#F6F9FB", "#ECF2F6", "#FFFFFF", "#0B6E8F"],
    previewDark: ["#0B1218", "#101A22", "#14212B", "#38BDF8"],
    swatchHex: "#0B6E8F",
    banner: {
      bgStopsLight: ["#0D222E", "#133446"],
      bgStopsDark: ["#0B1E29", "#123040"],
      tileRgbLight: "165, 220, 245",
      tileRgbDark: "165, 220, 245",
      waveStrokesLight: [
        "rgba(56, 189, 248, 0.26)",
        "rgba(186, 230, 253, 0.20)",
        "rgba(14, 165, 233, 0.20)",
        "rgba(255, 255, 255, 0.11)",
      ],
      waveStrokesDark: [
        "rgba(56, 189, 248, 0.24)",
        "rgba(186, 230, 253, 0.18)",
        "rgba(14, 165, 233, 0.18)",
        "rgba(255, 255, 255, 0.10)",
      ],
      accentGlowLight: "rgba(56, 189, 248, 0.15)",
      accentGlowDark: "rgba(56, 189, 248, 0.14)",
    },
  },
  {
    id: "crimson",
    name: "Kyoto Rubis",
    inspiration: "Blanc pur · Gris zinc · Carmin éditorial",
    tagline: "Énergie vive sur papier blanc net et carmin de presse.",
    previewLight: ["#FAFAFB", "#F2F3F5", "#FFFFFF", "#BE1E44"],
    previewDark: ["#0F0F12", "#16161B", "#1B1B21", "#FB7185"],
    swatchHex: "#BE1E44",
    banner: {
      bgStopsLight: ["#231118", "#381825"],
      bgStopsDark: ["#211017", "#341622"],
      tileRgbLight: "251, 164, 182",
      tileRgbDark: "251, 164, 182",
      waveStrokesLight: [
        "rgba(251, 113, 133, 0.28)",
        "rgba(254, 205, 211, 0.20)",
        "rgba(190, 30, 68, 0.24)",
        "rgba(255, 255, 255, 0.11)",
      ],
      waveStrokesDark: [
        "rgba(251, 113, 133, 0.25)",
        "rgba(254, 205, 211, 0.18)",
        "rgba(190, 30, 68, 0.22)",
        "rgba(255, 255, 255, 0.10)",
      ],
      accentGlowLight: "rgba(251, 113, 133, 0.16)",
      accentGlowDark: "rgba(251, 113, 133, 0.14)",
    },
  },
];

export const STUDIO_THEME_MAP: Record<StudioThemeId, StudioThemeDefinition> =
  STUDIO_THEMES.reduce((acc, item) => {
    acc[item.id] = item;
    return acc;
  }, {} as Record<StudioThemeId, StudioThemeDefinition>);

export function isStudioThemeId(value: unknown): value is StudioThemeId {
  return (
    typeof value === "string" &&
    STUDIO_THEMES.some((item) => item.id === value)
  );
}

export function getSavedStudioTheme(): StudioThemeId {
  if (typeof localStorage === "undefined") return DEFAULT_STUDIO_THEME;
  try {
    const raw = localStorage.getItem(STUDIO_THEME_STORAGE_KEY);
    if (isStudioThemeId(raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return DEFAULT_STUDIO_THEME;
}

export function saveStudioTheme(id: StudioThemeId): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(STUDIO_THEME_STORAGE_KEY, id);
  } catch {
    // ignore storage errors
  }
}

/**
 * Routes publiques (Landing & Vitrine) strictement exclues des thèmes du Studio.
 */
export function isLandingOrPublicMarketingRoute(pathname: string): boolean {
  const clean = (pathname || "/").replace(/\/+$/, "") || "/";
  return clean === "/";
}
