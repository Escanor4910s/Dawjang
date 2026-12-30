// src/lib/flashcards/courseBlueprintEngine.ts
// Moteur client CourseBlueprintV5 :
//  • Scan unifié mis en cache IndexedDB (chapitres réels + objectifs explicites + radar de pièges)
//  • Déduction 1-clic des objectifs implicites + ancrage des objectifs collés par l'étudiant
//  • Track 100 % dérivé de la banque réelle de flashcards (zéro compteur local désynchronisé)
//  • Mutation active optionnelle des erreurs QCM en Triage / Trous à écrire

import { get as idbGet, set as idbSet } from "idb-keyval";
import { getEdgeAccessToken } from "@/lib/edgeAuth";
import { createNewSrsState } from "./fsrs";
import { formatLessonTitle } from "./remParser";
import { normalizeForKey, stripMarkdown } from "./text";
import type {
  BlueprintChapter,
  BlueprintObjective,
  BlueprintTrapLens,
  CourseBlueprintV5,
  FlashcardSourceCourse,
  RemFlashcardV3,
  TargetTrackProgress,
  TrapLensCategory,
} from "./types";
import type { CourseQcmErrorStatus } from "./qcmErrorMatcher";

const SUPABASE_URL =
  import.meta.env.DEV &&
  typeof window !== "undefined" &&
  window.location?.origin?.startsWith("http")
    ? "/supabase-proxy"
    : import.meta.env.VITE_SUPABASE_URL;

const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "";

const PAGE_MARKER_RE = /^---\s*(?:PAGE|Diapositive)\s+\d+\s*---$/i;
const MAJOR_HEADING_RE =
  /^(?:#\s+\S|(?:(?:chapitre|partie|titre|module|th[eè]me|section|unit[eé])\s+(?:[IVXLCDM]+|\d+))\b|[IVXLCDM]{1,5}\s*[.\-–—)]\s+\S|conclusion(?:\s*[:\-–—].*)?$|introduction\s+g[eé]n[eé]rale(?:\s*[:\-–—].*)?$)/i;
const SUB_HEADING_RE =
  /^(?:#{2,4}\s+\S|\d{1,2}(?:\.\d{1,2})?\s*[.\-–—)]\s+[A-ZÀ-Ÿ0-9]|[A-Z]\s*[.\-–—)]\s+[A-ZÀ-Ÿ])/;

interface LocalChapterSlice {
  sectionTitle: string;
  subtopics: string[];
  text: string;
  startChar: number;
  endChar: number;
  coveragePct: number;
}

function cleanHeading(raw: string, fallback: string): string {
  const cleaned = stripMarkdown(raw).replace(/^#{1,4}\s+/, "").trim();
  return cleaned.length >= 2 ? cleaned.slice(0, 115) : fallback;
}

/**
 * Découpe localement un cours en grands chapitres réels (3 à 8) avec sous-thèmes
 * et détecte honnêtement les objectifs pédagogiques explicites s'il y en a.
 */
export function segmentCourseIntoChapters(
  rawContent: string,
  courseTitle: string
): { segments: LocalChapterSlice[]; objectives: string[] } {
  const text = (rawContent || "").replace(/\r\n?/g, "\n").trim();
  if (!text) return { segments: [], objectives: [] };

  // Extraction stricte des objectifs UNIQUEMENT si un bloc "Objectifs" explicite existe
  const objectives: string[] = [];
  const objBlock = text.match(
    /(?:^|\n)(?:#{1,4}\s*)?objectifs?(?:\s+p[ée]dagogiques?)?\s*:?([\s\S]{15,1800})/i
  );
  if (objBlock?.[1]) {
    for (const rawLine of objBlock[1].split("\n").slice(0, 14)) {
      const line = rawLine.trim();
      if (!line) {
        if (objectives.length >= 2) break;
        continue;
      }
      if (MAJOR_HEADING_RE.test(line) && !/^objectifs?/i.test(line)) break;
      const cleaned = stripMarkdown(
        line.replace(/^\s*(?:[-*•–—]|\d{1,2}\s*[.)]|objectif\s*\d*\s*[:.-]?)\s*/i, "")
      ).trim();
      if (cleaned.length >= 10 && cleaned.length <= 200) {
        objectives.push(cleaned);
      }
      if (objectives.length >= 10) break;
    }
  }

  const lines = text.split("\n");
  const hasExplicitMajor =
    lines.filter((l) => MAJOR_HEADING_RE.test(l.trim())).length >= 2;

  const rawBlocks: Array<{
    title: string;
    isExplicitHeading: boolean;
    subtopics: string[];
    startChar: number;
    endChar: number;
    lines: string[];
  }> = [];

  let cursor = 0;
  let current: {
    title: string;
    isExplicitHeading: boolean;
    subtopics: string[];
    startChar: number;
    lines: string[];
  } | null = null;

  for (const rawLine of lines) {
    const lineLen = rawLine.length + 1;
    const trimmed = rawLine.trim();

    if (!trimmed || PAGE_MARKER_RE.test(trimmed)) {
      if (current) current.lines.push(rawLine);
      cursor += lineLen;
      continue;
    }

    const isNumberedTop =
      !hasExplicitMajor &&
      /^\d{1,2}\s*[.\-–—)]\s+[A-ZÀ-Ÿ]/.test(trimmed) &&
      !/^\d+\.\d+/.test(trimmed);

    const isMajor =
      trimmed.length >= 3 &&
      trimmed.length <= 120 &&
      !(trimmed.length > 65 && /[.!?;,]$/.test(trimmed)) &&
      (MAJOR_HEADING_RE.test(trimmed) || isNumberedTop);

    if (isMajor) {
      if (current && current.lines.join("\n").trim().length >= 60) {
        rawBlocks.push({
          title: current.title,
          isExplicitHeading: current.isExplicitHeading,
          subtopics: current.subtopics,
          startChar: current.startChar,
          endChar: Math.max(current.startChar + 1, cursor),
          lines: current.lines,
        });
      }
      current = {
        title: cleanHeading(trimmed, `Chapitre ${rawBlocks.length + 1}`),
        isExplicitHeading: true,
        subtopics: [],
        startChar: cursor,
        lines: [rawLine],
      };
    } else {
      if (!current) {
        current = {
          title: formatLessonTitle(courseTitle) || "Introduction & Fondamentaux",
          isExplicitHeading: false,
          subtopics: [],
          startChar: cursor,
          lines: [],
        };
      }
      if (
        trimmed.length >= 4 &&
        trimmed.length <= 105 &&
        SUB_HEADING_RE.test(trimmed) &&
        cleanHeading(trimmed, "").toLowerCase() !== current.title.toLowerCase()
      ) {
        const sub = cleanHeading(trimmed, "");
        if (sub && current.subtopics.length < 5 && !current.subtopics.includes(sub)) {
          current.subtopics.push(sub);
        }
      }
      current.lines.push(rawLine);
    }
    cursor += lineLen;
  }

  if (current && current.lines.join("\n").trim().length >= 40) {
    rawBlocks.push({
      title: current.title,
      isExplicitHeading: current.isExplicitHeading,
      subtopics: current.subtopics,
      startChar: current.startChar,
      endChar: text.length,
      lines: current.lines,
    });
  }

  // Fusionne un éventuel bloc d'en-tête administratif/objectifs avant le 1er vrai chapitre (jamais un vrai titre de chapitre)
  const merged = [...rawBlocks];
  if (
    merged.length > 1 &&
    !merged[0].isExplicitHeading &&
    merged[0].lines.join("\n").trim().length < 280
  ) {
    merged[1] = {
      ...merged[1],
      startChar: merged[0].startChar,
      lines: [...merged[0].lines, "", ...merged[1].lines],
    };
    merged.shift();
  }

  // Plafonne proprement à 7 grands chapitres si un support a beaucoup de titres
  while (merged.length > 7) {
    let minIdx = 0;
    let minLen = Infinity;
    for (let i = 0; i < merged.length - 1; i++) {
      const combined = merged[i].endChar - merged[i].startChar + (merged[i + 1].endChar - merged[i + 1].startChar);
      if (combined < minLen) {
        minLen = combined;
        minIdx = i;
      }
    }
    const a = merged[minIdx];
    const b = merged[minIdx + 1];
    merged.splice(minIdx, 2, {
      title: a.title,
      isExplicitHeading: a.isExplicitHeading || b.isExplicitHeading,
      subtopics: Array.from(new Set([...a.subtopics, b.title, ...b.subtopics])).slice(0, 5),
      startChar: a.startChar,
      endChar: b.endChar,
      lines: [...a.lines, "", ...b.lines],
    });
  }

  const totalLen = Math.max(1, text.length);

  // Secours sur texte plat sans titres structurés : 3 à 5 parties équilibrées
  if (merged.length <= 1 && text.length >= 900) {
    const sliceCount = text.length > 4500 ? 4 : Math.max(2, Math.min(4, Math.ceil(text.length / 1500)));
    const sliceLen = Math.ceil(text.length / sliceCount);
    const flat: LocalChapterSlice[] = [];
    let pos = 0;
    for (let i = 0; i < sliceCount && pos < text.length; i++) {
      let end = i === sliceCount - 1 ? text.length : Math.min(text.length, pos + sliceLen);
      if (end < text.length) {
        const nl = text.lastIndexOf("\n\n", end);
        if (nl > pos + sliceLen * 0.5) end = nl;
      }
      const chunk = text.slice(pos, end).trim();
      if (chunk.length > 0) {
        flat.push({
          sectionTitle: `Partie ${i + 1} — ${formatLessonTitle(courseTitle)}`,
          subtopics: [],
          text: chunk,
          startChar: pos,
          endChar: end,
          coveragePct: Math.max(8, Math.round((chunk.length / totalLen) * 100)),
        });
      }
      pos = end;
    }
    return { segments: flat, objectives };
  }

  const segments: LocalChapterSlice[] = merged.map((b, idx) => {
    const body = b.lines.join("\n").trim();
    return {
      sectionTitle: b.title || `Chapitre ${idx + 1}`,
      subtopics: b.subtopics,
      text: body,
      startChar: idx === 0 ? 0 : b.startChar,
      endChar: idx === merged.length - 1 ? text.length : b.endChar,
      coveragePct: Math.max(6, Math.round((body.length / totalLen) * 100)),
    };
  });

  if (segments.length === 0) {
    segments.push({
      sectionTitle: formatLessonTitle(courseTitle) || "Cours complet",
      subtopics: [],
      text,
      startChar: 0,
      endChar: text.length,
      coveragePct: 100,
    });
  }

  return { segments, objectives };
}

export function computeBlueprintCourseHash(title: string, content: string): string {
  const sample = `v5|${title}|${content.length}|${content.slice(0, 600)}|${content.slice(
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

const blueprintCacheKey = (hash: string) => `dawjang_course_blueprint_v5::${hash}`;
const manualObjectivesKey = (hash: string) => `dawjang_manual_objectives_v5::${hash}`;

/** Localise dans le texte intégral les 1 à 2 meilleurs passages répondant à un objectif */
export function matchObjectiveToCourseRanges(
  objectiveLabel: string,
  fullText: string,
  chapters: BlueprintChapter[]
): Array<{ startChar: number; endChar: number }> {
  const len = fullText.length;
  if (len === 0) return [];

  const tokens = Array.from(
    new Set(
      normalizeForKey(objectiveLabel)
        .split(" ")
        .filter((w) => w.length >= 4)
    )
  );
  if (tokens.length === 0 || chapters.length === 0) {
    return [{ startChar: 0, endChar: Math.min(len, 12_000) }];
  }

  const scored = chapters
    .map((ch) => {
      const sliceNorm = normalizeForKey(
        `${ch.title} ${ch.subtopics.join(" ")} ${fullText.slice(
          ch.startChar,
          Math.min(ch.endChar, ch.startChar + 6000)
        )}`
      );
      let hits = 0;
      for (const tok of tokens) {
        if (sliceNorm.includes(tok)) hits++;
      }
      return { ch, hits };
    })
    .sort((a, b) => b.hits - a.hits);

  if (scored[0] && scored[0].hits > 0) {
    const threshold = Math.max(1, Math.ceil(scored[0].hits * 0.55));
    return scored
      .filter((s) => s.hits >= threshold)
      .slice(0, 2)
      .map((s) => ({ startChar: s.ch.startChar, endChar: s.ch.endChar }));
  }

  return [{ startChar: 0, endChar: Math.min(len, 18_000) }];
}

/** Transforme les lignes collées par l'étudiant en objectifs ciblables et ancrés dans le cours */
export function parseStudentManualObjectives(
  rawText: string,
  fullCourseText: string,
  chapters: BlueprintChapter[]
): BlueprintObjective[] {
  const lines = (rawText || "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) =>
      stripMarkdown(l)
        .replace(/^(?:objectif\s*\d*\s*[:.-]?|\d{1,2}\s*[.)-]|[-*•])\s*/i, "")
        .trim()
    )
    .filter((l) => l.length >= 8)
    .slice(0, 12);

  return lines.map((label, idx) => {
    const ranges = matchObjectiveToCourseRanges(label, fullCourseText, chapters);
    const totalChars = ranges.reduce((s, r) => s + Math.max(0, r.endChar - r.startChar), 0);
    const rec = Math.max(3, Math.min(10, Math.round(totalChars / 900) || 4));
    return {
      id: `obj-man-${idx + 1}`,
      index: idx + 1,
      label: label.charAt(0).toUpperCase() + label.slice(1),
      source: "student_manual",
      matchedRanges: ranges,
      minCards: Math.max(2, Math.floor(rec * 0.6)),
      recommendedCards: rec,
      maxRealisticCards: Math.min(14, rec + 4),
    };
  });
}

export async function saveStudentManualObjectives(
  courseHash: string,
  objectives: BlueprintObjective[]
): Promise<void> {
  await idbSet(manualObjectivesKey(courseHash), objectives).catch(() => {});
}

export async function loadStudentManualObjectives(
  courseHash: string
): Promise<BlueprintObjective[]> {
  const saved = await idbGet<BlueprintObjective[]>(manualObjectivesKey(courseHash)).catch(
    () => null
  );
  return Array.isArray(saved) ? saved : [];
}

/** Repli local universel (si hors-ligne ou sans session IA) */
export function buildLocalFallbackBlueprint(
  content: string,
  courseTitle: string,
  courseHash: string
): CourseBlueprintV5 {
  const { segments, objectives: explicitObjs } = segmentCourseIntoChapters(content, courseTitle);
  const totalLen = Math.max(1, content.length);

  const chapters: BlueprintChapter[] = segments.map((seg, idx) => {
    const words = Math.max(60, Math.round(seg.text.length / 6));
    const rec = Math.max(6, Math.min(35, Math.round(words / 95)));
    return {
      id: `chap-${idx + 1}`,
      index: idx + 1,
      title: seg.sectionTitle,
      subtopics: seg.subtopics,
      startChar: seg.startChar,
      endChar: seg.endChar,
      coveragePct: seg.coveragePct,
      minCards: Math.max(4, Math.round(rec * 0.65)),
      recommendedCards: rec,
      maxRealisticCards: Math.min(45, Math.round(rec * 1.4)),
    };
  });

  const objectives: BlueprintObjective[] = explicitObjs.map((label, idx) => {
    const matchedRanges = matchObjectiveToCourseRanges(label, content, chapters);
    return {
      id: `obj-${idx + 1}`,
      index: idx + 1,
      label,
      source: "professor",
      matchedRanges,
      minCards: 2,
      recommendedCards: 4,
      maxRealisticCards: 8,
    };
  });

  // Détection locale des 4 lentilles de friction (uniquement celles réellement présentes)
  const trapChecks: Array<{
    category: TrapLensCategory;
    title: string;
    preferredKind: BlueprintTrapLens["preferredKind"];
    re: RegExp;
  }> = [
    {
      category: "duels",
      title: "Duels & Différentiels (A vs B)",
      preferredKind: "versus_match",
      re: /\b(?:diff[ée]rentiel|contrairement|distinguer|comparaison|versus|vs\.?|oppose|[àa]\s+ne\s+pas\s+confondre)\b/i,
    },
    {
      category: "thresholds",
      title: "Seuils, Chiffres & Valeurs limites",
      preferredKind: "cloze_type",
      re: /(?:[<>≤≥]\s*)?\d+(?:[.,]\d+)?\s*(?:%|°C|(?:mmHg|mg|g\/d?[lL]|mmol|UI|jours|heures|ans|mois)\b)/i,
    },
    {
      category: "exceptions",
      title: "Exceptions, Exclusions & Contre-indications",
      preferredKind: "triage_binary",
      re: /\b(?:contre-indiqu|sauf|exception|jamais|interdit|exclut|[ée]limin|nullit[ée]|d[ée]rogation)\b/i,
    },
    {
      category: "decisions",
      title: "Arbitrages & Décisions critiques",
      preferredKind: "token_builder",
      re: /\b(?:premi[èe]re\s+intention|1re\s+intention|urgence|priorit[ée]|gravit[ée]|conduite\s+[àa]\s+tenir|protocole|algorithme)\b/i,
    },
  ];

  const trapLenses: BlueprintTrapLens[] = [];
  for (const chk of trapChecks) {
    const matchedChapters = chapters.filter((ch) =>
      chk.re.test(content.slice(ch.startChar, ch.endChar))
    );
    if (matchedChapters.length === 0) continue;
    trapLenses.push({
      id: chk.category,
      category: chk.category,
      title: chk.title,
      previews: matchedChapters.slice(0, 3).map((ch) => ch.title),
      preferredKind: chk.preferredKind,
      matchedRanges: matchedChapters.map((ch) => ({
        startChar: ch.startChar,
        endChar: ch.endChar,
      })),
      minCards: Math.min(8, Math.max(4, matchedChapters.length * 2)),
      recommendedCards: Math.min(16, Math.max(6, matchedChapters.length * 3)),
      maxRealisticCards: Math.min(24, Math.max(10, matchedChapters.length * 5)),
    });
  }

  return {
    version: 5,
    courseHash,
    detectedDiscipline: "Général",
    chapters,
    hasExplicitObjectives: objectives.length > 0,
    objectives,
    trapLenses:
      trapLenses.length > 0
        ? trapLenses
        : [
            {
              id: "decisions",
              category: "decisions",
              title: "Points discriminants & Pièges clés",
              previews: chapters.slice(0, 3).map((c) => c.title),
              preferredKind: "triage_binary",
              matchedRanges: [{ startChar: 0, endChar: totalLen }],
              minCards: 6,
              recommendedCards: 10,
              maxRealisticCards: 16,
            },
          ],
    source: "local_fallback",
  };
}

/**
 * Analyse rapide IA unifiée (1 seul appel par version du cours, mis en cache IndexedDB).
 */
export async function analyzeCourseBlueprint(
  content: string,
  courseTitle: string,
  forceRefresh = false
): Promise<CourseBlueprintV5> {
  const hash = computeBlueprintCourseHash(courseTitle, content);
  const key = blueprintCacheKey(hash);

  if (!forceRefresh) {
    const cached = await idbGet<CourseBlueprintV5>(key).catch(() => null);
    if (cached && cached.version === 5 && cached.chapters.length > 0) {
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
          action: "analyze_course_blueprint",
          courseTitle,
          content: content.slice(0, 150_000),
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data?.blueprint?.chapters?.length > 0) {
          const blueprint: CourseBlueprintV5 = {
            ...data.blueprint,
            version: 5,
            courseHash: hash,
            source: "ai_blueprint",
          };
          await idbSet(key, blueprint).catch(() => {});
          return blueprint;
        }
      }
    } catch {
      // Fallback local propre
    }
  }

  const fallback = buildLocalFallbackBlueprint(content, courseTitle, hash);
  await idbSet(key, fallback).catch(() => {});
  return fallback;
}

/**
 * Déduction en 1 clic des objectifs implicites quand un cours n'a pas d'objectifs rédigés par le prof.
 * Tous les objectifs renvoyés sont explicitement marqués `source: "ai_deduced"`.
 */
export async function deduceCourseObjectives(
  content: string,
  courseTitle: string,
  blueprint: CourseBlueprintV5
): Promise<CourseBlueprintV5> {
  const token = await getEdgeAccessToken().catch(() => null);
  let deduced: BlueprintObjective[] = [];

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
          action: "deduce_course_objectives",
          courseTitle,
          content: content.slice(0, 150_000),
          chapters: blueprint.chapters.map((c) => ({
            id: c.id,
            title: c.title,
            startChar: c.startChar,
            endChar: c.endChar,
          })),
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (Array.isArray(data?.objectives) && data.objectives.length > 0) {
          deduced = data.objectives;
        }
      }
    } catch {
      // fallback déterministe ci-dessous
    }
  }

  if (deduced.length === 0) {
    deduced = blueprint.chapters.map((ch, idx) => ({
      id: `obj-ded-${idx + 1}`,
      index: idx + 1,
      label: `Expliquer et maîtriser : ${ch.title}`,
      source: "ai_deduced" as const,
      matchedRanges: [{ startChar: ch.startChar, endChar: ch.endChar }],
      minCards: Math.min(4, ch.minCards),
      recommendedCards: Math.min(8, Math.max(3, Math.round(ch.recommendedCards * 0.5))),
      maxRealisticCards: Math.min(12, ch.maxRealisticCards),
    }));
  }

  const updated: CourseBlueprintV5 = {
    ...blueprint,
    objectives: deduced,
  };
  await idbSet(blueprintCacheKey(blueprint.courseHash), updated).catch(() => {});
  return updated;
}

/**
 * Calcule en temps réel la progression (Track) de chaque cible (chapitre / objectif / lentille)
 * à partir des cartes réellement présentes dans la banque de l'utilisateur.
 * Zéro compteur séparé -> impossible à désynchroniser.
 */
export function computeTrackMapForCourse(
  existingCards: RemFlashcardV3[],
  courseId: string,
  lessonTitle: string,
  targets: Array<{ trackKey: string; recommendedCards: number }>
): Map<string, TargetTrackProgress> {
  const normLesson = normalizeForKey(lessonTitle);
  const courseCards = existingCards.filter(
    (c) =>
      !c.deletedAt &&
      (c.courseId === courseId || normalizeForKey(c.lessonTitle) === normLesson)
  );

  const map = new Map<string, TargetTrackProgress>();
  for (const t of targets) {
    const matching = courseCards.filter(
      (c) => c.anchor.trackKey === t.trackKey || c.anchor.sectionId === t.trackKey
    );
    const createdCount = matching.length;
    const masteredCount = matching.filter((c) => c.status === "mastered").length;
    const rec = Math.max(1, t.recommendedCards);
    const pct = Math.min(100, Math.round((createdCount / rec) * 100));
    const status: TargetTrackProgress["status"] =
      createdCount === 0 ? "untouched" : pct >= 85 ? "covered" : "in_progress";

    map.set(t.trackKey, {
      trackKey: t.trackKey,
      createdCount,
      masteredCount,
      recommendedCount: rec,
      pct,
      status,
    });
  }
  return map;
}

/**
 * Mutation active optionnelle des erreurs QCM en cartes Triage rapide / Trous à écrire
 * (casse la reconnaissance visuelle mécanique de l'énoncé QCM).
 */
export async function mutateQcmErrorsToActiveCards(params: {
  course: FlashcardSourceCourse;
  failedItems: CourseQcmErrorStatus["failedQuestions"];
  nodeName: string;
  signal?: AbortSignal;
}): Promise<RemFlashcardV3[]> {
  const token = await getEdgeAccessToken();
  if (!token) {
    throw new Error("Connectez-vous pour activer la mutation IA des erreurs QCM.");
  }

  const resp = await fetch(`${SUPABASE_URL}/functions/v1/generate-flashcards-openai`, {
    method: "POST",
    signal: params.signal,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      apikey: SUPABASE_ANON_KEY,
      "x-request-id": crypto.randomUUID(),
    },
    body: JSON.stringify({
      action: "mutate_qcm_errors",
      courseId: params.course.id,
      courseTitle: params.course.title,
      subject: params.course.subject || "Général",
      nodeName: params.nodeName,
      errors: params.failedItems.slice(0, 15).map((item) => ({
        questionId: item.question.id,
        question: item.question.question,
        options: item.question.options,
        explanation: item.question.explanation,
      })),
    }),
  });

  const body = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(body?.message || body?.error || `Erreur serveur (${resp.status}).`);
  }

  const now = Date.now();
  const lessonTitle = formatLessonTitle(params.course.title);
  const rawCards = Array.isArray(body?.cards) ? body.cards : [];

  return rawCards.map((c: Record<string, unknown>) => {
    const rawAnchor = (c.anchor && typeof c.anchor === "object"
      ? c.anchor
      : {}) as RemFlashcardV3["anchor"];
    return {
      id: typeof c.id === "string" && c.id ? c.id : crypto.randomUUID(),
      courseId: params.course.id,
      lessonTitle,
      subject: params.course.subject || "Général",
      nodeName: params.nodeName || "Erreurs QCM",
      kind: (c.kind as RemFlashcardV3["kind"]) || "triage_binary",
      originMode: "qcm_error" as const,
      direction: "forward" as const,
      importance: 5 as const,
      anchor: {
        ...rawAnchor,
        remPath: Array.isArray(rawAnchor.remPath) && rawAnchor.remPath.length > 0
          ? rawAnchor.remPath
          : ["Erreurs QCM", "Piège corrigé"],
        sectionId: rawAnchor.sectionId || "qcm:mutated",
        sectionTitle: rawAnchor.sectionTitle || "Remédiation QCM",
        trackKey: rawAnchor.trackKey || rawAnchor.sectionId || "qcm:mutated",
        sourceQuote: rawAnchor.sourceQuote || "",
      },
      content: c.content as RemFlashcardV3["content"],
      fsrs: createNewSrsState(now),
      contentHash: String(c.contentHash || crypto.randomUUID()),
      generator: "ai_v3" as const,
      schemaVersion: 3 as const,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      intervalDays: 0,
      repetitionCount: 0,
      status: "new" as const,
    };
  });
}
