// src/components/pdf/RemEditorialPdfDocument.tsx
// Moteur vectoriel A4 @react-pdf/renderer pour le Mode 1 (objectives_verbatim).
// Grille éditoriale suisse (Cobalt & Vermillon / Marine & Terracotta / Imprimerie Laser),
// polices locales auto-hébergées Inter + JetBrains Mono (0 dépendance CDN, Unicode complet),
// filigrane dragon centré (dawjang-mark.png ou fallback SVG vectoriel natif) et pied de page signé.

import React from "react";
import {
  Document,
  Font,
  Image,
  Page,
  Path,
  Polygon,
  StyleSheet,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";
import type {
  BeyondSlidesInsight,
  CompiledRemBlock,
  Mode1VerbatimDocument,
} from "@/lib/summaryCompilerClient";
import {
  cleanRemTitlePrefix,
  findSafeLeadColonIndex,
  type RemHighlightColor,
} from "@/lib/remEditorHelpers";
import {
  parseRichInlineSegments,
  splitInlineRecallPrompt,
} from "@/lib/summaryRichText";
import {
  PDF_EDITORIAL_PALETTES,
  type PdfEditorialPalette,
  type PdfEditorialPaletteId,
} from "@/utils/pdfEditorialPalettes";

/* ============================================================================
 * 1. ENREGISTREMENT DES POLICES VECTORIELLES AUTO-HÉBERGÉES (/fonts/*.ttf)
 * ========================================================================== */

let registeredFontBase: string | null = null;

function joinFontSrc(base: string, fileName: string): string {
  const normalized = base.replace(/[\\/]+$/, "");
  return `${normalized}/${fileName}`;
}

export function ensureEditorialPdfFonts(fontBase = "/fonts"): void {
  if (registeredFontBase === fontBase) return;
  registeredFontBase = fontBase;

  Font.register({
    family: "Inter",
    fonts: [
      { src: joinFontSrc(fontBase, "Inter-Regular.ttf"), fontWeight: 400 },
      { src: joinFontSrc(fontBase, "Inter-Medium.ttf"), fontWeight: 500 },
      { src: joinFontSrc(fontBase, "Inter-SemiBold.ttf"), fontWeight: 600 },
      { src: joinFontSrc(fontBase, "Inter-Bold.ttf"), fontWeight: 700 },
      {
        src: joinFontSrc(fontBase, "Inter-Italic.ttf"),
        fontWeight: 400,
        fontStyle: "italic",
      },
      {
        src: joinFontSrc(fontBase, "Inter-BoldItalic.ttf"),
        fontWeight: 700,
        fontStyle: "italic",
      },
    ],
  });

  Font.register({
    family: "JetBrainsMono",
    fonts: [
      { src: joinFontSrc(fontBase, "JetBrainsMono-Medium.ttf"), fontWeight: 500 },
      { src: joinFontSrc(fontBase, "JetBrainsMono-Bold.ttf"), fontWeight: 700 },
    ],
  });

  // Empêche les coupures anglophones au milieu des termes scientifiques/médicaux français
  Font.registerHyphenationCallback((word) => [word]);
}

/* ============================================================================
 * 2. MARQUE VECTORIELLE DRAGON DAWJANG (FALLBACK INFINIE RÉSOLUTION SI PAS DE PNG)
 * ========================================================================== */

const DawJangVectorMark: React.FC<{
  size: number;
  color: string;
  opacity?: number;
}> = ({ size, color, opacity = 1 }) => (
  <Svg
    width={size}
    height={size}
    viewBox="240 160 510 660"
    opacity={opacity}
  >
    <Path
      d="M 278 268 L 446 268 L 394 344 L 394 378 C 365 424, 326 438, 278 426 Z"
      fill={color}
    />
    <Path
      fillRule="evenodd"
      d="M 279 464 C 332 480, 386 456, 418 396 L 474 294 L 516 178 L 518 280 L 578 182 L 560 310 C 618 336, 666 372, 686 402 L 672 408 C 684 420, 692 430, 696 436 L 678 444 C 724 508, 728 594, 700 678 C 662 596, 616 536, 558 496 L 534 482 L 554 536 C 502 514, 448 514, 408 532 L 408 590 C 348 566, 296 520, 279 464 Z M 455 446 C 464 426, 482 408, 498 398 C 506 414, 504 432, 490 444 C 478 450, 464 450, 455 446 Z"
      fill={color}
    />
    <Path
      d="M 490 546 L 560 568 L 555 596 L 512 584 L 502 612 L 473 602 Z"
      fill={color}
    />
    <Path
      d="M 472 624 L 545 650 L 536 678 L 494 662 L 484 690 L 454 678 Z"
      fill={color}
    />
    <Path
      d="M 278 518 C 338 602, 418 676, 514 720 C 498 750, 482 774, 464 793 L 278 793 Z"
      fill={color}
    />
    <Path
      d="M 588 528 C 634 574, 672 642, 686 704 C 648 756, 580 788, 496 793 C 548 724, 582 636, 588 528 Z"
      fill={color}
    />
  </Svg>
);

/* ============================================================================
 * 3. UTILITAIRES TYPOGRAPHIQUES & PROPORTIONS DE TABLEAUX
 * ========================================================================== */

const HIGHLIGHT_PDF_BG: Record<RemHighlightColor, string> = {
  amber: "#FEF08A",
  emerald: "#BBF7D0",
  rose: "#FECDD3",
  sky: "#BAE6FD",
};

/** Normalise les flèches obliques / notations OCR et supprime les soft-hyphens invisibles */
export function sanitizePdfText(raw: string): string {
  return String(raw || "")
    .replace(/↗/g, "↑")
    .replace(/↘/g, "↓")
    .replace(/λ\+{2}/g, "↑↑")
    .replace(/\u00AD/g, "");
}

/** Micro-losange vectoriel net (niveau 1 des listes hiérarchiques — équivalent ❖) */
const DiamondBullet: React.FC<{ color: string }> = ({ color }) => (
  <Svg width={6} height={6} viewBox="0 0 8 8">
    <Polygon points="4,0.4 7.6,4 4,7.6 0.4,4" fill={color} />
  </Svg>
);

export function formatPdfSourceRefs(
  refs: number[] | undefined,
  unit: Mode1VerbatimDocument["sourceUnitLabel"]
): string {
  if (!refs || refs.length === 0) return "";
  const sorted = Array.from(new Set(refs)).sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      ranges.push(start === prev ? `${start}` : `${start}–${prev}`);
      start = sorted[i];
      prev = sorted[i];
    }
  }
  ranges.push(start === prev ? `${start}` : `${start}–${prev}`);

  const p = unit === "Page" ? "p." : unit === "Diapo" ? "d." : "§";
  return `${p} ${ranges.join(", ")}`;
}

/** Calcule des poids flex équilibrés pour éviter les colonnes trop étroites ou cassées */
export function computeColumnWeights(
  headers: string[],
  rows: string[][]
): number[] {
  return headers.map((header, colIdx) => {
    const sampleLengths = [
      String(header || "").trim().length,
      ...rows.slice(0, 10).map((r) => String(r[colIdx] || "").trim().length),
    ];
    const avg =
      sampleLengths.reduce((acc, n) => acc + n, 0) /
      Math.max(1, sampleLengths.length);
    if (avg <= 12) return 1.05;
    if (avg <= 28) return 1.65;
    if (avg <= 55) return 2.45;
    return 3.2;
  });
}

export function truncateFooterTitle(title: string, max = 58): string {
  const clean = String(title || "").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/**
 * Convertit `**gras**`, `*italique*`, `` `code` `` et `==[couleur]surligné==`
 * en spans vectoriels `@react-pdf/renderer` SANS créer de `<Text>` imbriqués inutiles
 * pour le texte brut (évite les coupures de mots caractère par caractère).
 */
function renderRichPdfSpans(
  rawText: string,
  palette: PdfEditorialPalette,
  boldLeadTerm = false
): React.ReactNode {
  const safe = sanitizePdfText(rawText);
  const segments = parseRichInlineSegments(safe);
  if (segments.length === 0) return safe;

  // Voie rapide sans wrapper <Text> parasite quand aucun style inline n'est présent
  if (segments.length === 1) {
    const only = segments[0];
    if (!only.bold && !only.italic && !only.code && !only.highlight) {
      if (!boldLeadTerm) return only.text;
      const colonIdx = findSafeLeadColonIndex(only.text);
      if (colonIdx === -1) return only.text;
      return (
        <>
          <Text style={{ fontWeight: 700, color: palette.inkStrong }}>
            {only.text.slice(0, colonIdx + 1)}
          </Text>
          {only.text.slice(colonIdx + 1)}
        </>
      );
    }
  }

  let boldDone = !boldLeadTerm;

  return segments.map((seg, idx) => {
    const hasStyling = Boolean(seg.highlight || seg.code || seg.bold || seg.italic);
    const baseStyle: Record<string, string | number> = {};
    if (seg.highlight) {
      baseStyle.backgroundColor = HIGHLIGHT_PDF_BG[seg.highlight];
      baseStyle.color = palette.inkStrong;
    }
    if (seg.code) {
      baseStyle.fontFamily = "JetBrainsMono";
      baseStyle.fontSize = 8.2;
      if (!seg.highlight) {
        baseStyle.backgroundColor = palette.tableStripeBg;
        baseStyle.color = palette.inkStrong;
      }
    } else {
      if (seg.bold) {
        baseStyle.fontWeight = 700;
        baseStyle.color = palette.inkStrong;
      }
      if (seg.italic) {
        baseStyle.fontStyle = "italic";
      }
    }

    if (!boldDone && !seg.bold && !seg.code) {
      const colonIdx = findSafeLeadColonIndex(seg.text);
      boldDone = true;
      if (colonIdx !== -1) {
        const inner = (
          <>
            <Text style={{ fontWeight: 700, color: palette.inkStrong }}>
              {seg.text.slice(0, colonIdx + 1)}
            </Text>
            {seg.text.slice(colonIdx + 1)}
          </>
        );
        return hasStyling ? (
          <Text key={idx} style={baseStyle}>
            {inner}
          </Text>
        ) : (
          <React.Fragment key={idx}>{inner}</React.Fragment>
        );
      }
    } else if (!boldDone) {
      boldDone = true;
    }

    if (!hasStyling) {
      return <React.Fragment key={idx}>{seg.text}</React.Fragment>;
    }

    return (
      <Text key={idx} style={baseStyle}>
        {seg.text}
      </Text>
    );
  });
}

/* ============================================================================
 * 4. FEUILLE DE STYLES ÉDITORIALE (GRILLE A4 SUISSE)
 * ========================================================================== */

function createStyles(p: PdfEditorialPalette) {
  return StyleSheet.create({
    page: {
      position: "relative",
      backgroundColor: p.paper,
      color: p.inkBody,
      fontFamily: "Inter",
      fontSize: 9.2,
      paddingTop: 50,
      paddingBottom: 50,
      paddingHorizontal: 42,
    },

    /* COUCHE FILIGRANE DRAGON CENTRÉE (DESSINÉE SOUS LE TEXTE SUR CHAQUE PAGE) */
    watermarkLayer: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      justifyContent: "center",
      alignItems: "center",
    },
    watermarkImage: {
      width: 255,
      height: 255,
      objectFit: "contain",
      opacity: 0.045,
    },

    /* FILET BICOLORE SUPÉRIEUR (PAGE 1 UNIQUEMENT) */
    topAccentStripe: {
      flexDirection: "row",
      height: 3.5,
      marginBottom: 14,
      borderRadius: 2,
      overflow: "hidden",
    },
    topStripePrimary: {
      flex: 3,
      backgroundColor: p.primary,
    },
    topStripeAccent: {
      flex: 1,
      backgroundColor: p.accent,
    },

    /* EN-TÊTE COURANT DISCRET (PAGES 2+ UNIQUEMENT — CONTENEUR EXTERNE SANS BORDURE) */
    runningHeaderSlot: {
      position: "absolute",
      top: 20,
      left: 42,
      right: 42,
    },
    runningHeaderInner: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingBottom: 5,
      borderBottomWidth: 0.6,
      borderBottomColor: p.borderLight,
    },
    runningHeaderLeft: {
      fontSize: 7.2,
      fontWeight: 700,
      letterSpacing: 0.8,
      textTransform: "uppercase",
      color: p.primary,
    },
    runningHeaderRight: {
      fontSize: 7.5,
      fontWeight: 500,
      color: p.inkMuted,
    },

    /* PIED DE PAGE SIGNÉ (TOUTES LES PAGES) */
    runningFooter: {
      position: "absolute",
      bottom: 20,
      left: 42,
      right: 42,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingTop: 6,
      borderTopWidth: 0.6,
      borderTopColor: p.borderLight,
    },
    footerLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
    },
    footerLogo: {
      width: 10,
      height: 10,
      objectFit: "contain",
      opacity: 0.78,
    },
    footerBrand: {
      fontSize: 7.6,
      fontWeight: 700,
      color: p.inkStrong,
    },
    footerSep: {
      fontSize: 7.6,
      color: p.borderLight,
    },
    footerCourseTitle: {
      fontSize: 7.5,
      fontWeight: 400,
      color: p.inkMuted,
    },
    footerPageNum: {
      fontFamily: "JetBrainsMono",
      fontSize: 7.4,
      fontWeight: 500,
      color: p.inkMuted,
    },

    /* MASTHEAD PAGE 1 (SOBRE, ZERO AI SLOP) */
    masthead: {
      marginBottom: 16,
      paddingBottom: 11,
      borderBottomWidth: 1,
      borderBottomColor: p.borderLight,
    },
    disciplineKicker: {
      fontSize: 8,
      fontWeight: 700,
      letterSpacing: 1.1,
      textTransform: "uppercase",
      color: p.primary,
      marginBottom: 4,
    },
    docTitle: {
      fontSize: 19,
      fontWeight: 700,
      color: p.inkStrong,
      lineHeight: 1.2,
      marginBottom: 5,
    },
    metaRow: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 6,
    },
    metaText: {
      fontSize: 8.4,
      fontWeight: 500,
      color: p.inkMuted,
    },
    metaDot: {
      width: 2.5,
      height: 2.5,
      borderRadius: 2,
      backgroundColor: p.accent,
    },

    /* SECTIONS D'OBJECTIFS (NIVEAU 1) */
    objectiveSection: {
      marginBottom: 15,
    },
    objectiveHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 10,
      paddingBottom: 5,
      marginBottom: 8,
      borderBottomWidth: 1.2,
      borderBottomColor: p.primaryBorder,
    },
    objectiveTitleGroup: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      flex: 1,
      minWidth: 0,
    },
    objectiveBadge: {
      backgroundColor: p.primary,
      color: "#FFFFFF",
      fontFamily: "JetBrainsMono",
      fontSize: 8,
      fontWeight: 700,
      paddingHorizontal: 5.5,
      paddingVertical: 2.2,
      borderRadius: 3,
      flexShrink: 0,
    },
    objectiveTitle: {
      fontSize: 11.8,
      fontWeight: 700,
      color: p.inkStrong,
      lineHeight: 1.3,
      flex: 1,
      minWidth: 0,
    },
    refTag: {
      flexShrink: 0,
      fontFamily: "JetBrainsMono",
      fontSize: 7.2,
      fontWeight: 500,
      color: p.inkMuted,
      backgroundColor: p.tableStripeBg,
      paddingHorizontal: 4.5,
      paddingVertical: 1.5,
      borderRadius: 3,
    },

    /* BLOCS REM (NIVEAU 2 — DÉCALAGE DE 6 PT + FILET VERTICAL COBALT) */
    remBlock: {
      marginLeft: 6,
      marginBottom: 9,
      paddingLeft: 9,
      borderLeftWidth: 1.5,
      borderLeftColor: p.primaryBorder,
    },
    blockHead: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "baseline",
      gap: 8,
      marginBottom: 3,
    },
    blockTitle: {
      fontSize: 9.8,
      fontWeight: 700,
      color: p.primary,
      lineHeight: 1.35,
      flex: 1,
      minWidth: 0,
    },
    blockStatement: {
      fontSize: 9.1,
      color: p.inkBody,
      lineHeight: 1.52,
      marginBottom: 4,
    },

    /* PLAN HIÉRARCHIQUE 2 NIVEAUX (❖ NIVEAU 1 -> – NIVEAU 2) & PUCES */
    outlineList: {
      marginTop: 1,
      marginBottom: 2,
    },
    outlineGroup: {
      marginBottom: 3.5,
    },
    bulletList: {
      marginTop: 1,
      marginBottom: 3,
    },
    bulletRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      marginBottom: 2.6,
      paddingLeft: 1,
    },
    diamondMarkerCol: {
      width: 12,
      paddingTop: 4,
      flexShrink: 0,
    },
    bulletMarkerCol: {
      width: 11,
      paddingTop: 5,
      flexShrink: 0,
    },
    bulletDot: {
      width: 3.4,
      height: 3.4,
      borderRadius: 2,
      backgroundColor: p.primary,
    },
    bulletTextCol: {
      flex: 1,
      minWidth: 0,
      fontSize: 8.95,
      color: p.inkBody,
      lineHeight: 1.48,
    },
    subList: {
      marginLeft: 13,
      marginTop: 1.5,
      marginBottom: 1.5,
    },
    subRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      marginBottom: 1.8,
    },
    subDashCol: {
      width: 10,
      flexShrink: 0,
    },
    subDash: {
      fontSize: 8.8,
      fontWeight: 600,
      color: p.primary,
      lineHeight: 1.44,
    },
    subTextCol: {
      flex: 1,
      minWidth: 0,
      fontSize: 8.65,
      color: p.inkBody,
      lineHeight: 1.44,
    },

    /* TABLEAUX ÉDITORIAUX */
    tableWrap: {
      marginTop: 5,
      marginBottom: 6,
      borderWidth: 0.7,
      borderColor: p.primaryBorder,
      borderRadius: 4,
      overflow: "hidden",
    },
    tableHeaderRow: {
      flexDirection: "row",
      backgroundColor: p.tableHeaderBg,
      borderBottomWidth: 0.9,
      borderBottomColor: p.primaryBorder,
    },
    tableHeaderCell: {
      paddingVertical: 5,
      paddingHorizontal: 6,
      fontSize: 8.1,
      fontWeight: 700,
      color: p.inkStrong,
      borderRightWidth: 0.5,
      borderRightColor: p.borderLight,
      minWidth: 0,
    },
    tableRow: {
      flexDirection: "row",
      borderBottomWidth: 0.5,
      borderBottomColor: p.borderLight,
    },
    tableRowStripe: {
      backgroundColor: p.tableStripeBg,
    },
    tableCell: {
      paddingVertical: 4.5,
      paddingHorizontal: 6,
      fontSize: 8.3,
      color: p.inkBody,
      lineHeight: 1.4,
      borderRightWidth: 0.5,
      borderRightColor: p.borderLight,
      minWidth: 0,
    },
    lastCol: {
      borderRightWidth: 0,
    },

    /* ENCADRÉS : RAPPEL DE CONTEXTE, PIÈGE & RÉTROCOMPATIBILITÉ RAPPEL ACTIF */
    calloutBox: {
      marginLeft: 6,
      marginTop: 4,
      marginBottom: 8,
      paddingVertical: 7,
      paddingHorizontal: 10,
      borderRadius: 4,
      borderWidth: 0.6,
      borderLeftWidth: 3,
    },
    calloutContext: {
      backgroundColor: p.primarySoftBg,
      borderColor: p.primaryBorder,
      borderLeftColor: p.primary,
    },
    calloutTrap: {
      backgroundColor: p.accentSoftBg,
      borderColor: p.accentBorder,
      borderLeftColor: p.accent,
    },
    calloutRecallLegacy: {
      backgroundColor: p.tableStripeBg,
      borderColor: p.borderLight,
      borderLeftColor: p.inkMuted,
    },
    calloutHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 8,
      marginBottom: 3,
    },
    calloutKicker: {
      fontSize: 7.4,
      fontWeight: 700,
      letterSpacing: 0.6,
      textTransform: "uppercase",
      flex: 1,
      minWidth: 0,
    },
    calloutBody: {
      fontSize: 8.8,
      color: p.inkBody,
      lineHeight: 1.48,
      marginBottom: 2,
    },
    recallQuestion: {
      fontSize: 8.9,
      fontWeight: 600,
      color: p.inkStrong,
      lineHeight: 1.45,
      marginBottom: 3,
    },
    recallAnswer: {
      fontSize: 8.7,
      color: p.inkBody,
      lineHeight: 1.45,
      paddingTop: 3,
      borderTopWidth: 0.5,
      borderTopColor: p.borderLight,
    },

    /* PARTIE II — AU-DELÀ DES DIAPOSITIVES */
    part2Divider: {
      marginTop: 14,
      marginBottom: 10,
      paddingVertical: 7,
      paddingHorizontal: 10,
      backgroundColor: p.inkStrong,
      borderRadius: 4,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    part2Title: {
      fontSize: 10.2,
      fontWeight: 700,
      color: "#FFFFFF",
      letterSpacing: 0.3,
    },
    part2Count: {
      fontFamily: "JetBrainsMono",
      fontSize: 7.6,
      fontWeight: 500,
      color: "#CBD5E1",
    },
    insightCard: {
      marginBottom: 8,
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderRadius: 4,
      borderWidth: 0.6,
      borderLeftWidth: 3,
      backgroundColor: p.paper,
    },
    insightBadge: {
      fontSize: 7.2,
      fontWeight: 700,
      letterSpacing: 0.6,
      textTransform: "uppercase",
      paddingHorizontal: 5,
      paddingVertical: 1.5,
      borderRadius: 3,
      flexShrink: 0,
    },
    insightTitle: {
      fontSize: 9.7,
      fontWeight: 700,
      color: p.inkStrong,
      marginTop: 3,
      marginBottom: 3,
      lineHeight: 1.35,
    },
    insightTakeaway: {
      marginTop: 5,
      paddingVertical: 4.5,
      paddingHorizontal: 7,
      borderRadius: 3,
      backgroundColor: p.tableStripeBg,
      fontSize: 8.6,
      color: p.inkStrong,
      lineHeight: 1.45,
    },
  });
}

function getInsightPalette(
  category: BeyondSlidesInsight["category"],
  p: PdfEditorialPalette
): { label: string; color: string; bg: string; border: string } {
  switch (category) {
    case "hidden_trap":
      return {
        label: "Piège caché",
        color: p.accent,
        bg: p.accentSoftBg,
        border: p.accentBorder,
      };
    case "missing_bridge":
      return {
        label: "Passerelle",
        color: p.secondary,
        bg: p.secondarySoftBg,
        border: p.secondaryBorder,
      };
    case "practical_reflex":
      return {
        label: "Réflexe pratique",
        color: p.reflex,
        bg: p.reflexSoftBg,
        border: p.reflexBorder,
      };
    case "implicit_mechanism":
    default:
      return {
        label: "Mécanisme implicite",
        color: p.primary,
        bg: p.primarySoftBg,
        border: p.primaryBorder,
      };
  }
}

/* ============================================================================
 * 5. COMPOSANT DOCUMENT VECTORIEL A4
 * ========================================================================== */

export interface RemEditorialPdfDocumentProps {
  doc: Mode1VerbatimDocument;
  overrideTitle?: string;
  paletteId?: PdfEditorialPaletteId;
  includePart2?: boolean;
  showWatermark?: boolean;
  logoDataUrl?: string | null;
}

export const RemEditorialPdfDocument: React.FC<
  RemEditorialPdfDocumentProps
> = ({
  doc,
  overrideTitle,
  paletteId = "cobalt_vermillion",
  includePart2 = true,
  showWatermark = true,
  logoDataUrl,
}) => {
  if (!registeredFontBase) {
    ensureEditorialPdfFonts();
  }

  const palette =
    PDF_EDITORIAL_PALETTES[paletteId] ||
    PDF_EDITORIAL_PALETTES.cobalt_vermillion;
  const styles = createStyles(palette);
  const title = sanitizePdfText((overrideTitle || doc.courseTitle).trim());
  const shortFooterTitle = truncateFooterTitle(title);
  const shortHeaderDiscipline = sanitizePdfText(
    doc.discipline.replace(/\s*\([^)]*\)\s*/g, "").trim().slice(0, 44)
  );

  const renderOutlineItems = (
    items: NonNullable<CompiledRemBlock["outlineItems"]>,
    markerColor: string
  ) => (
    <View style={styles.outlineList}>
      {items.map((item, idx) => {
        const subItems = item.subItems || [];
        return (
          <View
            key={idx}
            style={styles.outlineGroup}
            wrap={subItems.length > 4}
          >
            <View
              style={styles.bulletRow}
              wrap={false}
              minPresenceAhead={subItems.length > 4 ? 36 : undefined}
            >
              <View style={styles.diamondMarkerCol}>
                <DiamondBullet color={markerColor} />
              </View>
              <Text style={styles.bulletTextCol}>
                {item.lead ? (
                  <>
                    <Text style={{ fontWeight: 700, color: palette.inkStrong }}>
                      {renderRichPdfSpans(item.lead, palette)}
                      {item.text ? " : " : ""}
                    </Text>
                    {item.text ? renderRichPdfSpans(item.text, palette) : null}
                  </>
                ) : (
                  renderRichPdfSpans(item.text, palette, true)
                )}
              </Text>
            </View>

            {subItems.length > 0 && (
              <View style={styles.subList}>
                {subItems.map((sub, sIdx) => (
                  <View key={sIdx} style={styles.subRow} wrap={false}>
                    <View style={styles.subDashCol}>
                      <Text style={[styles.subDash, { color: markerColor }]}>
                        –
                      </Text>
                    </View>
                    <Text style={styles.subTextCol}>
                      {renderRichPdfSpans(sub, palette, true)}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );

  const isBlockKeptWhole = (block: CompiledRemBlock): boolean => {
    const { role } = block;
    if (role === "active_recall") return true;
    if (role === "context_recall" || role === "pitfall_or_exception") {
      return false;
    }
    const outlineCount = block.outlineItems?.length || 0;
    const hasTable = Boolean(
      block.table &&
        block.table.headers.length >= 2 &&
        block.table.rows.length > 0
    );
    return (
      (!hasTable &&
        outlineCount + block.children.length <= 4 &&
        block.statement.length < 280) ||
      (hasTable &&
        block.table!.rows.length <= 6 &&
        block.statement.length < 220)
    );
  };

  const renderBlock = (block: CompiledRemBlock) => {
    const cleanTitle = cleanRemTitlePrefix(block.title, block.role);
    const refStr = formatPdfSourceRefs(block.sourceRefs, doc.sourceUnitLabel);
    const outlineItems = block.outlineItems || [];
    const hasOutline = outlineItems.length > 0;

    // 1. Rappel de contexte (Mode 1 v3.1 — autorise la pagination multi-pages sur encadrés denses)
    if (block.role === "context_recall") {
      return (
        <View
          key={block.id}
          style={[styles.calloutBox, styles.calloutContext]}
        >
          <View style={styles.calloutHeader} minPresenceAhead={36}>
            <Text style={[styles.calloutKicker, { color: palette.primary }]}>
              Rappel de contexte{cleanTitle ? ` · ${sanitizePdfText(cleanTitle)}` : ""}
            </Text>
            {refStr ? <Text style={styles.refTag}>{refStr}</Text> : null}
          </View>
          {block.statement.trim() ? (
            <Text style={styles.calloutBody}>
              {renderRichPdfSpans(block.statement, palette)}
            </Text>
          ) : null}
          {hasOutline
            ? renderOutlineItems(outlineItems, palette.primary)
            : block.children.length > 0 && (
                <View style={styles.bulletList}>
                  {block.children.map((ch, idx) => (
                    <View key={idx} style={styles.bulletRow} wrap={false}>
                      <View style={styles.bulletMarkerCol}>
                        <View style={styles.bulletDot} />
                      </View>
                      <Text style={styles.bulletTextCol}>
                        {renderRichPdfSpans(ch, palette, true)}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
        </View>
      );
    }

    // 2. Point de vigilance / piège (avec ses puces/outlineItems intactes et pagination fluide si long)
    if (block.role === "pitfall_or_exception") {
      return (
        <View
          key={block.id}
          style={[styles.calloutBox, styles.calloutTrap]}
        >
          <View style={styles.calloutHeader} minPresenceAhead={36}>
            <Text style={[styles.calloutKicker, { color: palette.accent }]}>
              {sanitizePdfText(cleanTitle) || "Point de vigilance"}
            </Text>
            {refStr ? <Text style={styles.refTag}>{refStr}</Text> : null}
          </View>
          {block.statement.trim() ? (
            <Text style={styles.calloutBody}>
              {renderRichPdfSpans(block.statement, palette)}
            </Text>
          ) : null}
          {hasOutline
            ? renderOutlineItems(outlineItems, palette.accent)
            : block.children.length > 0 && (
                <View style={styles.bulletList}>
                  {block.children.map((ch, idx) => (
                    <View key={idx} style={styles.bulletRow} wrap={false}>
                      <View style={styles.bulletMarkerCol}>
                        <View
                          style={[
                            styles.bulletDot,
                            { backgroundColor: palette.accent },
                          ]}
                        />
                      </View>
                      <Text style={styles.bulletTextCol}>
                        {renderRichPdfSpans(ch, palette, true)}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
        </View>
      );
    }

    // 3. Rétrocompatibilité anciennes fiches Mode 1 contenant `active_recall`
    if (block.role === "active_recall") {
      const { question, answer } = splitInlineRecallPrompt(block.statement);
      return (
        <View
          key={block.id}
          wrap={false}
          style={[styles.calloutBox, styles.calloutRecallLegacy]}
        >
          <View style={styles.calloutHeader}>
            <Text style={[styles.calloutKicker, { color: palette.inkMuted }]}>
              Auto-vérification{cleanTitle ? ` · ${sanitizePdfText(cleanTitle)}` : ""}
            </Text>
            {refStr ? <Text style={styles.refTag}>{refStr}</Text> : null}
          </View>
          <Text style={styles.recallQuestion}>
            {renderRichPdfSpans(question, palette)}
          </Text>
          {answer ? (
            <Text style={styles.recallAnswer}>
              {renderRichPdfSpans(answer, palette)}
            </Text>
          ) : null}
        </View>
      );
    }

    // 4. Bloc Rem standard (hiérarchie 2 niveaux ❖ -> –, zéro titre/p. N orphelin, tableau proportionné)
    const hasTable = Boolean(
      block.table &&
        block.table.headers.length >= 2 &&
        block.table.rows.length > 0
    );
    const colCount = hasTable ? block.table!.headers.length : 0;
    const colWeights = hasTable
      ? computeColumnWeights(block.table!.headers, block.table!.rows)
      : [];

    const keepWholeBlockTogether = isBlockKeptWhole(block);

    return (
      <View
        key={block.id}
        style={styles.remBlock}
        wrap={!keepWholeBlockTogether}
      >
        {/* En-tête de bloc soudé à son premier contenu (zéro titre, p. N ou début de tableau orphelin) */}
        <View wrap={false} minPresenceAhead={hasTable ? 115 : 52}>
          <View style={styles.blockHead}>
            <Text style={styles.blockTitle}>
              {renderRichPdfSpans(cleanTitle, palette)}
            </Text>
            {refStr ? <Text style={styles.refTag}>{refStr}</Text> : null}
          </View>

          {block.statement.trim() ? (
            <Text style={styles.blockStatement}>
              {renderRichPdfSpans(block.statement, palette)}
            </Text>
          ) : null}
        </View>

        {hasOutline ? (
          renderOutlineItems(outlineItems, palette.primary)
        ) : block.children.length > 0 ? (
          <View style={styles.outlineList}>
            {block.children.map((ch, idx) => (
              <View key={idx} style={styles.bulletRow} wrap={false}>
                <View style={styles.diamondMarkerCol}>
                  <DiamondBullet color={palette.primary} />
                </View>
                <Text style={styles.bulletTextCol}>
                  {renderRichPdfSpans(ch, palette, true)}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {hasTable && block.table && (
          <View
            style={styles.tableWrap}
            wrap={block.table.rows.length > 6}
          >
            <View
              style={styles.tableHeaderRow}
              wrap={false}
              fixed
              minPresenceAhead={44}
            >
              {block.table.headers.map((h, hIdx) => (
                <Text
                  key={hIdx}
                  style={[
                    styles.tableHeaderCell,
                    { flex: colWeights[hIdx] ?? 1 },
                    hIdx === colCount - 1 ? styles.lastCol : {},
                  ]}
                >
                  {renderRichPdfSpans(h, palette)}
                </Text>
              ))}
            </View>
            {block.table.rows.map((row, rIdx) => {
              const paddedRow = Array.from(
                { length: colCount },
                (_, cIdx) => row[cIdx] ?? "—"
              );
              return (
                <View
                  key={rIdx}
                  wrap={false}
                  style={[
                    styles.tableRow,
                    rIdx % 2 === 1 ? styles.tableRowStripe : {},
                    rIdx === block.table!.rows.length - 1
                      ? { borderBottomWidth: 0 }
                      : {},
                  ]}
                >
                  {paddedRow.map((cell, cIdx) => (
                    <Text
                      key={cIdx}
                      style={[
                        styles.tableCell,
                        { flex: colWeights[cIdx] ?? 1 },
                        cIdx === 0
                          ? { fontWeight: 600, color: palette.inkStrong }
                          : {},
                        cIdx === colCount - 1 ? styles.lastCol : {},
                      ]}
                    >
                      {renderRichPdfSpans(cell, palette)}
                    </Text>
                  ))}
                </View>
              );
            })}
          </View>
        )}
      </View>
    );
  };

  const beyondList = includePart2 ? doc.beyondSlidesInsights || [] : [];
  const legacyNuances = doc.courseNuances || [];

  return (
    <Document
      title={title}
      author={doc.authors.join(", ") || "DawJang"}
      subject={doc.discipline}
      creator="DawJang"
    >
      <Page size="A4" style={styles.page}>
        {/* 1. COUCHE FILIGRANE DRAGON CENTRÉE SUR CHAQUE PAGE (SOUS LE TEXTE) */}
        {showWatermark ? (
          <View fixed style={styles.watermarkLayer}>
            {logoDataUrl ? (
              <Image src={logoDataUrl} style={styles.watermarkImage} />
            ) : (
              <DawJangVectorMark
                size={255}
                color={palette.inkStrong}
                opacity={0.045}
              />
            )}
          </View>
        ) : null}

        {/* 2. EN-TÊTE COURANT DISCRET (PAGES 2+ UNIQUEMENT — ZÉRO TRAIT SUR PAGE 1) */}
        <View
          fixed
          style={styles.runningHeaderSlot}
          render={({ pageNumber }) =>
            pageNumber > 1 ? (
              <View style={styles.runningHeaderInner}>
                <Text style={styles.runningHeaderLeft}>
                  {shortHeaderDiscipline}
                </Text>
                <Text style={styles.runningHeaderRight}>
                  {shortFooterTitle}
                </Text>
              </View>
            ) : null
          }
        />

        {/* 3. MASTHEAD PAGE 1 */}
        <View style={styles.topAccentStripe}>
          <View style={styles.topStripePrimary} />
          <View style={styles.topStripeAccent} />
        </View>
        <View style={styles.masthead}>
          <Text style={styles.disciplineKicker}>{doc.discipline}</Text>
          <Text style={styles.docTitle}>{title}</Text>
          <View style={styles.metaRow}>
            {doc.authors.length > 0 ? (
              <>
                <Text style={styles.metaText}>{doc.authors.join(" · ")}</Text>
                <View style={styles.metaDot} />
              </>
            ) : null}
            <Text style={styles.metaText}>
              {doc.objectives.length} objectif
              {doc.objectives.length > 1 ? "s" : ""}
            </Text>
            {beyondList.length > 0 ? (
              <>
                <View style={styles.metaDot} />
                <Text style={styles.metaText}>
                  {beyondList.length} éclairage
                  {beyondList.length > 1 ? "s" : ""} au-delà des diapos
                </Text>
              </>
            ) : null}
          </View>
        </View>

        {/* 4. PARTIE I — OBJECTIFS DU COURS (en-tête soudé au 1er bloc si compact -> 0 titre orphelin) */}
        {doc.objectives.map((obj) => {
          const objRefs = formatPdfSourceRefs(
            obj.mappedRefs,
            doc.sourceUnitLabel
          );
          const firstBlock = obj.blocks[0];
          const weldFirstBlock = Boolean(
            firstBlock && isBlockKeptWhole(firstBlock)
          );
          const headerNode = (
            <View
              style={styles.objectiveHeader}
              wrap={false}
              minPresenceAhead={weldFirstBlock ? undefined : 125}
            >
              <View style={styles.objectiveTitleGroup}>
                <Text style={styles.objectiveBadge}>
                  {String(obj.objectiveNumber).padStart(2, "0")}
                </Text>
                <Text style={styles.objectiveTitle}>
                  {renderRichPdfSpans(obj.verbatimTitle, palette)}
                </Text>
              </View>
              {objRefs ? <Text style={styles.refTag}>{objRefs}</Text> : null}
            </View>
          );

          return (
            <View key={obj.objectiveNumber} style={styles.objectiveSection}>
              {weldFirstBlock && firstBlock ? (
                <>
                  <View wrap={false}>
                    {headerNode}
                    {renderBlock(firstBlock)}
                  </View>
                  {obj.blocks.slice(1).map(renderBlock)}
                </>
              ) : (
                <>
                  {headerNode}
                  {obj.blocks.map(renderBlock)}
                </>
              )}
            </View>
          );
        })}

        {/* 5. PARTIE II — AU-DELÀ DES DIAPOSITIVES (SI ACTIVÉE) */}
        {beyondList.length > 0 && (
          <View>
            <View
              style={styles.part2Divider}
              wrap={false}
              minPresenceAhead={125}
            >
              <Text style={styles.part2Title}>
                II · Au-delà des diapositives — Ce que le cours n&apos;explicite
                pas
              </Text>
              <Text style={styles.part2Count}>
                {beyondList.length} éclairage{beyondList.length > 1 ? "s" : ""}
              </Text>
            </View>

            {beyondList.map((insight) => {
              const meta = getInsightPalette(insight.category, palette);
              const objNums = Array.isArray(insight.relatedObjectiveNumbers)
                ? insight.relatedObjectiveNumbers
                : [];
              const objLabel =
                objNums.length > 0
                  ? `Obj. ${objNums
                      .map((n) => String(n).padStart(2, "0"))
                      .join(", ")}`
                  : "";
              const refParts = [
                objLabel,
                formatPdfSourceRefs(insight.sourceRefs, doc.sourceUnitLabel),
              ]
                .filter(Boolean)
                .join(" · ");

              return (
                <View
                  key={insight.id}
                  wrap={false}
                  style={[
                    styles.insightCard,
                    {
                      borderColor: meta.border,
                      borderLeftColor: meta.color,
                    },
                  ]}
                >
                  <View style={styles.calloutHeader}>
                    <Text
                      style={[
                        styles.insightBadge,
                        { backgroundColor: meta.bg, color: meta.color },
                      ]}
                    >
                      {meta.label}
                    </Text>
                    {refParts ? (
                      <Text style={styles.refTag}>{refParts}</Text>
                    ) : null}
                  </View>
                  <Text style={styles.insightTitle}>
                    {renderRichPdfSpans(insight.title, palette)}
                  </Text>
                  <Text style={styles.calloutBody}>
                    {renderRichPdfSpans(insight.whyItMatters, palette)}
                  </Text>
                  {insight.practicalTakeaway?.trim() ? (
                    <Text style={styles.insightTakeaway}>
                      <Text style={{ fontWeight: 700, color: meta.color }}>
                        À retenir :{" "}
                      </Text>
                      {renderRichPdfSpans(insight.practicalTakeaway, palette)}
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}

        {/* 6. RÉTROCOMPATIBILITÉ ANCIENNES FICHES AVEC courseNuances */}
        {legacyNuances.length > 0 && (
          <View style={styles.objectiveSection}>
            <View
              style={styles.objectiveHeader}
              wrap={false}
              minPresenceAhead={110}
            >
              <View style={styles.objectiveTitleGroup}>
                <Text
                  style={[
                    styles.objectiveBadge,
                    { backgroundColor: palette.accent },
                  ]}
                >
                  NB
                </Text>
                <Text style={styles.objectiveTitle}>
                  Nuances &amp; exceptions du cours
                </Text>
              </View>
            </View>
            {legacyNuances.map((n, idx) => (
              <View
                key={idx}
                wrap={false}
                style={[styles.calloutBox, styles.calloutTrap]}
              >
                <View style={styles.calloutHeader}>
                  <Text
                    style={[styles.calloutKicker, { color: palette.accent }]}
                  >
                    {cleanRemTitlePrefix(n.title, "pitfall_or_exception")}
                  </Text>
                  <Text style={styles.refTag}>
                    {formatPdfSourceRefs(n.sourceRefs, doc.sourceUnitLabel)}
                  </Text>
                </View>
                <Text style={styles.calloutBody}>
                  <Text style={{ fontWeight: 700, color: palette.inkStrong }}>
                    Confusion :{" "}
                  </Text>
                  {renderRichPdfSpans(n.falseBelief, palette)}
                </Text>
                <Text style={styles.calloutBody}>
                  <Text style={{ fontWeight: 700, color: palette.inkStrong }}>
                    Fait exact :{" "}
                  </Text>
                  {renderRichPdfSpans(n.verifiedTruth, palette)}
                </Text>
              </View>
            ))}
          </View>
        )}

        {/* 7. PIED DE PAGE SIGNÉ SUR CHAQUE PAGE */}
        <View fixed style={styles.runningFooter}>
          <View style={styles.footerLeft}>
            {logoDataUrl ? (
              <Image src={logoDataUrl} style={styles.footerLogo} />
            ) : (
              <DawJangVectorMark
                size={10}
                color={palette.inkStrong}
                opacity={0.78}
              />
            )}
            <Text style={styles.footerBrand}>DawJang</Text>
            <Text style={styles.footerSep}>|</Text>
            <Text style={styles.footerCourseTitle}>{shortFooterTitle}</Text>
          </View>
          <Text
            style={styles.footerPageNum}
            render={({ pageNumber, totalPages }) =>
              `Page ${pageNumber} / ${totalPages}`
            }
          />
        </View>
      </Page>
    </Document>
  );
};

export default RemEditorialPdfDocument;
