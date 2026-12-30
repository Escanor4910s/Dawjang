// src/lib/smart-flashcards/lessonTrackEngine.ts
// Track Hybride 2 passes (déterministe + fallback plan IA ultra-léger) & Source Pins style RemNote

import { getEdgeAccessToken } from "@/lib/edgeAuth";
import {
  buildUniversalCourseSections,
  extractSubSectionsFromChapter,
  type SmartDeckSection,
} from "./courseOutline";
import { normalizeAcademicText } from "./matchingAlgorithms";

const SUPABASE_URL =
  import.meta.env.DEV &&
  typeof window !== "undefined" &&
  window.location?.origin?.startsWith("http")
    ? "/supabase-proxy"
    : import.meta.env.VITE_SUPABASE_URL || "https://vhzdbhdyytvaipkbcsvs.supabase.co";
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "";

export interface CardSourcePin {
  sectionId: string;
  pageNumber: number | null;
  excerpt: string; // Passage verbatim exact du professeur
}

/**
 * Localise automatiquement dans le texte original du professeur le paragraphe
 * le plus pertinent pour une carte (Source Pin 0 crédit, façon RemNote).
 */
export function resolveCardSourcePin(
  cardKeywords: string[],
  cardAnswer: string,
  section: SmartDeckSection | undefined
): CardSourcePin | null {
  if (!section || !section.content) return null;

  const paragraphs = section.content
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter((p) => p.length >= 25);

  if (paragraphs.length === 0) {
    return {
      sectionId: section.id,
      pageNumber: section.pageStart,
      excerpt: section.content.slice(0, 220).trim(),
    };
  }

  const tokens = Array.from(
    new Set(
      [...cardKeywords, ...cardAnswer.split(/\s+/)]
        .map((t) => normalizeAcademicText(t))
        .filter((t) => t.length >= 4)
    )
  ).slice(0, 12);

  let bestPara = paragraphs[0].replace(/---\s*(?:PAGE|Diapositive)\s+\d+\s*---/gi, "").trim();
  let bestScore = -1;
  let currentPage = section.pageStart;
  let bestPage = section.pageStart;

  for (const para of paragraphs) {
    const pageMatch = para.match(/---\s*(?:PAGE|Diapositive)\s+(\d+)\s*---/i);
    if (pageMatch) currentPage = Number(pageMatch[1]);

    const normPara = normalizeAcademicText(para);
    let score = 0;
    for (const tok of tokens) {
      if (normPara.includes(tok)) score += tok.length >= 7 ? 3 : 1;
    }

    if (score > bestScore) {
      bestScore = score;
      bestPara = para.replace(/---\s*(?:PAGE|Diapositive)\s+\d+\s*---/gi, "").trim();
      bestPage = currentPage;
    }
  }

  return {
    sectionId: section.id,
    pageNumber: bestPage,
    excerpt: bestPara.slice(0, 240).trim(),
  };
}

/**
 * Construit le Track de sous-paquets d'une leçon (Passe 1 locale -> Passe 2 IA si cours sans structure).
 */
export async function buildHybridLessonTrack(
  rawText: string,
  courseTitle: string
): Promise<SmartDeckSection[]> {
  const localSections = buildUniversalCourseSections(rawText, courseTitle);
  const wordCount = rawText.trim().split(/\s+/).filter(Boolean).length;

  // Si le parseur local a trouvé un vrai plan multi-sections (ou cours court < 700 mots) -> zéro coût IA
  const hasRealHeadings =
    localSections.length >= 3 &&
    localSections.some((s) => !s.title.startsWith("Partie "));

  if (hasRealHeadings || wordCount < 700) {
    return localSections;
  }

  // Passe 2 : demande uniquement les ancres de titres à l'Edge Function (< 400 tokens)
  try {
    const token = await getEdgeAccessToken();
    if (!token) return localSections;

    const resp = await fetch(`${SUPABASE_URL}/functions/v1/generate-smart-flashcards`, {
      method: "POST",
      credentials: "omit",
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        action: "extract_lesson_track",
        title: courseTitle,
        content: rawText.slice(0, 60_000),
      }),
    });

    if (!resp.ok) return localSections;
    const data = (await resp.json()) as {
      outline?: Array<{ title: string; anchorText: string }>;
    };

    if (!Array.isArray(data.outline) || data.outline.length < 2) {
      return localSections;
    }

    // Reconstruit les sections sur le texte VERBATIM exact du prof grâce aux ancres
    const lowerRaw = rawText.toLowerCase();
    const located = data.outline
      .map((item) => {
        const anchor = String(item.anchorText || "").trim().toLowerCase().slice(0, 45);
        const pos = anchor.length >= 8 ? lowerRaw.indexOf(anchor) : -1;
        return { title: String(item.title || "").trim().slice(0, 110), pos };
      })
      .filter((x) => x.title.length >= 3 && x.pos >= 0)
      .sort((a, b) => a.pos - b.pos);

    if (located.length < 2) return localSections;

    // Déduplique les ancres qui pointent presque au même endroit (< 120 caractères)
    const distinct: Array<{ title: string; pos: number }> = [];
    for (const item of located) {
      if (distinct.length === 0 || item.pos - distinct[distinct.length - 1].pos >= 120) {
        distinct.push(item);
      }
    }
    if (distinct.length < 2) return localSections;

    // Force le premier découpage à 0 pour ne rien perdre de l'introduction
    distinct[0].pos = 0;

    return distinct.map((item, idx) => {
      const endPos = idx + 1 < distinct.length ? distinct[idx + 1].pos : rawText.length;
      const slice = rawText.slice(item.pos, endPos).trim();
      const pages = Array.from(
        slice.matchAll(/---\s*(?:PAGE|Diapositive)\s+(\d+)\s*---/gi)
      ).map((m) => Number(m[1]));

      const chapterId = `chap-${idx + 1}`;
      const pageStart = pages.length > 0 ? Math.min(...pages) : null;
      return {
        id: chapterId,
        index: idx,
        title: item.title,
        subSections: extractSubSectionsFromChapter(
          slice.split("\n"),
          chapterId,
          pageStart,
          item.title
        ),
        content: slice,
        wordCount: slice.split(/\s+/).filter(Boolean).length,
        pageStart,
        pageEnd: pages.length > 0 ? Math.max(...pages) : null,
        status: "locked",
        generatedCount: 0,
      };
    });
  } catch {
    return localSections;
  }
}
