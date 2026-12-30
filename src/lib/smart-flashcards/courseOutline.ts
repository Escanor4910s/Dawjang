// src/lib/smart-flashcards/courseOutline.ts
// Découpage hiérarchique universel : Grands Chapitres (verrous) + sous-parties internes (suivi)

export interface SmartSubSection {
  id: string;
  title: string;
  wordCount: number;
  pageStart: number | null;
}

export interface SmartChapterSessionRecord {
  id: string;
  chapterId: string;
  sessionNumber: number; // Session #1, #2, #3... (infini)
  angleId: "fundamentals" | "traps_distinctions" | "applied_cases" | "expert_synthesis";
  cardIds: string[];
  requestedCount: number;
  scorePct: number;
  firstTryCount: number;
  partialCount: number;
  weakCount: number;
  completedAt: number;
}

export interface SmartDeckSection {
  id: string;
  index: number;
  title: string; // Grand Chapitre (ex: "I. Généralités", "II. Clinique", "Conclusion")
  subSections: SmartSubSection[]; // Sous-parties internes (ex: "1. Introduction", "2. Intérêt"...)
  content: string; // Texte verbatim COMPLET du Grand Chapitre (toutes ses sous-parties incluses)
  wordCount: number;
  pageStart: number | null;
  pageEnd: number | null;
  status: "locked" | "generated" | "mastered";
  generatedCount: number;
}

const PAGE_MARKER_REGEX = /^---\s*(?:PAGE|Diapositive)\s+(\d+)\s*---$/i;

// Niveau 1 : Grands Chapitres (unités de verrou et de Track)
const MAJOR_CHAPTER_REGEX =
  /^(?:#\s+\S|(?:(?:chapitre|partie|titre|module|th[eè]me|section|unit[eé])\s+(?:[IVXLCDM]+|\d+))\b|[IVXLCDM]{1,5}\s*[.\-–—)]\s+\S|conclusion(?:\s*[:\-–—].*)?$|introduction\s+g[eé]n[eé]rale(?:\s*[:\-–—].*)?$)/i;

// Niveau 2 : Sous-parties internes d'un Grand Chapitre (ne créent PAS de verrou)
const SUB_SECTION_REGEX =
  /^(?:#{2,4}\s+\S|\d{1,2}(?:\.\d{1,2})?\s*[.\-–—)]\s+[A-ZÀ-Ÿ0-9]|[A-Z]\s*[.\-–—)]\s+[A-ZÀ-Ÿ]|[a-z]\)\s+\S)/;

function isMajorChapterHeading(line: string, prevEmpty: boolean, hasRomanChapters: boolean): boolean {
  const trimmed = line.trim();
  if (trimmed.length < 3 || trimmed.length > 120) return false;
  if (PAGE_MARKER_REGEX.test(trimmed)) return false;

  // Évite les fausses détections dans une phrase complète se terminant par un point
  if (trimmed.length > 65 && /[.!?;,]$/.test(trimmed)) return false;

  if (MAJOR_CHAPTER_REGEX.test(trimmed)) {
    return true;
  }

  // Si le document n'a AUCUN chiffre romain ni mot "Chapitre/Partie", les "1. Titre" en début de bloc deviennent Niveau 1
  if (!hasRomanChapters && /^\d{1,2}\s*[.\-–—)]\s+[A-ZÀ-Ÿ]/.test(trimmed) && !/^\d+\.\d+/.test(trimmed)) {
    return true;
  }

  // Titre court entièrement en MAJUSCULES précédé d'une ligne vide (classique sur polycopiés)
  if (!hasRomanChapters && prevEmpty && trimmed.length >= 6 && trimmed.length <= 70) {
    const letters = trimmed.replace(/[^A-Za-zÀ-ÿ]/g, "");
    if (letters.length >= 5 && letters === letters.toUpperCase()) {
      return true;
    }
  }

  return false;
}

function isSubSectionHeading(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length < 4 || trimmed.length > 110) return false;
  if (PAGE_MARKER_REGEX.test(trimmed)) return false;
  if (trimmed.length > 75 && /[.!?;,]$/.test(trimmed)) return false;
  return SUB_SECTION_REGEX.test(trimmed);
}

function cleanTitle(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/^#{1,4}\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length >= 2 ? cleaned.slice(0, 120) : fallback;
}

export function normalizeLessonKey(input: {
  sourceCourseId?: string | null;
  sourceSummaryId?: string | null;
  title: string;
}): string {
  if (input.sourceCourseId) return `course::${input.sourceCourseId}`;
  if (input.sourceSummaryId) return `summary::${input.sourceSummaryId}`;
  const slug = input.title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `lesson::${slug || "cours"}`;
}

export function extractSubSectionsFromChapter(
  chapterLines: string[],
  chapterId: string,
  defaultPage: number | null,
  chapterTitle?: string
): SmartSubSection[] {
  const subs: Array<{ title: string; words: number; pageStart: number | null }> = [];
  let currentPage = defaultPage;
  let activeSub: { title: string; words: number; pageStart: number | null } | null = null;
  const normalizedChapterTitle = chapterTitle ? cleanTitle(chapterTitle, "").toLowerCase() : "";

  for (let i = 0; i < chapterLines.length; i++) {
    const trimmed = chapterLines[i].trim();
    if (!trimmed) continue;

    const pm = trimmed.match(PAGE_MARKER_REGEX);
    if (pm) {
      currentPage = Number(pm[1]);
      continue;
    }

    // Ignore le titre du Grand Chapitre lui-même (même si un en-tête administratif précède)
    if (
      (i === 0 && !normalizedChapterTitle) ||
      (normalizedChapterTitle && cleanTitle(trimmed, "").toLowerCase() === normalizedChapterTitle)
    ) {
      continue;
    }

    if (isSubSectionHeading(trimmed)) {
      if (activeSub) subs.push(activeSub);
      activeSub = {
        title: cleanTitle(trimmed, `Sous-partie ${subs.length + 1}`),
        words: 0,
        pageStart: currentPage,
      };
    } else if (activeSub) {
      activeSub.words += trimmed.split(/\s+/).filter(Boolean).length;
    }
  }
  if (activeSub) subs.push(activeSub);

  return subs.slice(0, 10).map((s, idx) => ({
    id: `${chapterId}-sub-${idx + 1}`,
    title: s.title,
    wordCount: s.words,
    pageStart: s.pageStart,
  }));
}

/**
 * Découpe le cours en Grands Chapitres (I, II, III... Conclusion) servant de verrous.
 * Les sous-parties (1., 2., 3., A., B.) sont rattachées à leur Grand Chapitre parent.
 */
export function buildUniversalCourseSections(
  rawText: string,
  courseTitle: string
): SmartDeckSection[] {
  const text = rawText.replace(/\r\n/g, "\n").trim();
  if (!text) return [];

  const lines = text.split("\n");

  // Détecte si le document utilise explicitement des Grands Chapitres (I., II., Chapitre, Partie, #)
  const majorMatchesCount = lines.filter((l) => MAJOR_CHAPTER_REGEX.test(l.trim())).length;
  const hasExplicitMajorChapters = majorMatchesCount >= 2;

  interface RawChapter {
    title: string;
    lines: string[];
    pageStart: number | null;
    pageEnd: number | null;
  }

  const chapters: RawChapter[] = [];
  let currentPage: number | null = null;
  let current: RawChapter | null = null;
  let prevEmpty = true;

  for (const line of lines) {
    const trimmed = line.trim();
    const pm = trimmed.match(PAGE_MARKER_REGEX);
    if (pm) {
      currentPage = Number(pm[1]);
      if (current) {
        if (current.pageStart === null) current.pageStart = currentPage;
        current.pageEnd = currentPage;
        current.lines.push(line);
      }
      prevEmpty = true;
      continue;
    }

    if (isMajorChapterHeading(trimmed, prevEmpty, hasExplicitMajorChapters)) {
      if (current && current.lines.join("\n").trim().length > 0) {
        chapters.push(current);
      }
      current = {
        title: cleanTitle(trimmed, `Chapitre ${chapters.length + 1}`),
        lines: [line],
        pageStart: currentPage,
        pageEnd: currentPage,
      };
      prevEmpty = false;
      continue;
    }

    if (!current) {
      current = {
        title: "I. Introduction & Généralités",
        lines: [],
        pageStart: currentPage,
        pageEnd: currentPage,
      };
    }
    if (currentPage !== null) {
      if (current.pageStart === null) current.pageStart = currentPage;
      current.pageEnd = currentPage;
    }
    current.lines.push(line);
    prevEmpty = trimmed.length === 0;
  }

  if (current && current.lines.join("\n").trim().length > 0) {
    chapters.push(current);
  }

  // Filtre un éventuel bloc d'en-tête purement administratif (< 50 mots avant le Grand I, ex. nom du prof / faculté)
  const cleanedChapters: RawChapter[] = [];
  for (let i = 0; i < chapters.length; i++) {
    const ch = chapters[i];
    const body = ch.lines.join("\n").trim();
    const words = body.split(/\s+/).filter(Boolean).length;
    const isConclusion = /^conclusion\b/i.test(ch.title);

    if (i === 0 && chapters.length > 1 && words < 50 && ch.title === "I. Introduction & Généralités") {
      chapters[1].lines = [...ch.lines, "", ...chapters[1].lines];
      chapters[1].pageStart = ch.pageStart ?? chapters[1].pageStart;
      continue;
    }

    // Ne fusionne jamais la Conclusion, mais fusionne un faux titre vide (< 40 mots)
    if (!isConclusion && cleanedChapters.length > 0 && words < 40) {
      const prev = cleanedChapters[cleanedChapters.length - 1];
      prev.lines.push("", ...ch.lines);
      prev.pageEnd = ch.pageEnd ?? prev.pageEnd;
      continue;
    }

    cleanedChapters.push(ch);
  }

  // Secours si texte plat sans aucun titre structuré (> 650 mots) : découpe en 3 à 6 grandes parties équilibrées
  let finalChapters = cleanedChapters;
  const totalWords = text.split(/\s+/).filter(Boolean).length;

  if (finalChapters.length <= 1 && totalWords > 650) {
    const paragraphs = text.split(/\n{2,}/).filter((p) => p.trim().length > 0);
    const targetParts = Math.min(6, Math.max(3, Math.ceil(totalWords / 850)));
    const perPart = Math.ceil(paragraphs.length / targetParts);
    finalChapters = [];

    for (let i = 0; i < paragraphs.length; i += perPart) {
      const slice = paragraphs.slice(i, i + perPart).join("\n\n");
      const firstSentence =
        slice
          .replace(/---\s*(?:PAGE|Diapositive)\s+\d+\s*---/gi, "")
          .trim()
          .split(/[.!?:]\s+/)[0]
          ?.slice(0, 72)
          .trim() || `Partie ${finalChapters.length + 1}`;
      const pages = Array.from(
        slice.matchAll(/---\s*(?:PAGE|Diapositive)\s+(\d+)\s*---/gi)
      ).map((m) => Number(m[1]));

      finalChapters.push({
        title: `${["I", "II", "III", "IV", "V", "VI"][finalChapters.length] || finalChapters.length + 1}. ${firstSentence}`,
        lines: [slice],
        pageStart: pages.length > 0 ? Math.min(...pages) : null,
        pageEnd: pages.length > 0 ? Math.max(...pages) : null,
      });
    }
  }

  if (finalChapters.length === 0) {
    return [
      {
        id: "chap-1",
        index: 0,
        title: courseTitle || "I. Leçon complète",
        subSections: [],
        content: text,
        wordCount: totalWords,
        pageStart: 1,
        pageEnd: 1,
        status: "locked",
        generatedCount: 0,
      },
    ];
  }

  return finalChapters.map((ch, idx) => {
    const id = `chap-${idx + 1}`;
    const content = ch.lines.join("\n").trim();
    return {
      id,
      index: idx,
      title: ch.title,
      subSections: extractSubSectionsFromChapter(ch.lines, id, ch.pageStart, ch.title),
      content,
      wordCount: content.split(/\s+/).filter(Boolean).length,
      pageStart: ch.pageStart,
      pageEnd: ch.pageEnd,
      status: "locked",
      generatedCount: 0,
    };
  });
}
