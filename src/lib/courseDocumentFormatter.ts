// src/lib/courseDocumentFormatter.ts
// Reconstructeur fidèle de cours médicaux (PDF / PPTX / DOCX) pour « Lire le cours ».
// Corrige les textes déjà extraits ligne par ligne (fragments <a:t> PowerPoint, retours à la ligne
// PDF, marqueurs --- PAGE N --- / --- Diapositive N ---) en pages/diapositives structurées :
// titres, sous-titres, listes à puces et paragraphes fluides.

export type CourseBlockKind = "heading" | "subheading" | "paragraph" | "list" | "callout";

export interface CourseDocumentBlock {
  kind: CourseBlockKind;
  text?: string;
  items?: string[];
}

export interface CourseDocumentPage {
  index: number;
  label: string;
  isSlide: boolean;
  title: string | null;
  blocks: CourseDocumentBlock[];
}

export interface ParsedCourseDocument {
  pages: CourseDocumentPage[];
  isMultiPage: boolean;
  isSlideDeck: boolean;
}

const PAGE_MARKER_RE =
  /^\s*[-=]{2,}\s*(PAGE|DIAPOSITIVE|SLIDE)\s*(\d+)\s*[-=]{2,}\s*$/i;

const MAJOR_HEADING_RE =
  /^(?:[IVX]{1,5}\s*[.\-–—)]\s+.+|(?:CHAPITRE|PARTIE|SECTION|OBJECTIFS?|INTRODUCTION|D[ÉE]FINITION|G[ÉE]N[ÉE]RALIT[ÉE]S|PHYSIOPATHOLOGIE|ANATOMOPATHOLOGIE|[ÉE]PID[ÉE]MIOLOGIE|CLINIQUE|SIGNES\s+CLINIQUES|PARACLINIQUE|DIAGNOSTIC(?:\s+POSITIF|\s+DIFF[ÉE]RENTIEL|\s+[ÉE]TIOLOGIQUE)?|[ÉE]VOLUTION|COMPLICATIONS|PRONOSTIC|TRAITEMENT|PRISE\s+EN\s+CHARGE|PR[ÉE]VENTION|CONCLUSION)\b.*)/i;

const SUBHEADING_RE =
  /^(?:\d+(?:\.\d+){0,2}\s*[.\-–—)]\s+\S+|[A-H]\s*[.\-–—)]\s+\S+)/;

const BULLET_PREFIX_RE = /^\s*(?:[•▪▸▹►●○◦❖➤➢→\-–—*]|o\s+(?=[A-ZÀ-ÿ0-9])|\d+\s*\))\s*/;
const STRICT_BULLET_RE = /^\s*(?:[•▪▸▹►●○◦❖➤➢→\-–—*]|\d+\s*\))\s+\S+/;
const NOISE_ONLY_RE = /^(?:page\s*\d+(?:\s*\/\s*\d+)?|\d{1,3})$/i;

function isAllCapsHeading(line: string): boolean {
  const letters = line.replace(/[^A-Za-zÀ-ÿ]/g, "");
  if (letters.length < 4 || line.length > 90) return false;
  return letters === letters.toUpperCase() && !/[.!?]$/.test(line);
}

function cleanSpaces(text: string): string {
  return text
    .replace(/\u00a0/g, " ")
    .replace(/\s+([,.])/g, "$1")
    .replace(/([,;:])(?=[A-Za-zÀ-ÿ])/g, "$1 ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function stitchFragments(lines: string[]): string[] {
  const out: string[] = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || NOISE_ONLY_RE.test(line)) continue;

    if (out.length === 0) {
      out.push(line);
      continue;
    }

    const prev = out[out.length - 1];
    const isCurrentBullet = STRICT_BULLET_RE.test(line);
    const isCurrentHeading =
      MAJOR_HEADING_RE.test(line) || SUBHEADING_RE.test(line) || isAllCapsHeading(line);
    const isPrevHeading =
      MAJOR_HEADING_RE.test(prev) || SUBHEADING_RE.test(prev) || isAllCapsHeading(prev);

    if (isCurrentBullet || isCurrentHeading) {
      out.push(line);
      continue;
    }

    // Recoller une coupure de mot avec trait d'union en fin de ligne
    if (/[A-Za-zÀ-ÿ]-$/.test(prev) && /^[a-zà-ÿ]/.test(line)) {
      out[out.length - 1] = prev.slice(0, -1) + line;
      continue;
    }

    // Recoller les fragments PowerPoint/PDF cassés en milieu de phrase
    const prevEndsSentence = /[.!?;:]$/.test(prev);
    const currentStartsLower = /^[a-zà-ÿ(,;:\d/%]/.test(line);
    const prevEndsConnector =
      /(?:de|du|des|la|le|les|un|une|et|ou|à|au|aux|en|par|pour|sur|dans|avec|sans|chez|entre|vers|,|–|-|\()$/i.test(
        prev
      );
    const bothVeryShortNonTitle =
      !isPrevHeading &&
      !prevEndsSentence &&
      prev.length < 72 &&
      line.length < 72 &&
      !/^[IVX0-9]+[.)]/.test(line);

    if (
      (!isPrevHeading && currentStartsLower) ||
      (!isPrevHeading && prevEndsConnector) ||
      bothVeryShortNonTitle
    ) {
      out[out.length - 1] = cleanSpaces(`${prev} ${line}`);
      continue;
    }

    out.push(line);
  }

  return out;
}

function parseLinesIntoBlocks(
  rawLines: string[],
  isSlide: boolean
): { title: string | null; blocks: CourseDocumentBlock[] } {
  const stitched = stitchFragments(rawLines);
  const blocks: CourseDocumentBlock[] = [];
  let slideTitle: string | null = null;
  let pendingList: string[] = [];

  const flushList = () => {
    if (pendingList.length > 0) {
      blocks.push({ kind: "list", items: [...pendingList] });
      pendingList = [];
    }
  };

  for (let i = 0; i < stitched.length; i++) {
    const line = cleanSpaces(stitched[i]);
    if (!line) continue;

    // Première ligne courte d'une diapositive = titre naturel de la diapo
    if (
      isSlide &&
      i === 0 &&
      !STRICT_BULLET_RE.test(line) &&
      line.length <= 110 &&
      !/[.!?]$/.test(line)
    ) {
      slideTitle = line;
      continue;
    }

    if (STRICT_BULLET_RE.test(line)) {
      const cleanedItem = cleanSpaces(line.replace(BULLET_PREFIX_RE, ""));
      if (cleanedItem) pendingList.push(cleanedItem);
      continue;
    }

    if (MAJOR_HEADING_RE.test(line) || isAllCapsHeading(line)) {
      flushList();
      if (!slideTitle && blocks.length === 0 && line.length <= 110) {
        slideTitle = line;
      } else {
        blocks.push({ kind: "heading", text: line });
      }
      continue;
    }

    if (SUBHEADING_RE.test(line) && line.length <= 120) {
      flushList();
      blocks.push({ kind: "subheading", text: line });
      continue;
    }

    // Encadré clinique / NB / Remarque / Attention
    if (/^(?:N\.?B\.?|REMARQUE|ATTENTION|POINT\s+CL[ÉE]|À\s+RETENIR|IMPORTANT)\s*[:–—-]/i.test(line)) {
      flushList();
      blocks.push({ kind: "callout", text: line });
      continue;
    }

    // Heuristique diapositive : plusieurs lignes courtes consécutives sans ponctuation finale = liste structurée
    if (
      isSlide &&
      line.length <= 85 &&
      !/[.!?]$/.test(line) &&
      !line.endsWith(":") &&
      (pendingList.length > 0 ||
        (i + 1 < stitched.length &&
          stitched[i + 1].length <= 85 &&
          !/[.!?]$/.test(stitched[i + 1])))
    ) {
      pendingList.push(line);
      continue;
    }

    flushList();

    // Fusionner paragraphes narratifs adjacents si la ligne précédente était un paragraphe incomplet
    const lastBlock = blocks[blocks.length - 1];
    if (
      lastBlock &&
      lastBlock.kind === "paragraph" &&
      lastBlock.text &&
      !/[.!?:]$/.test(lastBlock.text) &&
      lastBlock.text.length < 320
    ) {
      lastBlock.text = cleanSpaces(`${lastBlock.text} ${line}`);
    } else {
      blocks.push({ kind: "paragraph", text: line });
    }
  }

  flushList();

  return { title: slideTitle, blocks };
}

export function parseCourseDocument(rawContent: string): ParsedCourseDocument {
  const normalized = String(rawContent || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim();

  if (!normalized) {
    return { pages: [], isMultiPage: false, isSlideDeck: false };
  }

  const allLines = normalized.split("\n");
  const rawSegments: { label: string; isSlide: boolean; lines: string[] }[] = [];
  let currentSegment: { label: string; isSlide: boolean; lines: string[] } | null = null;
  let slideCount = 0;

  for (const line of allLines) {
    const match = line.match(PAGE_MARKER_RE);
    if (match) {
      if (currentSegment && currentSegment.lines.some((l) => l.trim())) {
        rawSegments.push(currentSegment);
      }
      const kindWord = match[1].toLowerCase();
      const num = match[2];
      const isSlide = kindWord.startsWith("diapo") || kindWord === "slide";
      if (isSlide) slideCount += 1;
      currentSegment = {
        label: isSlide ? `Diapositive ${num}` : `Page ${num}`,
        isSlide,
        lines: [],
      };
      continue;
    }

    if (!currentSegment) {
      currentSegment = { label: "Document", isSlide: false, lines: [] };
    }
    currentSegment.lines.push(line);
  }

  if (currentSegment && currentSegment.lines.some((l) => l.trim())) {
    rawSegments.push(currentSegment);
  }

  const pages: CourseDocumentPage[] = rawSegments
    .map((seg, idx) => {
      const { title, blocks } = parseLinesIntoBlocks(seg.lines, seg.isSlide);
      return {
        index: idx + 1,
        label: seg.label === "Document" && rawSegments.length > 1 ? `Section ${idx + 1}` : seg.label,
        isSlide: seg.isSlide,
        title,
        blocks,
      };
    })
    .filter((p) => p.title || p.blocks.length > 0);

  return {
    pages,
    isMultiPage: pages.length > 1,
    isSlideDeck: slideCount > 0 && slideCount >= pages.length / 2,
  };
}
