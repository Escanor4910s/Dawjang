import jsPDF from "jspdf";
import { normalizeMarkdownTables } from "@/lib/coPilotSummaryEngine";
import { getSavedStudentProfile } from "@/lib/studentProfile";
import { detectSubjectFromCourse } from "@/lib/disciplineProfileEngine";
import type {
  CompiledRemBlock,
  CompiledSummaryDocument,
  Mode2RemBlock,
  Mode2StrategyDocument,
  TrapItem,
} from "@/lib/summaryCompilerClient";
import {
  enhanceLeadTermMarkdown,
  extractCausalChain,
  parseRichInlineSegments,
  splitInlineRecallPrompt,
} from "@/lib/summaryRichText";
import type { HighlightSwatchColor } from "@/components/synthesis/ObjectivesRenderer";

// ============================================================================
// PALETTE ÉDITORIALE MAGISTRALE (4 NIVEAUX HIÉRARCHIQUES + 4 SURLIGNAGES)
// ============================================================================
type RGB = [number, number, number];

const INK_DARK: RGB = [15, 23, 42]; // #0F172A — Titres de chapitre & gras
const INK_BODY: RGB = [30, 41, 59]; // #1E293B — Corps de texte
const INK_MUTED: RGB = [100, 116, 139]; // #64748B — Métadonnées & références
const NAVY_H2: RGB = [27, 54, 93]; // #1B365D — Niveau 2 : Objectifs (Deep Oxford Navy)
const TEAL_H3: RGB = [15, 98, 89]; // #0F6259 — Niveau 3 : Sous-sections 1.1 / 1.2
const TERRACOTTA: RGB = [184, 83, 50]; // #B85332 — Accent éditorial focal
const CRIMSON_TRAP: RGB = [153, 27, 27]; // #991B1B — Libellé « Piège à écarter »
const AMBER_EXAM: RGB = [146, 64, 14]; // #92400E — Provenance annales

const BORDER_SOFT: RGB = [214, 219, 226]; // #D6DBE2
const BORDER_WARM: RGB = [221, 214, 200]; // #DDD6C8
const BG_PARCHMENT: RGB = [248, 246, 241]; // #F8F6F1 — Auto-vérification (zéro vert AI-slop)
const BG_SUBTLE: RGB = [248, 250, 252]; // #F8FAFC — Rangées alternées & boîtes schéma
const BG_FOCAL_SOFT: RGB = [253, 244, 240]; // #FDF4F0 — Nœud final schéma / badge terracotta
const BG_AMBER_SOFT: RGB = [255, 251, 235]; // #FFFBEB — Bandeau provenance annales
const BORDER_AMBER: RGB = [253, 230, 138]; // #FDE68A
const BG_ROSE_SOFT: RGB = [255, 245, 245]; // #FFF5F5 — Colonne Piège
const BG_TEAL_SOFT: RGB = [240, 253, 250]; // #F0FDFA — Colonne Vérité du cours

const HIGHLIGHT_STYLES: Record<HighlightSwatchColor, { fill: RGB; ink: RGB }> = {
  amber: { fill: [254, 240, 138], ink: [120, 53, 15] },
  emerald: { fill: [209, 250, 229], ink: [6, 78, 59] },
  rose: { fill: [255, 228, 230], ink: [136, 19, 55] },
  sky: { fill: [224, 242, 254], ink: [12, 74, 110] },
};

const ROMAN_NUMERALS = ["I", "II", "III", "IV", "V", "VI"];

/**
 * Nettoie les symboles non supportés par la police ISO-Latin de jsPDF
 * tout en préservant optionnellement **gras**, *italique*, `code` et ==[couleur]surligné==.
 */
const normalizeSymbolsAndEncoding = (
  raw: string,
  preserveRichMarkers: boolean
): string => {
  if (!raw) return "";
  let text = raw
    .replace(/\[SUB\]\s*/gi, "")
    .replace(/<br\s*\/?>/gi, " / ")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/«\s*/g, '"')
    .replace(/\s*»/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/[✓✔]/g, "-> ")
    .replace(/[→➔]/g, " -> ")
    .replace(/≤/g, "<=")
    .replace(/≥/g, ">=")
    .replace(/≠/g, "!=")
    .replace(/±/g, "+/-")
    .replace(/×/g, "x")
    .replace(/÷/g, "/")
    .replace(/↑/g, "(hausse)")
    .replace(/↓/g, "(baisse)")
    .replace(/α/g, "alpha")
    .replace(/β/g, "beta")
    .replace(/γ/g, "gamma")
    .replace(/δ/g, "delta")
    .replace(/μ/g, "u")
    .replace(/•/g, " - ")
    .replace(/·/g, " - ")
    .replace(/★/g, "")
    .replace(/◦/g, "")
    .replace(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g, "")
    .replace(
      /[\u{1F300}-\u{1FAD6}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu,
      ""
    )
    .replace(/[\u{FE00}-\u{FEFF}]/gu, "")
    .replace(/[\u{1F000}-\u{1FFFF}]/gu, "");

  if (!preserveRichMarkers) {
    text = text
      .replace(/==(?:\[(?:amber|emerald|rose|sky)\])?([\s\S]+?)==/gi, "$1")
      .replace(/\*\*\*([^*]+)\*\*\*/g, "$1")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/\*([^*]+)\*/g, "$1")
      .replace(/__([^_]+)__/g, "$1")
      .replace(/_([^_]+)_/g, "$1")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/`/g, "")
      .replace(/\*+/g, "");
  } else {
    text = text.replace(/__([^_]+)__/g, "**$1**");
  }

  return (
    text
      // eslint-disable-next-line no-control-regex
      .replace(/[^\x00-\x7F\xC0-\xFF\u0100-\u017F\s]/g, "")
      .replace(/[ \t]+/g, " ")
      .trim()
  );
};

export const cleanTextForArgonPDF = (raw: string): string =>
  normalizeSymbolsAndEncoding(raw, false);

interface RichToken {
  text: string;
  bold: boolean;
  italic: boolean;
  code: boolean;
  highlight: HighlightSwatchColor | null;
}

/**
 * Découpe une chaîne contenant **gras**, *italique*, `code` et ==[couleur]surligné==
 * en tokens typographiques propres, sans jamais laisser de marqueurs Markdown visibles.
 */
function tokenizeRichText(raw: string): RichToken[] {
  const normalized = normalizeSymbolsAndEncoding(raw, true);
  if (!normalized) return [];

  const segments = parseRichInlineSegments(normalized);
  const tokens: RichToken[] = segments
    .map((seg) => ({
      text: seg.text.replace(/\*+/g, "").replace(/==/g, ""),
      bold: seg.bold,
      italic: seg.italic,
      code: seg.code,
      highlight: seg.highlight,
    }))
    .filter((t) => t.text.length > 0);

  return tokens.length > 0
    ? tokens
    : [
        {
          text: cleanTextForArgonPDF(raw),
          bold: false,
          italic: false,
          code: false,
          highlight: null,
        },
      ];
}

function wrapRichTokens(
  pdf: jsPDF,
  tokens: RichToken[],
  maxWidth: number,
  fontSize: number
): RichToken[][] {
  pdf.setFontSize(fontSize);
  const wordsWithStyle: RichToken[] = [];

  tokens.forEach((tok) => {
    const parts = tok.text.split(/(\s+)/);
    parts.forEach((p) => {
      if (p.length > 0) {
        wordsWithStyle.push({
          text: p,
          bold: tok.bold,
          italic: tok.italic,
          code: tok.code,
          highlight: tok.highlight,
        });
      }
    });
  });

  const lines: RichToken[][] = [];
  let currentLine: RichToken[] = [];
  let currentWidth = 0;

  for (const item of wordsWithStyle) {
    if (currentLine.length === 0 && /^\s+$/.test(item.text)) {
      continue;
    }
    const isSpaceOnly = /^\s+$/.test(item.text);
    const fontFamily = item.code ? "courier" : "helvetica";
    const fontStyle =
      item.bold && item.italic
        ? "bolditalic"
        : item.bold
        ? "bold"
        : item.italic
        ? "italic"
        : "normal";
    pdf.setFont(fontFamily, fontStyle);
    const rawW = pdf.getTextWidth(item.text);
    const w = isSpaceOnly
      ? Math.max(rawW + 0.22, fontSize * 0.13)
      : rawW + (item.bold ? 0.12 : 0);

    if (currentWidth + w > maxWidth && currentLine.length > 0) {
      lines.push(currentLine);
      currentLine = isSpaceOnly ? [] : [item];
      currentWidth = isSpaceOnly ? 0 : w;
    } else {
      currentLine.push(item);
      currentWidth += w;
    }
  }

  if (currentLine.length > 0) {
    lines.push(currentLine);
  }

  return lines.length > 0
    ? lines
    : [
        [
          {
            text: "",
            bold: false,
            italic: false,
            code: false,
            highlight: null,
          },
        ],
      ];
}

function drawRichLine(
  pdf: jsPDF,
  lineTokens: RichToken[],
  startX: number,
  y: number,
  fontSize: number,
  baseColor: RGB = INK_BODY,
  boldColor: RGB = INK_DARK
) {
  pdf.setFontSize(fontSize);
  let cursorX = startX;
  let prevWasBold = false;

  for (const tok of lineTokens) {
    if (!tok.text) continue;
    const isSpaceOnly = /^\s+$/.test(tok.text);
    const fontFamily = tok.code ? "courier" : "helvetica";
    const fontStyle =
      tok.bold && tok.italic
        ? "bolditalic"
        : tok.bold
        ? "bold"
        : tok.italic
        ? "italic"
        : "normal";
    pdf.setFont(fontFamily, fontStyle);
    const segW = pdf.getTextWidth(tok.text);

    if (isSpaceOnly) {
      const minSpaceW = prevWasBold
        ? Math.max(segW + 0.3, fontSize * 0.135)
        : Math.max(segW, fontSize * 0.115);
      // Continuité visuelle du surlignage sur l'espace interne d'une même plage surlignée
      if (tok.highlight) {
        const hl = HIGHLIGHT_STYLES[tok.highlight];
        pdf.setFillColor(hl.fill[0], hl.fill[1], hl.fill[2]);
        pdf.rect(cursorX - 0.1, y - fontSize * 0.32, minSpaceW + 0.2, fontSize * 0.43, "F");
      }
      cursorX += minSpaceW;
      prevWasBold = false;
      continue;
    }

    if (tok.highlight && tok.text.trim().length > 0) {
      const hl = HIGHLIGHT_STYLES[tok.highlight];
      pdf.setFillColor(hl.fill[0], hl.fill[1], hl.fill[2]);
      pdf.roundedRect(
        cursorX - 0.35,
        y - fontSize * 0.32,
        segW + 0.7,
        fontSize * 0.43,
        0.55,
        0.55,
        "F"
      );
      pdf.setTextColor(hl.ink[0], hl.ink[1], hl.ink[2]);
    } else if (tok.code) {
      pdf.setFillColor(241, 245, 249);
      pdf.roundedRect(
        cursorX - 0.35,
        y - fontSize * 0.31,
        segW + 0.7,
        fontSize * 0.42,
        0.5,
        0.5,
        "F"
      );
      pdf.setTextColor(INK_DARK[0], INK_DARK[1], INK_DARK[2]);
    } else if (tok.bold) {
      pdf.setTextColor(boldColor[0], boldColor[1], boldColor[2]);
    } else {
      pdf.setTextColor(baseColor[0], baseColor[1], baseColor[2]);
    }

    pdf.text(tok.text, cursorX, y);
    cursorX += segW + (tok.bold ? 0.12 : 0);
    prevWasBold = tok.bold;
  }
}

function computeSmartColumnWidths(
  rows: string[][],
  colCount: number,
  totalWidth: number
): number[] {
  if (colCount <= 1) return [totalWidth];
  const weights = new Array(colCount).fill(10);

  rows.forEach((row, rIdx) => {
    for (let c = 0; c < colCount; c++) {
      const len = (row[c] || "").length;
      const factor = rIdx === 0 ? 1.25 : 1;
      weights[c] = Math.max(weights[c], Math.min(len * factor, 105));
    }
  });

  const dampened = weights.map((w) => Math.pow(w, 0.56));
  const sum = dampened.reduce((acc, v) => acc + v, 0) || 1;
  const minColW = Math.min(24, totalWidth / colCount);

  const rawWidths = dampened.map((d) => (d / sum) * totalWidth);
  const adjusted = rawWidths.map((w) => Math.max(minColW, w));
  const adjSum = adjusted.reduce((a, b) => a + b, 0) || 1;

  return adjusted.map((w) => (w / adjSum) * totalWidth);
}

/**
 * Découpe un long bloc compact en paragraphes respirants aux frontières de phrases.
 */
function splitLongParagraphsForPdf(raw: string): string[] {
  const cleaned = raw.trim();
  if (!cleaned) return [];
  if (cleaned.includes("\n")) {
    return cleaned
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);
  }
  if (cleaned.length <= 290) return [cleaned];

  const sentences = cleaned.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g);
  if (!sentences || sentences.length < 3) return [cleaned];

  const paragraphs: string[] = [];
  let current = "";
  for (const rawSentence of sentences) {
    const s = rawSentence.trim();
    if (!s) continue;
    if (current && current.length + s.length > 250) {
      paragraphs.push(current);
      current = s;
    } else {
      current = current ? `${current} ${s}` : s;
    }
  }
  if (current) paragraphs.push(current);
  return paragraphs.length > 0 ? paragraphs : [cleaned];
}

function formatSourceRefsPdf(
  refs: number[] | undefined,
  unitLabel: "Page" | "Diapo" | "Section"
): string {
  if (!refs || refs.length === 0) return "";
  const sorted = [...new Set(refs)].sort((a, b) => a - b);
  if (sorted.length === 1) return `${unitLabel} ${sorted[0]}`;
  const isContiguous = sorted.every(
    (v, idx) => idx === 0 || v === sorted[idx - 1] + 1
  );
  if (isContiguous) {
    return `${unitLabel}s ${sorted[0]}-${sorted[sorted.length - 1]}`;
  }
  return `${unitLabel}s ${sorted.join(", ")}`;
}

export interface ExportArgonSummaryOptions {
  title: string;
  content: string;
  remDocument?: CompiledSummaryDocument;
  summaryType?: string;
  subject?: string;
  createdAt?: string;
  facultyName?: string;
  authorName?: string;
}

/**
 * Moteur PDF Vectoriel Magistral DawJang :
 * - Lorsqu'un `remDocument` (`rem-v3-dual`) est présent : rendu natif structuré
 *   avec hiérarchie chromatique 4 niveaux + décalages progressifs (+5mm / +9.5mm / +14mm),
 *   diagrammes vectoriels (incidence annales, chaînes causales à flèches pleines, démarche Jour J
 *   à médaillons reliés par flèches verticales), encadrés de confrontation 2 colonnes,
 *   auto-vérification parchemin (zéro boîte verte) et surlignages 4 couleurs.
 * - En repli Markdown (fiches historiques) : même grammaire éditoriale aérée.
 */
export const exportArgonSummaryToPDF = ({
  title,
  content,
  remDocument,
  summaryType,
  subject,
  facultyName,
  authorName,
}: ExportArgonSummaryOptions) => {
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 16;
  const topStart = 18;
  const bottomLimit = pageHeight - 17;
  const contentWidth = pageWidth - 2 * margin;
  let yPos = topStart;

  const checkPageBreak = (neededHeight: number) => {
    if (yPos + neededHeight > bottomLimit) {
      pdf.addPage();
      yPos = 20;
    }
  };

  // Extraction métadonnées profil & discipline
  const profile = getSavedStudentProfile();
  const detectedDiscipline =
    remDocument?.discipline?.trim() ||
    (subject || "").trim() ||
    detectSubjectFromCourse(title, (content || "").slice(0, 6000));
  const resolvedDiscipline = cleanTextForArgonPDF(
    detectedDiscipline || "Médecine Clinique"
  );
  const resolvedFaculty = cleanTextForArgonPDF(
    facultyName?.trim() ||
      profile.university?.split("—")[0]?.trim() ||
      profile.faculty?.trim() ||
      "Faculté de Médecine"
  );
  const resolvedAuthor = cleanTextForArgonPDF(
    authorName?.trim() ||
      profile.fullName?.trim() ||
      [profile.studyLevel, resolvedDiscipline].filter(Boolean).join(" - ") ||
      "Étudiant en Médecine"
  );

  const isAuditMode =
    remDocument?.mode === "drive_objective_strategy" ||
    summaryType === "objectives_audit" ||
    /VOLET\s*2|PROTOCOLE\s*ARGON|INCIDENCE\s*PAR\s*OBJECTIF|AUDIT\s+R[ÉE]EL\s+DES\s+ANNALES/i.test(
      content || ""
    );

  const cleanedBaseTitle = cleanTextForArgonPDF(
    remDocument?.courseTitle || title
  )
    .replace(/^\d+\s*[-_.)\s]+\s*/, "")
    .trim();

  // ============================================================================
  // PRIMITIVES DE RENDU PARTAGÉES (TABLEAUX, EN-TÊTE, PIEDS DE PAGE, SCHÉMAS)
  // ============================================================================

  const drawMasthead = (
    kickerText: string,
    mainTitleText: string,
    subtitleText: string,
    badgeLine?: string
  ) => {
    // Double filet supérieur magistral : Deep Oxford Navy + Terracotta
    pdf.setFillColor(NAVY_H2[0], NAVY_H2[1], NAVY_H2[2]);
    pdf.rect(margin, yPos - 4, contentWidth, 1.3, "F");
    pdf.setFillColor(TERRACOTTA[0], TERRACOTTA[1], TERRACOTTA[2]);
    pdf.rect(margin, yPos - 2.3, contentWidth * 0.36, 0.55, "F");
    yPos += 2.6;

    // Kicker éditorial
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7.6);
    pdf.setTextColor(TERRACOTTA[0], TERRACOTTA[1], TERRACOTTA[2]);
    const wrappedKicker = pdf.splitTextToSize(
      cleanTextForArgonPDF(kickerText).toUpperCase(),
      contentWidth
    );
    wrappedKicker.slice(0, 2).forEach((kLine: string) => {
      pdf.text(kLine, margin, yPos);
      yPos += 3.6;
    });
    yPos += 1.4;

    // Titre principal autoritaire
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(17.2);
    pdf.setTextColor(INK_DARK[0], INK_DARK[1], INK_DARK[2]);
    const wrappedTitle = pdf.splitTextToSize(
      cleanTextForArgonPDF(mainTitleText),
      contentWidth
    );
    wrappedTitle.slice(0, 3).forEach((tLine: string) => {
      pdf.text(tLine, margin, yPos);
      yPos += 6.9;
    });
    yPos += 0.6;

    // Sous-titre & métadonnées
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.6);
    pdf.setTextColor(INK_MUTED[0], INK_MUTED[1], INK_MUTED[2]);
    const wrappedSub = pdf.splitTextToSize(
      cleanTextForArgonPDF(subtitleText),
      contentWidth
    );
    wrappedSub.slice(0, 2).forEach((sLine: string) => {
      pdf.text(sLine, margin, yPos);
      yPos += 4;
    });

    if (badgeLine) {
      yPos += 0.6;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7.7);
      pdf.setTextColor(NAVY_H2[0], NAVY_H2[1], NAVY_H2[2]);
      pdf.text(cleanTextForArgonPDF(badgeLine), margin, yPos);
      yPos += 3.6;
    }

    yPos += 1.2;
    pdf.setDrawColor(BORDER_SOFT[0], BORDER_SOFT[1], BORDER_SOFT[2]);
    pdf.setLineWidth(0.35);
    pdf.line(margin, yPos, pageWidth - margin, yPos);
    yPos += 6.5;
  };

  /** Niveau 1 — Rupture de chapitre : Pastille romaine Terracotta + Titre Encre + Filet fin */
  const drawPartHeader = (romanIndex: string, partTitle: string) => {
    checkPageBreak(18);
    yPos += 3.5;

    const cleanTitle = cleanTextForArgonPDF(partTitle);
    const chipW = 8.4;
    const chipH = 5.6;

    pdf.setFillColor(TERRACOTTA[0], TERRACOTTA[1], TERRACOTTA[2]);
    pdf.roundedRect(margin, yPos - 4.1, chipW, chipH, 1.1, 1.1, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.2);
    pdf.setTextColor(255, 255, 255);
    pdf.text(romanIndex, margin + chipW / 2, yPos - 0.3, { align: "center" });

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11.6);
    pdf.setTextColor(INK_DARK[0], INK_DARK[1], INK_DARK[2]);
    const wrapped = pdf.splitTextToSize(cleanTitle, contentWidth - chipW - 3.5);
    wrapped.forEach((line: string, idx: number) => {
      pdf.text(line, margin + chipW + 3.2, yPos - 0.1 + idx * 4.9);
    });
    const textH = wrapped.length * 4.9;

    pdf.setDrawColor(NAVY_H2[0], NAVY_H2[1], NAVY_H2[2]);
    pdf.setLineWidth(0.35);
    pdf.line(margin, yPos + textH - 2.3, pageWidth - margin, yPos + textH - 2.3);
    yPos += textH + 3.4;
  };

  /** Niveau 2 — Objectif (Couleur 1 : Deep Oxford Navy #1B365D, aligné à gauche) */
  const drawObjectiveHeader = (
    indexLabel: string,
    verbatimTitle: string,
    sourceRefLabel?: string,
    examHitsCount?: number
  ) => {
    checkPageBreak(18);
    yPos += 3.2;

    const cleanTitle = cleanTextForArgonPDF(verbatimTitle);
    const rightReserve = sourceRefLabel ? 28 : 0;
    const availW = contentWidth - rightReserve;

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10.8);
    pdf.setTextColor(NAVY_H2[0], NAVY_H2[1], NAVY_H2[2]);
    const fullHeader = indexLabel ? `${indexLabel}  ${cleanTitle}` : cleanTitle;
    const wrapped = pdf.splitTextToSize(fullHeader, availW);

    wrapped.forEach((line: string, idx: number) => {
      pdf.text(line, margin, yPos + idx * 4.7);
    });

    if (sourceRefLabel) {
      pdf.setFont("courier", "bold");
      pdf.setFontSize(7.4);
      pdf.setTextColor(INK_MUTED[0], INK_MUTED[1], INK_MUTED[2]);
      pdf.text(cleanTextForArgonPDF(sourceRefLabel), pageWidth - margin, yPos, {
        align: "right",
      });
    }

    const blockH = wrapped.length * 4.7;
    yPos += blockH - 0.8;

    if (typeof examHitsCount === "number" && examHitsCount > 0) {
      const pillText = `TOMBE ${examHitsCount}x AUX ANNALES`;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(6.8);
      const pillW = pdf.getTextWidth(pillText) + 4.4;
      pdf.setFillColor(BG_AMBER_SOFT[0], BG_AMBER_SOFT[1], BG_AMBER_SOFT[2]);
      pdf.setDrawColor(BORDER_AMBER[0], BORDER_AMBER[1], BORDER_AMBER[2]);
      pdf.setLineWidth(0.22);
      pdf.roundedRect(margin, yPos + 0.5, pillW, 4.4, 1, 1, "FD");
      pdf.setTextColor(AMBER_EXAM[0], AMBER_EXAM[1], AMBER_EXAM[2]);
      pdf.text(pillText, margin + 2.2, yPos + 3.5);
      yPos += 6;
    }

    pdf.setDrawColor(226, 232, 240);
    pdf.setLineWidth(0.25);
    pdf.line(margin, yPos + 0.4, pageWidth - margin, yPos + 0.4);
    yPos += 4.4;
  };

  /** Niveau 3 — Sous-section (Couleur 2 : Deep Academic Teal #0F6259, décalé +5mm) */
  const drawSubSectionHeader = (
    subIndex: string,
    subTitle: string,
    sourceRefLabel?: string
  ) => {
    checkPageBreak(13);
    yPos += 2;

    const indentX = margin + 5;
    const rightReserve = sourceRefLabel ? 24 : 0;
    const availW = contentWidth - 5 - rightReserve;
    const cleanTitle = cleanTextForArgonPDF(subTitle);

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9.5);
    pdf.setTextColor(TEAL_H3[0], TEAL_H3[1], TEAL_H3[2]);

    const labelPrefix = subIndex ? `${subIndex}  ` : "";
    const wrapped = pdf.splitTextToSize(`${labelPrefix}${cleanTitle}`, availW);
    wrapped.forEach((line: string, idx: number) => {
      pdf.text(line, indentX, yPos + idx * 4.2);
    });

    if (sourceRefLabel) {
      pdf.setFont("courier", "normal");
      pdf.setFontSize(7.1);
      pdf.setTextColor(INK_MUTED[0], INK_MUTED[1], INK_MUTED[2]);
      pdf.text(cleanTextForArgonPDF(sourceRefLabel), pageWidth - margin, yPos, {
        align: "right",
      });
    }

    yPos += wrapped.length * 4.2 + 1.4;
  };

  /** Niveau 4 — Paragraphes riches (décalés sous le Niveau 3) */
  const drawRichParagraph = (
    rawText: string,
    indentOffsetMm = 5,
    fontSize = 8.9
  ) => {
    const paragraphs = splitLongParagraphsForPdf(rawText);
    const maxW = contentWidth - indentOffsetMm;
    const leading = fontSize * 0.51;

    for (const para of paragraphs) {
      const tokens = tokenizeRichText(para);
      const wrapped = wrapRichTokens(pdf, tokens, maxW, fontSize);
      wrapped.forEach((tokenLine) => {
        checkPageBreak(leading + 1);
        drawRichLine(
          pdf,
          tokenLine,
          margin + indentOffsetMm,
          yPos,
          fontSize,
          INK_BODY,
          INK_DARK
        );
        yPos += leading;
      });
      yPos += 1.6;
    }
  };

  /** Niveau 4 — Puces hiérarchiques indentées (+9.5mm niveau 1, +14mm niveau 2) */
  const drawRichBullet = (
    rawText: string,
    level: 1 | 2 = 1,
    baseIndentMm = 5
  ) => {
    const enhanced = enhanceLeadTermMarkdown(rawText);
    const tokens = tokenizeRichText(enhanced);
    const bulletIndent = baseIndentMm + (level === 1 ? 4.5 : 9);
    const dotX = margin + baseIndentMm + (level === 1 ? 1.8 : 6.3);
    const fontSize = level === 1 ? 8.7 : 8.4;
    const leading = fontSize * 0.505;
    const wrapped = wrapRichTokens(
      pdf,
      tokens,
      contentWidth - bulletIndent,
      fontSize
    );

    wrapped.forEach((tokenLine, idx) => {
      checkPageBreak(leading + 1);
      if (idx === 0) {
        if (level === 1) {
          pdf.setFillColor(TEAL_H3[0], TEAL_H3[1], TEAL_H3[2]);
          pdf.circle(dotX, yPos - 1.05, 0.65, "F");
        } else {
          pdf.setDrawColor(INK_MUTED[0], INK_MUTED[1], INK_MUTED[2]);
          pdf.setLineWidth(0.24);
          pdf.circle(dotX, yPos - 1.05, 0.58, "S");
        }
      }
      drawRichLine(
        pdf,
        tokenLine,
        margin + bulletIndent,
        yPos,
        fontSize,
        INK_BODY,
        INK_DARK
      );
      yPos += leading;
    });
    yPos += 1.25;
  };

  /** Tableau structuré à en-tête Deep Oxford Navy & colonnes proportionnelles */
  const renderStructuredTable = (
    headers: string[],
    rows: string[][],
    indentOffsetMm = 0
  ) => {
    const colCount = Math.max(
      headers.length,
      ...rows.map((r) => r.length),
      0
    );
    if (colCount < 2 || rows.length === 0) return;

    const tableX = margin + indentOffsetMm;
    const tableW = contentWidth - indentOffsetMm;
    const allRows = [headers, ...rows];
    const cleanedForWidths = allRows.map((r) =>
      Array.from({ length: colCount }, (_, c) => cleanTextForArgonPDF(r[c] || ""))
    );
    const colWidths = computeSmartColumnWidths(
      cleanedForWidths,
      colCount,
      tableW
    );

    allRows.forEach((row, rowIndex) => {
      const isHeader = rowIndex === 0;
      const cellFontSize = isHeader ? 7.8 : 7.9;
      const lineLeading = 3.7;

      const wrappedCells = Array.from({ length: colCount }, (_, colIdx) => {
        const cellRaw = row[colIdx] || "";
        const tokens = tokenizeRichText(cellRaw);
        return wrapRichTokens(pdf, tokens, colWidths[colIdx] - 3.6, cellFontSize);
      });

      const maxLines = Math.max(...wrappedCells.map((l) => l.length), 1);
      const rowHeight = maxLines * lineLeading + 3.4;

      checkPageBreak(rowHeight + 2);

      if (isHeader) {
        pdf.setFillColor(NAVY_H2[0], NAVY_H2[1], NAVY_H2[2]);
        pdf.rect(tableX, yPos, tableW, rowHeight, "F");
      } else {
        const fill = rowIndex % 2 === 1 ? BG_SUBTLE : ([255, 255, 255] as RGB);
        pdf.setFillColor(fill[0], fill[1], fill[2]);
        pdf.rect(tableX, yPos, tableW, rowHeight, "F");
      }

      pdf.setDrawColor(BORDER_SOFT[0], BORDER_SOFT[1], BORDER_SOFT[2]);
      pdf.setLineWidth(0.2);

      let cellX = tableX;
      for (let c = 0; c < colCount; c++) {
        const colW = colWidths[c];
        pdf.rect(cellX, yPos, colW, rowHeight, "S");
        const linesInCell = wrappedCells[c];
        linesInCell.forEach((tokenLine, lIdx) => {
          const lineY = yPos + 3.9 + lIdx * lineLeading;
          if (isHeader) {
            const forcedBold = tokenLine.map((t) => ({
              ...t,
              bold: true,
              italic: false,
              highlight: null,
            }));
            drawRichLine(
              pdf,
              forcedBold,
              cellX + 1.8,
              lineY,
              cellFontSize,
              [255, 255, 255],
              [255, 255, 255]
            );
          } else {
            drawRichLine(
              pdf,
              tokenLine,
              cellX + 1.8,
              lineY,
              cellFontSize,
              INK_BODY,
              INK_DARK
            );
          }
        });
        cellX += colW;
      }

      yPos += rowHeight;
    });

    yPos += 4.5;
  };

  /** Flèche vectorielle pleine (horizontale ou verticale) — standard Diagram-Design */
  const drawVectorArrow = (
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: RGB = NAVY_H2
  ) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len;
    const uy = dy / len;
    const headLen = 2.3;
    const headHalfW = 1.25;

    pdf.setDrawColor(color[0], color[1], color[2]);
    pdf.setLineWidth(0.42);
    pdf.line(x1, y1, x2 - ux * (headLen * 0.75), y2 - uy * (headLen * 0.75));

    const bx = x2 - ux * headLen;
    const by = y2 - uy * headLen;
    const px = -uy * headHalfW;
    const py = ux * headHalfW;

    pdf.setFillColor(color[0], color[1], color[2]);
    pdf.triangle(x2, y2, bx + px, by + py, bx - px, by - py, "F");
  };

  /** Schéma vectoriel de chaîne causale / mécanisme (3 à 6 étapes reliées par flèches pleines) */
  const drawCausalFlowVectorDiagram = (
    steps: string[],
    indentOffsetMm = 5
  ) => {
    if (steps.length < 3 || steps.length > 6) return;

    const boxXStart = margin + indentOffsetMm;
    const availW = contentWidth - indentOffsetMm;
    const rows: string[][] =
      steps.length <= 4
        ? [steps]
        : [steps.slice(0, 3), steps.slice(3)];

    const gapX = 6.5;
    const rowGapY = 7.5;
    const padX = 2.4;
    const padY = 2.6;
    const fontSize = 7.4;
    const lineH = 3.2;

    // Mesure des hauteurs de lignes
    const measuredRows = rows.map((rowSteps, rowIdx) => {
      const cols = rowSteps.length;
      const cardW = (availW - gapX * (cols - 1)) / cols;
      let maxH = 12;
      const cards = rowSteps.map((stepText, colIdx) => {
        const clean = cleanTextForArgonPDF(stepText);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(fontSize);
        const lines: string[] = pdf
          .splitTextToSize(clean, cardW - padX * 2)
          .slice(0, 3);
        const h = Math.max(12.5, padY * 2 + 3.4 + lines.length * lineH);
        if (h > maxH) maxH = h;
        const globalIndex = rowIdx === 0 ? colIdx : rows[0].length + colIdx;
        return { lines, globalIndex };
      });
      return { cardW, maxH, cards };
    });

    const headerH = 5;
    const totalH =
      headerH +
      measuredRows.reduce((acc, r) => acc + r.maxH, 0) +
      (measuredRows.length > 1 ? rowGapY : 0) +
      5.5;

    checkPageBreak(totalH + 2);

    // Cadre léger du schéma
    pdf.setFillColor(BG_PARCHMENT[0], BG_PARCHMENT[1], BG_PARCHMENT[2]);
    pdf.setDrawColor(BORDER_WARM[0], BORDER_WARM[1], BORDER_WARM[2]);
    pdf.setLineWidth(0.22);
    pdf.roundedRect(boxXStart, yPos, availW, totalH, 1.8, 1.8, "FD");

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(6.9);
    pdf.setTextColor(INK_MUTED[0], INK_MUTED[1], INK_MUTED[2]);
    pdf.text(
      `SCHEMA DE SEQUENCE (${steps.length} ETAPES)`,
      boxXStart + 3,
      yPos + 4.1
    );

    let cursorY = yPos + headerH + 1.6;
    const innerPad = 3;

    measuredRows.forEach((rowMeta, rIdx) => {
      const cols = rowMeta.cards.length;
      const innerAvailW = availW - innerPad * 2;
      const cardW = (innerAvailW - gapX * (cols - 1)) / cols;
      const isSecondRow = rIdx === 1;

      rowMeta.cards.forEach((card, cIdx) => {
        const isLast = card.globalIndex === steps.length - 1;
        const cardX = boxXStart + innerPad + cIdx * (cardW + gapX);
        const cardY = cursorY;

        if (isLast) {
          pdf.setFillColor(BG_FOCAL_SOFT[0], BG_FOCAL_SOFT[1], BG_FOCAL_SOFT[2]);
          pdf.setDrawColor(TERRACOTTA[0], TERRACOTTA[1], TERRACOTTA[2]);
          pdf.setLineWidth(0.35);
        } else {
          pdf.setFillColor(255, 255, 255);
          pdf.setDrawColor(BORDER_SOFT[0], BORDER_SOFT[1], BORDER_SOFT[2]);
          pdf.setLineWidth(0.24);
        }
        pdf.roundedRect(cardX, cardY, cardW, rowMeta.maxH, 1.4, 1.4, "FD");

        // Numéro d'étape
        pdf.setFont("courier", "bold");
        pdf.setFontSize(6.8);
        const numColor = isLast ? TERRACOTTA : TEAL_H3;
        pdf.setTextColor(numColor[0], numColor[1], numColor[2]);
        pdf.text(
          String(card.globalIndex + 1).padStart(2, "0"),
          cardX + padX,
          cardY + 3.8
        );

        // Texte de l'étape
        pdf.setFont("helvetica", isLast ? "bold" : "normal");
        pdf.setFontSize(fontSize);
        pdf.setTextColor(INK_DARK[0], INK_DARK[1], INK_DARK[2]);
        card.lines.forEach((l, li) => {
          pdf.text(l, cardX + padX, cardY + 7.2 + li * lineH);
        });

        // Flèche horizontale vers le bloc suivant
        if (cIdx < cols - 1) {
          const arrowY = cardY + rowMeta.maxH / 2;
          drawVectorArrow(
            cardX + cardW + 0.7,
            arrowY,
            cardX + cardW + gapX - 0.7,
            arrowY,
            NAVY_H2
          );
        }
      });

      // Connecteur coudé entre rangée 1 (dernier bloc) et rangée 2 (premier bloc)
      if (!isSecondRow && measuredRows.length > 1) {
        const lastCardCenterX =
          boxXStart +
          innerPad +
          (cols - 1) * (cardW + gapX) +
          cardW / 2;
        const nextRowCols = measuredRows[1].cards.length;
        const nextCardW =
          (innerAvailW - gapX * (nextRowCols - 1)) / nextRowCols;
        const firstNextCenterX = boxXStart + innerPad + nextCardW / 2;
        const yBottomRow1 = cursorY + rowMeta.maxH;
        const yMid = yBottomRow1 + rowGapY / 2;
        const yTopRow2 = yBottomRow1 + rowGapY;

        pdf.setDrawColor(NAVY_H2[0], NAVY_H2[1], NAVY_H2[2]);
        pdf.setLineWidth(0.4);
        pdf.line(lastCardCenterX, yBottomRow1 + 0.4, lastCardCenterX, yMid);
        pdf.line(lastCardCenterX, yMid, firstNextCenterX, yMid);
        drawVectorArrow(
          firstNextCenterX,
          yMid,
          firstNextCenterX,
          yTopRow2 - 0.6,
          NAVY_H2
        );
      }

      cursorY += rowMeta.maxH + rowGapY;
    });

    yPos += totalH + 3.4;
  };

  /** Bandeau de provenance des annales (directement sous le bloc testé) */
  const drawExamProvenanceStrip = (
    hits: Array<{ examRef: string; testedAngle: string }>,
    indentOffsetMm = 5
  ) => {
    if (!hits || hits.length === 0) return;

    const stripX = margin + indentOffsetMm;
    const stripW = contentWidth - indentOffsetMm;
    const innerW = stripW - 6;
    const fontSize = 7.7;
    const lineH = 3.55;

    const prepared = hits.map((h) => {
      const ref = cleanTextForArgonPDF(h.examRef);
      const angle = cleanTextForArgonPDF(h.testedAngle);
      const rawLine = angle ? `**${ref}** : ${angle}` : `**${ref}**`;
      return wrapRichTokens(pdf, tokenizeRichText(rawLine), innerW, fontSize);
    });

    const linesCount = prepared.reduce((a, b) => a + b.length, 0);
    const boxH = 5.4 + linesCount * lineH + 2.4;

    checkPageBreak(boxH + 2);

    pdf.setFillColor(BG_AMBER_SOFT[0], BG_AMBER_SOFT[1], BG_AMBER_SOFT[2]);
    pdf.setDrawColor(BORDER_AMBER[0], BORDER_AMBER[1], BORDER_AMBER[2]);
    pdf.setLineWidth(0.24);
    pdf.roundedRect(stripX, yPos, stripW, boxH, 1.4, 1.4, "FD");

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(6.8);
    pdf.setTextColor(AMBER_EXAM[0], AMBER_EXAM[1], AMBER_EXAM[2]);
    pdf.text("PROVENANCE ANNALES VERIFIEE", stripX + 3, yPos + 4);

    let cursorY = yPos + 7.7;
    for (const wrapped of prepared) {
      for (const tLine of wrapped) {
        drawRichLine(
          pdf,
          tLine,
          stripX + 3,
          cursorY,
          fontSize,
          [113, 63, 18],
          AMBER_EXAM
        );
        cursorY += lineH;
      }
    }

    yPos += boxH + 2.6;
  };

  /** Carte Auto-vérification (Parchemin académique — zéro boîte verte AI-slop) */
  const drawActiveRecallCard = (
    block: CompiledRemBlock,
    indentOffsetMm = 5
  ) => {
    const cardX = margin + indentOffsetMm;
    const cardW = contentWidth - indentOffsetMm;
    const innerW = cardW - 7;

    const { question, answer } = splitInlineRecallPrompt(block.statement);
    const qLines = wrapRichTokens(pdf, tokenizeRichText(question), innerW, 8.6);
    const aLines = answer
      ? wrapRichTokens(
          pdf,
          tokenizeRichText(`**Reponse :** ${answer}`),
          innerW,
          8.4
        )
      : [];
    const childLines = (block.children || []).map((c) =>
      wrapRichTokens(pdf, tokenizeRichText(enhanceLeadTermMarkdown(c)), innerW - 3, 8.2)
    );

    const h =
      6.4 +
      qLines.length * 4.1 +
      (aLines.length > 0 ? 3 + aLines.length * 3.95 : 0) +
      childLines.reduce((acc, l) => acc + l.length * 3.8 + 0.8, 0) +
      3.4;

    checkPageBreak(h + 2.5);

    pdf.setFillColor(BG_PARCHMENT[0], BG_PARCHMENT[1], BG_PARCHMENT[2]);
    pdf.setDrawColor(BORDER_WARM[0], BORDER_WARM[1], BORDER_WARM[2]);
    pdf.setLineWidth(0.25);
    pdf.roundedRect(cardX, yPos, cardW, h, 1.8, 1.8, "FD");

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7);
    pdf.setTextColor(TERRACOTTA[0], TERRACOTTA[1], TERRACOTTA[2]);
    const headerLabel = block.title
      ? `AUTO-VERIFICATION - ${cleanTextForArgonPDF(block.title).toUpperCase()}`
      : "AUTO-VERIFICATION";
    pdf.text(headerLabel.slice(0, 88), cardX + 3.5, yPos + 4.4);

    let cursorY = yPos + 8.6;
    qLines.forEach((tLine) => {
      const forcedBold = tLine.map((t) => ({ ...t, bold: true }));
      drawRichLine(pdf, forcedBold, cardX + 3.5, cursorY, 8.6, INK_DARK, INK_DARK);
      cursorY += 4.1;
    });

    if (aLines.length > 0) {
      pdf.setDrawColor(BORDER_WARM[0], BORDER_WARM[1], BORDER_WARM[2]);
      pdf.setLineWidth(0.2);
      pdf.line(cardX + 3.5, cursorY - 1.2, cardX + cardW - 3.5, cursorY - 1.2);
      cursorY += 2.2;
      aLines.forEach((tLine) => {
        drawRichLine(pdf, tLine, cardX + 3.5, cursorY, 8.4, INK_BODY, TEAL_H3);
        cursorY += 3.95;
      });
    }

    childLines.forEach((wrappedChild) => {
      wrappedChild.forEach((tLine, idx) => {
        if (idx === 0) {
          pdf.setFillColor(TEAL_H3[0], TEAL_H3[1], TEAL_H3[2]);
          pdf.circle(cardX + 5, cursorY - 1, 0.55, "F");
        }
        drawRichLine(pdf, tLine, cardX + 7, cursorY, 8.2, INK_BODY, INK_DARK);
        cursorY += 3.8;
      });
      cursorY += 0.8;
    });

    yPos += h + 3;
  };

  /** Carte de confrontation 2 colonnes (Piège à écarter vs Vérité du cours — zéro barre gauche) */
  const drawConfrontationTrapCard = (
    trap: TrapItem & {
      origin?: "verified_exam_distractor" | "course_high_risk";
      citedExamRef?: string;
    },
    unitLabel: "Page" | "Diapo" | "Section"
  ) => {
    const colW = contentWidth / 2;
    const colInnerW = colW - 6.5;
    const bodyFont = 8.1;
    const lineH = 3.85;

    const cleanTitle = cleanTextForArgonPDF(trap.title);
    const falseLines = wrapRichTokens(
      pdf,
      tokenizeRichText(trap.falseBelief),
      colInnerW,
      bodyFont
    );
    const truthLines = wrapRichTokens(
      pdf,
      tokenizeRichText(trap.verifiedTruth),
      colInnerW,
      bodyFont
    );

    const headerH = 8.2;
    const maxColLines = Math.max(falseLines.length, truthLines.length, 1);
    const bodyH = 6.2 + maxColLines * lineH + 3.2;
    const totalH = headerH + bodyH;

    checkPageBreak(totalH + 3);

    // En-tête neutre de la carte
    pdf.setFillColor(BG_SUBTLE[0], BG_SUBTLE[1], BG_SUBTLE[2]);
    pdf.setDrawColor(BORDER_SOFT[0], BORDER_SOFT[1], BORDER_SOFT[2]);
    pdf.setLineWidth(0.25);
    pdf.roundedRect(margin, yPos, contentWidth, totalH, 1.8, 1.8, "S");

    // Remplissage doux des 2 colonnes sous l'en-tête
    pdf.setFillColor(BG_ROSE_SOFT[0], BG_ROSE_SOFT[1], BG_ROSE_SOFT[2]);
    pdf.rect(margin + 0.15, yPos + headerH, colW - 0.15, bodyH - 0.15, "F");
    pdf.setFillColor(BG_TEAL_SOFT[0], BG_TEAL_SOFT[1], BG_TEAL_SOFT[2]);
    pdf.rect(margin + colW, yPos + headerH, colW - 0.15, bodyH - 0.15, "F");

    // Re-trace bordure extérieure & séparateurs fins
    pdf.setDrawColor(BORDER_SOFT[0], BORDER_SOFT[1], BORDER_SOFT[2]);
    pdf.setLineWidth(0.25);
    pdf.roundedRect(margin, yPos, contentWidth, totalH, 1.8, 1.8, "S");
    pdf.line(margin, yPos + headerH, pageWidth - margin, yPos + headerH);
    pdf.line(margin + colW, yPos + headerH, margin + colW, yPos + totalH);

    // Titre de la carte + badge d'origine
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.7);
    pdf.setTextColor(INK_DARK[0], INK_DARK[1], INK_DARK[2]);
    const refTag =
      trap.citedExamRef
        ? `Annale : ${cleanTextForArgonPDF(trap.citedExamRef)}`
        : formatSourceRefsPdf(trap.sourceRefs, unitLabel);
    const maxTitleW = contentWidth - (refTag ? 48 : 8);
    const titleTrunc = pdf.splitTextToSize(cleanTitle, maxTitleW)[0] || cleanTitle;
    pdf.text(titleTrunc, margin + 3.2, yPos + 5.4);

    if (refTag) {
      pdf.setFont("courier", "bold");
      pdf.setFontSize(7);
      const refColor = trap.citedExamRef ? AMBER_EXAM : INK_MUTED;
      pdf.setTextColor(refColor[0], refColor[1], refColor[2]);
      pdf.text(refTag.slice(0, 34), pageWidth - margin - 3.2, yPos + 5.3, {
        align: "right",
      });
    }

    // Colonne gauche : Piège à écarter
    const colTopY = yPos + headerH + 4.4;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7.1);
    pdf.setTextColor(CRIMSON_TRAP[0], CRIMSON_TRAP[1], CRIMSON_TRAP[2]);
    pdf.text("PIEGE A ECARTER", margin + 3.2, colTopY);

    let leftY = colTopY + 4.2;
    falseLines.forEach((tLine) => {
      drawRichLine(pdf, tLine, margin + 3.2, leftY, bodyFont, INK_BODY, CRIMSON_TRAP);
      leftY += lineH;
    });

    // Colonne droite : Vérité du cours
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7.1);
    pdf.setTextColor(TEAL_H3[0], TEAL_H3[1], TEAL_H3[2]);
    pdf.text("VERITE DU COURS", margin + colW + 3.2, colTopY);

    let rightY = colTopY + 4.2;
    truthLines.forEach((tLine) => {
      drawRichLine(pdf, tLine, margin + colW + 3.2, rightY, bodyFont, INK_BODY, TEAL_H3);
      rightY += lineH;
    });

    yPos += totalH + 3.6;
  };

  /** Histogramme vectoriel d'incidence des annales (Mode 2 Partie I) */
  const drawExamIncidenceBarChart = (doc: Mode2StrategyDocument) => {
    if (doc.examForensics.status !== "matched") return;
    const forensics = doc.examForensics;

    interface IncidenceRow {
      label: string;
      count: number;
      isOutside: boolean;
    }

    const items: IncidenceRow[] = [
      ...doc.objectives.map((obj) => {
        const hit = forensics.objectiveHits.find(
          (h) => h.objectiveNumber === obj.objectiveNumber
        );
        return {
          label: `Obj. ${obj.objectiveNumber} - ${cleanTextForArgonPDF(obj.verbatimTitle)}`,
          count: hit?.exactMatches ?? obj.examHitsCount ?? 0,
          isOutside: false,
        };
      }),
      ...(forensics.outsideObjectiveHits || []).map((out) => ({
        label: `Hors-obj. - ${cleanTextForArgonPDF(out.courseSectionLabel)}`,
        count: out.exactMatches,
        isOutside: true,
      })),
    ];

    if (items.length === 0) return;

    const maxCount = Math.max(...items.map((it) => it.count), 1);
    const totalCount = Math.max(
      forensics.matchedQuestionsCount,
      items.reduce((acc, it) => acc + it.count, 0),
      1
    );

    const rowH = 7.4;
    const chartH = 12 + items.length * rowH + 4;
    checkPageBreak(chartH + 3);

    pdf.setFillColor(BG_PARCHMENT[0], BG_PARCHMENT[1], BG_PARCHMENT[2]);
    pdf.setDrawColor(BORDER_WARM[0], BORDER_WARM[1], BORDER_WARM[2]);
    pdf.setLineWidth(0.24);
    pdf.roundedRect(margin, yPos, contentWidth, chartH, 1.8, 1.8, "FD");

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7.4);
    pdf.setTextColor(INK_DARK[0], INK_DARK[1], INK_DARK[2]);
    pdf.text(
      "CARTE D'INCIDENCE AUX ANNALES (100 % DU COURS)",
      margin + 3.5,
      yPos + 5.2
    );

    pdf.setFont("courier", "bold");
    pdf.setFontSize(7.1);
    pdf.setTextColor(TERRACOTTA[0], TERRACOTTA[1], TERRACOTTA[2]);
    pdf.text(
      `${forensics.matchedQuestionsCount} Q. (${forensics.inObjectivesCount} obj. / ${forensics.outsideObjectivesCount} hors-obj.)`,
      pageWidth - margin - 3.5,
      yPos + 5.2,
      { align: "right" }
    );

    const labelW = 84;
    const statW = 24;
    const barTrackX = margin + 3.5 + labelW + 3;
    const barTrackW = contentWidth - 7 - labelW - statW - 6;

    let rY = yPos + 11.2;
    for (const item of items) {
      const isFocal = item.count === maxCount && item.count > 0;
      const pct = Math.round((item.count / totalCount) * 100);

      pdf.setFont("helvetica", isFocal ? "bold" : "normal");
      pdf.setFontSize(7.5);
      const labelColor = isFocal ? INK_DARK : item.isOutside ? AMBER_EXAM : INK_BODY;
      pdf.setTextColor(labelColor[0], labelColor[1], labelColor[2]);
      const truncLabel =
        pdf.splitTextToSize(item.label, labelW)[0] || item.label;
      pdf.text(truncLabel, margin + 3.5, rY + 2.8);

      // Piste de barre
      pdf.setFillColor(232, 236, 241);
      pdf.roundedRect(barTrackX, rY, barTrackW, 3.8, 1.2, 1.2, "F");

      // Barre proportionnelle (Terracotta uniquement sur le rendement max)
      if (item.count > 0) {
        const fillW = Math.max(3, (item.count / maxCount) * barTrackW);
        const barColor = isFocal ? TERRACOTTA : NAVY_H2;
        pdf.setFillColor(barColor[0], barColor[1], barColor[2]);
        pdf.roundedRect(barTrackX, rY, fillW, 3.8, 1.2, 1.2, "F");
      }

      // Valeur chiffrée
      pdf.setFont("courier", "bold");
      pdf.setFontSize(7.4);
      const valColor = isFocal ? TERRACOTTA : INK_MUTED;
      pdf.setTextColor(valColor[0], valColor[1], valColor[2]);
      pdf.text(
        `${item.count} (${pct}%)`,
        pageWidth - margin - 3.5,
        rY + 2.8,
        { align: "right" }
      );

      rY += rowH;
    }

    yPos += chartH + 4.5;
  };

  /** Mode 2 PARTIE IV — Démarche opérationnelle à médaillons reliés par flèches verticales */
  const drawOperationalPlaybookVector = (
    playbook: Mode2StrategyDocument["operationalPlaybook"],
    unitLabel: "Page" | "Diapo" | "Section"
  ) => {
    if (!playbook || !playbook.steps || playbook.steps.length === 0) return;

    // Sous-titre format cible
    if (playbook.targetFormat) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8.3);
      pdf.setTextColor(INK_MUTED[0], INK_MUTED[1], INK_MUTED[2]);
      pdf.text(
        `Protocole calibre pour : ${cleanTextForArgonPDF(playbook.targetFormat)}`,
        margin,
        yPos
      );
      yPos += 5.2;
    }

    const railX = margin + 5.5;
    const cardX = margin + 15;
    const cardW = contentWidth - 15;
    const innerW = cardW - 6.5;

    playbook.steps.forEach((step, idx) => {
      const isLast = idx === playbook.steps.length - 1;
      const actionTitle = cleanTextForArgonPDF(step.action);
      const refText = formatSourceRefsPdf(step.sourceRefs, unitLabel);

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(9.2);
      const titleLines: string[] = pdf.splitTextToSize(
        actionTitle,
        innerW - (refText ? 24 : 0)
      );

      const detailLines = wrapRichTokens(
        pdf,
        tokenizeRichText(step.reflexDetail),
        innerW,
        8.4
      );

      const cardH =
        4.6 + titleLines.length * 4.1 + 1.5 + detailLines.length * 3.95 + 3.2;

      checkPageBreak(cardH + 7);

      const medallionY = yPos + 5.5;
      const circleFill = isLast ? TERRACOTTA : NAVY_H2;

      // Médaillon numéroté (01, 02, ...)
      pdf.setFillColor(circleFill[0], circleFill[1], circleFill[2]);
      pdf.circle(railX, medallionY, 4.3, "F");
      pdf.setFont("courier", "bold");
      pdf.setFontSize(8.2);
      pdf.setTextColor(255, 255, 255);
      pdf.text(
        String(step.stepNumber).padStart(2, "0"),
        railX,
        medallionY + 1.1,
        { align: "center" }
      );

      // Carte réflexe bordée
      pdf.setFillColor(
        isLast ? BG_FOCAL_SOFT[0] : 255,
        isLast ? BG_FOCAL_SOFT[1] : 255,
        isLast ? BG_FOCAL_SOFT[2] : 255
      );
      const bColor = isLast ? TERRACOTTA : BORDER_SOFT;
      pdf.setDrawColor(bColor[0], bColor[1], bColor[2]);
      pdf.setLineWidth(isLast ? 0.32 : 0.24);
      pdf.roundedRect(cardX, yPos, cardW, cardH, 1.6, 1.6, "FD");

      // Titre de l'étape + ref diapo
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(9.2);
      const headColor = isLast ? TERRACOTTA : NAVY_H2;
      pdf.setTextColor(headColor[0], headColor[1], headColor[2]);
      titleLines.forEach((l, li) => {
        pdf.text(l, cardX + 3.2, yPos + 5 + li * 4.1);
      });

      if (refText) {
        pdf.setFont("courier", "normal");
        pdf.setFontSize(7.1);
        pdf.setTextColor(INK_MUTED[0], INK_MUTED[1], INK_MUTED[2]);
        pdf.text(refText, cardX + cardW - 3.2, yPos + 5, { align: "right" });
      }

      // Corps du réflexe
      let dY = yPos + 5 + titleLines.length * 4.1 + 1.3;
      detailLines.forEach((tLine) => {
        drawRichLine(pdf, tLine, cardX + 3.2, dY, 8.4, INK_BODY, INK_DARK);
        dY += 3.95;
      });

      // Flèche vectorielle descendante vers le médaillon suivant
      const gapAfter = isLast ? 3.5 : 6.2;
      if (!isLast && yPos + cardH + gapAfter + 8 < bottomLimit) {
        drawVectorArrow(
          railX,
          medallionY + 4.7,
          railX,
          yPos + cardH + gapAfter + 0.8,
          NAVY_H2
        );
      }

      yPos += cardH + gapAfter;
    });
  };

  /** Rendu d'un bloc Rem (Mode 1 ou Mode 2) */
  const renderRemBlockPdf = (
    block: CompiledRemBlock | Mode2RemBlock,
    subIndex: string,
    unitLabel: "Page" | "Diapo" | "Section"
  ) => {
    if (block.role === "active_recall") {
      drawActiveRecallCard(block, 5);
      return;
    }

    if (block.role === "context_recall") {
      const refLabel = formatSourceRefsPdf(block.sourceRefs, unitLabel);
      drawSubSectionHeader("Contexte", block.title, refLabel);
      if (block.statement?.trim()) {
        drawRichParagraph(block.statement, 5, 8.6);
      }
      if (block.children && block.children.length > 0) {
        for (const child of block.children) {
          if (!child.trim()) continue;
          drawRichBullet(child, 1, 5);
        }
        yPos += 1;
      }
      yPos += 1.5;
      return;
    }

    const refLabel = formatSourceRefsPdf(block.sourceRefs, unitLabel);
    drawSubSectionHeader(subIndex, block.title, refLabel);

    // Schéma causal vectoriel automatique si chaîne détectée
    const chain = extractCausalChain(block.statement, block.children, block.role);
    if (chain) {
      drawCausalFlowVectorDiagram(chain, 5);
    }

    // Énoncé principal
    if (block.statement?.trim()) {
      drawRichParagraph(block.statement, 5, 8.9);
    }

    // Puces subordonnées
    if (block.children && block.children.length > 0) {
      for (const child of block.children) {
        if (!child.trim()) continue;
        drawRichBullet(child, 1, 5);
      }
      yPos += 1;
    }

    // Tableau intégré
    if (
      block.table &&
      block.table.headers.length >= 2 &&
      block.table.rows.length > 0
    ) {
      renderStructuredTable(block.table.headers, block.table.rows, 5);
    }

    // Bandeau provenance annales (Mode 2)
    if ("examHits" in block && block.examHits && block.examHits.length > 0) {
      drawExamProvenanceStrip(block.examHits, 5);
    }

    yPos += 1.5;
  };

  // ============================================================================
  // BRANCHE 1 : RENDU NATIF `rem-v3-dual` (QUAND `remDocument` EST DISPONIBLE)
  // ============================================================================
  if (remDocument) {
    const unitLabel = remDocument.sourceUnitLabel || "Page";
    const authorsLine =
      remDocument.authors && remDocument.authors.length > 0
        ? `Enseignant(s) : ${remDocument.authors.join(", ")}`
        : resolvedAuthor;

    const kicker =
      remDocument.mode === "drive_objective_strategy"
        ? `DAWJANG - SYNTHESE STRATEGIQUE & AUDIT DES ANNALES | ${resolvedDiscipline}`
        : `DAWJANG - SYNTHESE FIDELE AUX OBJECTIFS | ${resolvedDiscipline}`;

    const subtitle = `${authorsLine}  |  ${resolvedFaculty}  |  ${remDocument.totalSourceUnits} ${unitLabel.toLowerCase()}s sources`;

    let badgeLine: string | undefined;
    if (remDocument.mode === "drive_objective_strategy") {
      if (remDocument.examForensics.status === "matched") {
        badgeLine = `${remDocument.objectives.length} objectifs officiels  -  ${remDocument.examForensics.matchedQuestionsCount} questions d'annales croisees (${remDocument.examForensics.scannedFiles.length} sujet(s))`;
      } else {
        badgeLine = `${remDocument.objectives.length} objectifs officiels  -  Mode strategie d'examen`;
      }
    } else {
      badgeLine = `${remDocument.objectives.length} objectifs traites fidelement au polycopie`;
    }

    drawMasthead(kicker, remDocument.courseTitle || cleanedBaseTitle, subtitle, badgeLine);

    if (remDocument.mode === "objectives_verbatim") {
      // --- MODE 1 : OBJECTIFS + NUANCES ---
      drawPartHeader(ROMAN_NUMERALS[0], "Synthese fidele aux objectifs du cours");

      remDocument.objectives.forEach((obj) => {
        const refLabel = formatSourceRefsPdf(obj.mappedRefs, unitLabel);
        drawObjectiveHeader(
          `${String(obj.objectiveNumber).padStart(2, "0")}.`,
          obj.verbatimTitle,
          refLabel
        );
        let subCounter = 0;
        obj.blocks.forEach((blk) => {
          if (blk.role !== "active_recall" && blk.role !== "context_recall") {
            subCounter += 1;
          }
          renderRemBlockPdf(
            blk,
            `${obj.objectiveNumber}.${subCounter}`,
            unitLabel
          );
        });
      });

      if (remDocument.courseNuances && remDocument.courseNuances.length > 0) {
        drawPartHeader(
          ROMAN_NUMERALS[1],
          "Points de vigilance et nuances du polycopie"
        );
        remDocument.courseNuances.forEach((nuance) => {
          drawConfrontationTrapCard(nuance, unitLabel);
        });
      }

      if (
        remDocument.beyondSlidesInsights &&
        remDocument.beyondSlidesInsights.length > 0
      ) {
        const partIdx =
          remDocument.courseNuances && remDocument.courseNuances.length > 0
            ? 2
            : 1;
        drawPartHeader(
          ROMAN_NUMERALS[partIdx],
          "Au-dela des diapositives - Ce que le cours n'explicite pas"
        );
        remDocument.beyondSlidesInsights.forEach((ins, idx) => {
          const refLabel = formatSourceRefsPdf(ins.sourceRefs, unitLabel);
          drawSubSectionHeader(`${idx + 1}`, ins.title, refLabel);
          drawRichParagraph(ins.whyItMatters, 5, 8.9);
          if (ins.practicalTakeaway) {
            drawRichParagraph(`**A retenir :** ${ins.practicalTakeaway}`, 5, 8.7);
          }
          yPos += 1.5;
        });
      }
    } else {
      // --- MODE 2 : AUDIT + COURS & HORS-OBJECTIFS + MATRICE & PIEGES + DEMARCHE ---
      const doc = remDocument;

      // PARTIE I — Audit réel des annales
      drawPartHeader(ROMAN_NUMERALS[0], "Audit reel des annales (100 % du cours)");

      if (doc.examForensics.status === "matched") {
        drawExamIncidenceBarChart(doc);

        if (doc.examForensics.questionLedger.length > 0) {
          const ledgerRows = doc.examForensics.questionLedger.map((q) => [
            q.examRef,
            q.coverageScope === "objective" && q.objectiveNumber
              ? `Obj. ${q.objectiveNumber} - ${q.topicLabel}`
              : `Hors-obj. (${q.courseSectionLabel}) - ${q.topicLabel}`,
            q.testedAngle,
            q.realDistractor,
          ]);
          renderStructuredTable(
            ["Annale", "Cible du cours", "Angle teste", "Distracteur observe"],
            ledgerRows,
            0
          );
        }
      } else if (doc.examForensics.status === "no_matching_questions") {
        drawRichParagraph(
          `Sujets analyses (${doc.examForensics.scannedFiles.join(", ")}) : ${doc.examForensics.reason}`,
          0,
          8.6
        );
      } else {
        drawRichParagraph(
          "Aucun sujet d'annale n'a ete fourni pour cette compilation : la synthese repose integralement sur le cours source.",
          0,
          8.6
        );
      }

      // PARTIE II — Synthèse structurée par objectifs (+ Hors-objectifs)
      drawPartHeader(
        ROMAN_NUMERALS[1],
        "Synthese structuree par objectifs du cours"
      );

      doc.objectives.forEach((obj) => {
        const refLabel = formatSourceRefsPdf(obj.mappedRefs, unitLabel);
        drawObjectiveHeader(
          `${String(obj.objectiveNumber).padStart(2, "0")}.`,
          obj.verbatimTitle,
          refLabel,
          obj.examHitsCount
        );
        let subCounter = 0;
        obj.blocks.forEach((blk) => {
          if (blk.role !== "active_recall") subCounter += 1;
          renderRemBlockPdf(
            blk,
            `${obj.objectiveNumber}.${subCounter}`,
            unitLabel
          );
        });
      });

      if (doc.outsideObjectiveBlocks && doc.outsideObjectiveBlocks.length > 0) {
        drawObjectiveHeader(
          "HO.",
          "Points hors-objectifs tombes aux annales (a ne pas negliger)",
          undefined,
          doc.examForensics.status === "matched"
            ? doc.examForensics.outsideObjectivesCount
            : undefined
        );
        doc.outsideObjectiveBlocks.forEach((blk, idx) => {
          renderRemBlockPdf(blk, `H.${idx + 1}`, unitLabel);
        });
      }

      // PARTIE III — Matrice de confrontation & Pièges stratégiques
      if (
        doc.confrontationMatrix ||
        (doc.strategicTraps && doc.strategicTraps.length > 0)
      ) {
        drawPartHeader(
          ROMAN_NUMERALS[2],
          "Matrice de confrontation et pieges strategiques"
        );

        if (doc.confrontationMatrix) {
          const m = doc.confrontationMatrix;
          drawSubSectionHeader(
            "3.1",
            m.title,
            formatSourceRefsPdf(m.sourceRefs, unitLabel)
          );
          renderStructuredTable(
            [m.criteriaColumnLabel, ...m.comparedEntities],
            m.rows.map((r) => [r.criterion, ...r.values]),
            5
          );
        }

        if (doc.strategicTraps && doc.strategicTraps.length > 0) {
          drawSubSectionHeader(
            doc.confrontationMatrix ? "3.2" : "3.1",
            "Confrontation des pieges et distracteurs"
          );
          doc.strategicTraps.forEach((trap) => {
            drawConfrontationTrapCard(trap, unitLabel);
          });
        }
      }

      // PARTIE IV — Démarche opérationnelle en examen
      if (doc.operationalPlaybook && doc.operationalPlaybook.steps.length > 0) {
        drawPartHeader(
          ROMAN_NUMERALS[3],
          doc.operationalPlaybook.title || "Demarche operationnelle en examen"
        );
        drawOperationalPlaybookVector(doc.operationalPlaybook, unitLabel);
      }
    }
  } else {
    // ==========================================================================
    // BRANCHE 2 : REPLI MARKDOWN (FICHES HISTORIQUES SANS `remDocument`)
    // ==========================================================================
    const repairedContent = normalizeMarkdownTables(content || "");
    const allInputLines = repairedContent.split("\n");

    let metaKicker = isAuditMode
      ? "DAWJANG - SYNTHESE UNIFIEE : COURS, INCIDENCE PAR OBJECTIF & DEMARCHE"
      : `DAWJANG - SYNTHESE FIDELE AUX OBJECTIFS | ${resolvedDiscipline.toUpperCase()}`;
    let metaTitle = cleanedBaseTitle;
    let metaSubtitle = isAuditMode
      ? `${resolvedAuthor}  |  ${resolvedFaculty}  |  Croisement integral avec les annales`
      : `${resolvedAuthor}  |  ${resolvedFaculty}  |  Synthese academique fidele au polycopie`;

    const bodyLines: string[] = [];
    for (const line of allInputLines) {
      const trimmed = line.trim();
      if (trimmed.startsWith("@SYNTHESE_META_KICKER:")) {
        metaKicker = cleanTextForArgonPDF(
          trimmed.replace("@SYNTHESE_META_KICKER:", "")
        );
        continue;
      }
      if (trimmed.startsWith("@SYNTHESE_META_TITLE:")) {
        metaTitle = cleanTextForArgonPDF(
          trimmed.replace("@SYNTHESE_META_TITLE:", "")
        );
        continue;
      }
      if (trimmed.startsWith("@SYNTHESE_META_SUBTITLE:")) {
        metaSubtitle = cleanTextForArgonPDF(
          trimmed.replace("@SYNTHESE_META_SUBTITLE:", "")
        );
        continue;
      }
      if (trimmed.startsWith("@SYNTHESE_META_")) {
        continue;
      }
      bodyLines.push(line);
    }

    drawMasthead(metaKicker, metaTitle, metaSubtitle);

    const renderMarkdownTableBlock = (tableLines: string[]) => {
      const parsedRows = tableLines
        .map((l) => {
          let trimmed = l.trim();
          if (trimmed.startsWith("|")) trimmed = trimmed.substring(1);
          if (trimmed.endsWith("|")) {
            trimmed = trimmed.substring(0, trimmed.length - 1);
          }
          return trimmed
            .split("|")
            .map((cell) => cell.trim().replace(/(?:\s*\/\s*){2,}$/g, ""));
        })
        .filter((row) => !row.every((c) => /^[\s:-]+$/.test(c)));

      if (parsedRows.length < 2) return;
      const rawRows = parsedRows.filter(
        (row, idx) =>
          idx === 0 || row.filter((c) => c.length > 0 && c !== "-").length >= 2
      );
      if (rawRows.length < 2) return;
      renderStructuredTable(rawRows[0], rawRows.slice(1), 0);
    };

    const renderEditorialCallout = (
      variant: "trap" | "step" | "info",
      headerRaw: string,
      bodyRawLines: string[]
    ) => {
      const cleanHeader = cleanTextForArgonPDF(headerRaw)
        .replace(/^\[?(?:PI[ÈE]GE|AVERTISSEMENT|[ÉE]TAPE)\s*\d*\]?\s*/i, "")
        .trim();
      const innerW = contentWidth - 8;
      const bodyFont = 8.4;

      const wrappedHeader: string[] = cleanHeader
        ? pdf.splitTextToSize(cleanHeader, innerW)
        : [];
      const prepared = bodyRawLines
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => ({
          isBullet: /^[-•*◦]\s+/.test(l),
          lines: wrapRichTokens(
            pdf,
            tokenizeRichText(
              enhanceLeadTermMarkdown(l.replace(/^[-•*◦]\s+/, ""))
            ),
            innerW - (/^[-•*◦]\s+/.test(l) ? 4 : 0),
            bodyFont
          ),
        }));

      const linesCount = prepared.reduce((a, b) => a + b.lines.length, 0);
      const boxH =
        wrappedHeader.length * 4.2 +
        linesCount * 4.05 +
        prepared.length * 0.8 +
        5.5;

      checkPageBreak(boxH + 3);

      const bg =
        variant === "trap"
          ? BG_ROSE_SOFT
          : variant === "step"
          ? BG_PARCHMENT
          : BG_SUBTLE;
      const border =
        variant === "trap"
          ? ([241, 196, 196] as RGB)
          : variant === "step"
          ? BORDER_WARM
          : BORDER_SOFT;
      const titleCol =
        variant === "trap"
          ? CRIMSON_TRAP
          : variant === "step"
          ? TERRACOTTA
          : NAVY_H2;

      pdf.setFillColor(bg[0], bg[1], bg[2]);
      pdf.setDrawColor(border[0], border[1], border[2]);
      pdf.setLineWidth(0.25);
      pdf.roundedRect(margin, yPos, contentWidth, boxH, 1.8, 1.8, "FD");

      let cursorY = yPos + 4.5;
      if (wrappedHeader.length > 0) {
        pdf.setFont("helvetica", "bold");
        pdf.setFontSize(8.6);
        pdf.setTextColor(titleCol[0], titleCol[1], titleCol[2]);
        wrappedHeader.forEach((hLine) => {
          pdf.text(hLine, margin + 4, cursorY);
          cursorY += 4.2;
        });
      }

      for (const item of prepared) {
        item.lines.forEach((tLine, lIdx) => {
          if (item.isBullet && lIdx === 0) {
            pdf.setFillColor(titleCol[0], titleCol[1], titleCol[2]);
            pdf.circle(margin + 5.2, cursorY - 1, 0.55, "F");
          }
          drawRichLine(
            pdf,
            tLine,
            item.isBullet ? margin + 7.4 : margin + 4,
            cursorY,
            bodyFont,
            INK_BODY,
            INK_DARK
          );
          cursorY += 4.05;
        });
        cursorY += 0.8;
      }

      yPos += boxH + 3.4;
    };

    let partCounter = 0;
    let i = 0;
    while (i < bodyLines.length) {
      const rawLineWithIndent = bodyLines[i];
      const rawLine = rawLineWithIndent.trim();

      if (!rawLine || rawLine === "---") {
        yPos += 1.6;
        i++;
        continue;
      }

      // Tableaux Markdown
      if (rawLine.startsWith("|")) {
        const tableBuffer: string[] = [];
        while (i < bodyLines.length && bodyLines[i].trim().startsWith("|")) {
          let tLine = bodyLines[i].trim();
          if (!tLine.endsWith("|")) tLine += " |";
          tableBuffer.push(tLine);
          i++;
        }
        renderMarkdownTableBlock(tableBuffer);
        continue;
      }

      // Niveau 1 : # PARTIE ... ou === ... ===
      const isMainHeader =
        /^===\s*(.+?)\s*===$/.test(rawLine) ||
        (/^#\s+(.+)$/.test(rawLine) &&
          !rawLine.startsWith("###") &&
          !rawLine.startsWith("##"));

      if (isMainHeader) {
        const headerMatch =
          rawLine.match(/^===\s*(.+?)\s*===$/) || rawLine.match(/^#\s+(.+)$/);
        const rawHeaderTitle = headerMatch ? headerMatch[1].trim() : rawLine;

        if (/^OBJECTIF\s*\d+/i.test(rawHeaderTitle)) {
          drawObjectiveHeader("", rawHeaderTitle);
        } else {
          const roman = ROMAN_NUMERALS[partCounter] || String(partCounter + 1);
          partCounter += 1;
          drawPartHeader(
            roman,
            rawHeaderTitle.replace(/^PARTIE\s+[IVX]+\s*[—:-]\s*/i, "")
          );
        }
        i++;
        continue;
      }

      // Niveau 2 : ## ...
      const isSubHeader =
        /^--\s*(.+?)\s*--$/.test(rawLine) ||
        (/^##\s+(.+)$/.test(rawLine) && !rawLine.startsWith("###"));

      if (isSubHeader) {
        const subMatch =
          rawLine.match(/^--\s*(.+?)\s*--$/) || rawLine.match(/^##\s+(.+)$/);
        drawObjectiveHeader("", subMatch ? subMatch[1] : rawLine);
        i++;
        continue;
      }

      // Niveau 3 : ### ... (Deep Academic Teal, indenté +5mm)
      if (rawLine.startsWith("### ")) {
        drawSubSectionHeader("", rawLine.substring(4));
        i++;
        continue;
      }

      // Blockquotes `> ...`
      if (rawLine.startsWith(">")) {
        const quoteLines: string[] = [];
        while (i < bodyLines.length && bodyLines[i].trim().startsWith(">")) {
          quoteLines.push(bodyLines[i].trim().replace(/^>\s?/, "").trim());
          i++;
        }
        const nonEmpty = quoteLines.filter(Boolean);
        if (nonEmpty.length > 0) {
          const firstQ = nonEmpty[0];
          const restQ = nonEmpty.slice(1);
          const combined = nonEmpty.join(" ");
          const isStep =
            /\[?[ÉE]TAPE\s*\d*\]?|R[ÈE]GLE\s+D['’]OR|CONSEIL|AUTO-V[ÉE]RIFICATION/i.test(
              combined
            );
          const isTrap = /PI[ÈE]GE|AVERTISSEMENT|DISTRACTEUR|CONFUSION/i.test(
            combined
          );
          if (restQ.length === 0 && firstQ.includes(":")) {
            const cIdx = firstQ.indexOf(":");
            renderEditorialCallout(
              isStep ? "step" : isTrap ? "trap" : "info",
              firstQ.slice(0, cIdx + 1),
              [firstQ.slice(cIdx + 1).trim()].filter(Boolean)
            );
          } else {
            renderEditorialCallout(
              isStep ? "step" : isTrap ? "trap" : "info",
              firstQ,
              restQ
            );
          }
        }
        continue;
      }

      // Puces & Paragraphes (Niveau 4 indenté sous Niveau 3)
      const leadingSpaces = (rawLineWithIndent.match(/^(\s*)/)?.[1] || "").length;
      const isSubBullet =
        rawLine.startsWith("◦") ||
        /^[-•*]\s*◦\s+/.test(rawLine) ||
        (leadingSpaces >= 2 && /^[-•*◦]\s+/.test(rawLine));
      const isLevel1Bullet = !isSubBullet && /^[-•*→✓✔]\s+/.test(rawLine);

      const strippedLine = rawLine
        .replace(/^[-•*◦→✓✔]?\s*\[SUB\]\s*/i, "")
        .replace(/^[-•*]\s*◦\s+/, "")
        .replace(/^[-•*◦→✓✔]\s+/, "")
        .trim();

      if (isSubBullet) {
        drawRichBullet(strippedLine, 2, 5);
      } else if (isLevel1Bullet) {
        drawRichBullet(strippedLine, 1, 5);
      } else {
        drawRichParagraph(strippedLine, 5, 8.9);
      }

      i++;
    }
  }

  // ============================================================================
  // EN-TÊTE COURANT (PAGES 2+) & PIED DE PAGE SUR TOUTES LES PAGES
  // ============================================================================
  const totalPages = pdf.getNumberOfPages();
  const shortTitle = cleanedBaseTitle.substring(0, 52);

  for (let p = 1; p <= totalPages; p++) {
    pdf.setPage(p);

    if (p > 1) {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7.2);
      pdf.setTextColor(TERRACOTTA[0], TERRACOTTA[1], TERRACOTTA[2]);
      pdf.text(`DAWJANG - ${resolvedDiscipline.toUpperCase()}`, margin, 11.5);

      pdf.setFont("helvetica", "normal");
      pdf.setTextColor(INK_MUTED[0], INK_MUTED[1], INK_MUTED[2]);
      pdf.text(shortTitle, pageWidth - margin, 11.5, { align: "right" });

      pdf.setDrawColor(BORDER_SOFT[0], BORDER_SOFT[1], BORDER_SOFT[2]);
      pdf.setLineWidth(0.2);
      pdf.line(margin, 13.5, pageWidth - margin, 13.5);
    }

    pdf.setDrawColor(BORDER_SOFT[0], BORDER_SOFT[1], BORDER_SOFT[2]);
    pdf.setLineWidth(0.2);
    pdf.line(margin, pageHeight - 13, pageWidth - margin, pageHeight - 13);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.4);
    pdf.setTextColor(INK_MUTED[0], INK_MUTED[1], INK_MUTED[2]);
    const footerLeft = isAuditMode
      ? `DawJang - Synthese Strategique : ${shortTitle}`
      : `DawJang - Synthese Objectifs (${resolvedDiscipline}) : ${shortTitle}`;
    pdf.text(cleanTextForArgonPDF(footerLeft), margin, pageHeight - 8.5);
    pdf.text(`Page ${p} / ${totalPages}`, pageWidth - margin, pageHeight - 8.5, {
      align: "right",
    });
  }

  const safeFileName = cleanedBaseTitle
    .replace(/[^a-zA-Z0-9]/g, "_")
    .replace(/_+/g, "_")
    .substring(0, 45);

  const filePrefix = isAuditMode ? "Synthese_Strategique" : "Synthese_Objectifs";
  pdf.save(`${filePrefix}_${safeFileName || "Medical"}.pdf`);
};
