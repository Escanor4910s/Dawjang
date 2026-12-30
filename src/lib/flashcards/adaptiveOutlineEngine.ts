// src/lib/flashcards/adaptiveOutlineEngine.ts
// Orchestrateur de lecture rapide IA + cache IndexedDB + calculateur de budget de flashcards par partie.

import { get as idbGet, set as idbSet } from "idb-keyval";
import { getEdgeAccessToken } from "@/lib/edgeAuth";
import { normalizeForKey, stripMarkdown } from "./text";
import type { AdaptiveCourseOutline, AdaptiveOutlinePart } from "./types";

const SUPABASE_URL =
  import.meta.env.DEV &&
  typeof window !== "undefined" &&
  window.location?.origin?.startsWith("http")
    ? "/supabase-proxy"
    : import.meta.env.VITE_SUPABASE_URL;

const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "";

const OUTLINE_HEADING_RE =
  /^(?:#{1,4}\s+.+|(?:CHAPITRE|PARTIE|SECTION|MODULE|TITRE|OBJECTIFS?(?:\s+P[ÉE]DAGOGIQUES?)?)\b[^\n]{0,110}|(?:[IVX]{1,5}|[A-Z]|\d{1,2}(?:\.\d{1,2})?)\s*[.)-]\s+[A-ZÀ-ÖØ-Þ][^\n]{3,110})/i;

interface RawOutlineSegment {
  sectionTitle: string;
  text: string;
  startChar: number;
  endChar: number;
}

function fastContentHash(title: string, content: string): string {
  const sample = `${title}|${content.length}|${content.slice(0, 600)}|${content.slice(
    Math.floor(content.length / 2),
    Math.floor(content.length / 2) + 400
  )}|${content.slice(-400)}`;
  let hash = 2166136261;
  for (let i = 0; i < sample.length; i++) {
    hash ^= sample.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/** Segmente localement l'intégralité du cours avec offsets exacts + objectifs détectés */
function segmentCourseForOutline(
  rawContent: string,
  courseTitle: string
): { segments: RawOutlineSegment[]; objectives: string[] } {
  const text = (rawContent || "").replace(/\r\n?/g, "\n").trim();
  if (!text) return { segments: [], objectives: [] };

  const objectives: string[] = [];
  const objBlock = text.match(
    /(?:^|\n)(?:#{1,4}\s*)?objectifs?(?:\s+p[ée]dagogiques?)?\s*:?([\s\S]{15,1500})/i
  );
  if (objBlock?.[1]) {
    for (const line of objBlock[1].split("\n").slice(0, 12)) {
      const cleaned = stripMarkdown(line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "")).trim();
      if (cleaned.length >= 10 && cleaned.length <= 180) {
        objectives.push(cleaned);
      } else if (objectives.length >= 2 && line.trim() === "") {
        break;
      }
      if (objectives.length >= 8) break;
    }
  }

  const lines = text.split("\n");
  const segments: RawOutlineSegment[] = [];
  let cursor = 0;
  let currentTitle = stripMarkdown(courseTitle) || "Introduction";
  let currentStart = 0;
  let currentLines: string[] = [];

  for (const rawLine of lines) {
    const lineLen = rawLine.length + 1;
    const trimmed = rawLine.trim();
    const isHeading =
      trimmed.length >= 4 &&
      trimmed.length <= 120 &&
      !/[.!?;]$/.test(trimmed) &&
      OUTLINE_HEADING_RE.test(trimmed);

    const currentBody = currentLines.join("\n").trim();
    if (isHeading && currentBody.length >= 80) {
      segments.push({
        sectionTitle: currentTitle,
        text: currentBody,
        startChar: currentStart,
        endChar: Math.max(currentStart + 1, cursor),
      });
      currentTitle =
        stripMarkdown(trimmed.replace(/^(?:[IVX]{1,5}|\d{1,2}(?:\.\d{1,2})?)\s*[.)-]\s*/, "")) ||
        `Partie ${segments.length + 1}`;
      currentStart = cursor;
      currentLines = [rawLine];
    } else {
      currentLines.push(rawLine);
    }
    cursor += lineLen;
  }

  const tailBody = currentLines.join("\n").trim();
  if (tailBody.length >= 40) {
    segments.push({
      sectionTitle: currentTitle,
      text: tailBody,
      startChar: currentStart,
      endChar: text.length,
    });
  }

  // Si aucune vraie structure de titres n'a été détectée, découpe continu en 4 tranches
  if (segments.length <= 1 && text.length >= 400) {
    const sliceCount = text.length > 3200 ? 4 : Math.max(2, Math.ceil(text.length / 1200));
    const sliceLen = Math.ceil(text.length / sliceCount);
    const fallbackSegs: RawOutlineSegment[] = [];
    let pos = 0;
    for (let i = 0; i < sliceCount && pos < text.length; i++) {
      let end = i === sliceCount - 1 ? text.length : Math.min(text.length, pos + sliceLen);
      if (end < text.length) {
        const nl = text.lastIndexOf("\n\n", end);
        if (nl > pos + sliceLen * 0.5) end = nl;
      }
      const chunk = text.slice(pos, end).trim();
      if (chunk.length > 0) {
        fallbackSegs.push({
          sectionTitle: `Partie ${i + 1}`,
          text: chunk,
          startChar: pos,
          endChar: end,
        });
      }
      pos = end;
    }
    return { segments: fallbackSegs, objectives };
  }

  return { segments, objectives };
}

/** Repli local universel en 4 grands piliers adaptatifs si hors-ligne ou sans session IA */
export function buildUniversalFallbackOutline(
  content: string,
  courseTitle: string
): AdaptiveCourseOutline {
  const { segments, objectives } = segmentCourseForOutline(content, courseTitle);
  const totalLen = Math.max(1, content.length);

  // Classifie automatiquement chaque segment dans l'un des 4 piliers universels
  const pillarMatchers: Array<{
    pillarIndex: 1 | 2 | 3 | 4;
    defaultTitle: string;
    re: RegExp;
  }> = [
    {
      pillarIndex: 1,
      defaultTitle: "Fondamentaux, Définitions & Mécanismes",
      re: /g[ée]n[ée]ralit|d[ée]finition|intro|int[ée]r[êe]t|[ée]pid[ée]mio|physiopath|physiolog|m[ée]canisme|principe|source|fondement|notion|architecture|rappel/i,
    },
    {
      pillarIndex: 2,
      defaultTitle: "Analyse, Signes, Formes & Diagnostic",
      re: /clinique|paraclinique|signe|sympt[ôo]me|forme|s[ée]v[èe]re|simple|diagnostic|positif|n[ée]gatif|diff[ée]rentiel|examen|bilan|condition|qualification|crit[èe]re|propri[ée]t[ée]|classification/i,
    },
    {
      pillarIndex: 3,
      defaultTitle: "Évolution, Complications, Limites & Risques",
      re: /[ée]volution|complication|pronostic|risque|sanction|nullit[ée]|exception|limite|contentieux|erreur|pi[èe]ge|grave|urgence/i,
    },
    {
      pillarIndex: 4,
      defaultTitle: "Traitement, Conduite à tenir & Applications",
      re: /traitement|th[ée]rapeutique|prise\s+en\s+charge|conduite|surveillance|pr[ée]vention|proc[ée]dure|recours|algorithme|application|pratique|solution|conclusion/i,
    },
  ];

  const buckets = new Map<
    1 | 2 | 3 | 4,
    { title: string; subtopics: string[]; startChar: number; endChar: number; chars: number }
  >();

  segments.forEach((seg, idx) => {
    const probe = `${seg.sectionTitle} ${seg.text.slice(0, 450)}`;
    const matched = pillarMatchers.find((pm) => pm.re.test(probe));
    // Fallback positionnel si aucun mot-clé explicite : répartit 0-25% -> P1, 25-60% -> P2, 60-80% -> P3, 80-100% -> P4
    const ratio = idx / Math.max(1, segments.length);
    const pillar: 1 | 2 | 3 | 4 = matched
      ? matched.pillarIndex
      : ratio < 0.25
      ? 1
      : ratio < 0.6
      ? 2
      : ratio < 0.8
      ? 3
      : 4;

    const existing = buckets.get(pillar);
    if (existing) {
      existing.subtopics.push(seg.sectionTitle);
      existing.startChar = Math.min(existing.startChar, seg.startChar);
      existing.endChar = Math.max(existing.endChar, seg.endChar);
      existing.chars += seg.text.length;
    } else {
      const def = pillarMatchers.find((pm) => pm.pillarIndex === pillar)!;
      buckets.set(pillar, {
        title: def.defaultTitle,
        subtopics: [seg.sectionTitle],
        startChar: seg.startChar,
        endChar: seg.endChar,
        chars: seg.text.length,
      });
    }
  });

  const orderedPillars = ([1, 2, 3, 4] as const).filter((p) => buckets.has(p));
  const parts: AdaptiveOutlinePart[] = orderedPillars.map((pIdx, i) => {
    const b = buckets.get(pIdx)!;
    const words = Math.max(60, Math.round(b.chars / 6));
    // Densité réaliste : Pilier 1 (bases) plus compact, Pilier 2 (analyse/diagnostic) plus riche
    const densityFactor = pIdx === 2 ? 1.25 : pIdx === 4 ? 1.1 : 0.9;
    const recommended = Math.max(8, Math.min(40, Math.round((words / 110) * densityFactor)));
    const minCards = Math.max(6, Math.round(recommended * 0.65));
    const maxCards = Math.min(50, Math.round(recommended * 1.4));

    return {
      partId: `part-${i + 1}`,
      pillarIndex: pIdx,
      title: b.title,
      subtopics: Array.from(new Set(b.subtopics)).slice(0, 6),
      startChar: b.startChar,
      endChar: b.endChar,
      coveragePct: Math.max(8, Math.round((b.chars / totalLen) * 100)),
      minCards,
      recommendedCards: recommended,
      maxCards,
    };
  });

  return {
    detectedDiscipline: "Général",
    objectives,
    parts,
    totalRecommendedCards: parts.reduce((s, p) => s + p.recommendedCards, 0),
    source: "universal_heuristic",
  };
}

/**
 * Analyse rapide IA avec cache persistant IndexedDB (1 seul appel par cours).
 * Bascule proprement sur le découpage universel 4 piliers si hors-ligne.
 */
export async function analyzeAdaptiveCourseOutline(
  content: string,
  courseTitle: string,
  forceRefresh = false
): Promise<AdaptiveCourseOutline> {
  const hash = fastContentHash(courseTitle, content);
  const cacheKey = `dawjang_course_outline_v4::${hash}`;

  if (!forceRefresh) {
    const cached = await idbGet<AdaptiveCourseOutline>(cacheKey).catch(() => null);
    if (cached && Array.isArray(cached.parts) && cached.parts.length > 0) {
      return cached;
    }
  }

  const token = await getEdgeAccessToken().catch(() => null);
  if (token && SUPABASE_URL && SUPABASE_ANON_KEY) {
    try {
      const resp = await fetch(`${SUPABASE_URL}/functions/v1/generate-flashcards-openai`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          apikey: SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({
          action: "analyze_course_outline",
          courseTitle,
          content: content.slice(0, 150_000),
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data?.outline?.parts?.length >= 2) {
          await idbSet(cacheKey, data.outline).catch(() => {});
          return data.outline as AdaptiveCourseOutline;
        }
      }
    } catch {
      // Fallback silencieux sur l'heuristique 4 piliers
    }
  }

  const fallback = buildUniversalFallbackOutline(content, courseTitle);
  await idbSet(cacheKey, fallback).catch(() => {});
  return fallback;
}

/** Calcule le budget conseillé (min / recommandé) pour la sélection courante de parties */
export function computeSelectionCardBudget(
  allParts: AdaptiveOutlinePart[],
  selectedPartIds: string[]
): { min: number; recommended: number; max: number; isFullCourse: boolean } {
  const active =
    selectedPartIds.length === 0
      ? allParts
      : allParts.filter((p) => selectedPartIds.includes(p.partId));
  if (active.length === 0) {
    return { min: 8, recommended: 12, max: 30, isFullCourse: true };
  }
  const min = Math.min(40, active.reduce((s, p) => s + p.minCards, 0));
  const recommended = Math.min(45, active.reduce((s, p) => s + p.recommendedCards, 0));
  const max = Math.min(60, active.reduce((s, p) => s + p.maxCards, 0));
  return {
    min: Math.max(8, min),
    recommended: Math.max(8, recommended),
    max: Math.max(recommended, max),
    isFullCourse: selectedPartIds.length === 0 || selectedPartIds.length === allParts.length,
  };
}

/** Retourne des sous-étiquettes orientées par l'angle pédagogique sans jamais casser la couverture 100 % */
export function angleHintForPart(
  part: AdaptiveOutlinePart,
  angle: "objectives" | "relevance" | "annales",
  objectives: string[]
): string {
  if (angle === "objectives" && objectives.length > 0) {
    const partWords = new Set(
      normalizeForKey(`${part.title} ${part.subtopics.join(" ")}`)
        .split(" ")
        .filter((w) => w.length >= 4)
    );
    const matched = objectives.find((obj) =>
      normalizeForKey(obj)
        .split(" ")
        .some((w) => w.length >= 4 && partWords.has(w))
    );
    if (matched) return `Objectif : ${matched}`;
  }
  if (angle === "annales") {
    const map: Record<number, string> = {
      1: "Confusions de définitions, mécanismes inversés & faux principes",
      2: "Diagnostics différentiels (A vs B), signes pathognomoniques & exclusions",
      3: "Signes de gravité cachés, complications piégeuses & exceptions",
      4: "Contre-indications absolues, 1re intention vs 2e intention & seuils",
    };
    return map[part.pillarIndex] || "Pièges & décisions critiques";
  }
  return part.subtopics.join(" · ");
}
