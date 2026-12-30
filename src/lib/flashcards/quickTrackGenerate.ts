// src/lib/flashcards/quickTrackGenerate.ts
// Helpers purs + pipeline de génération inédite infinie par Track (Chapitre / Objectif / Lentille)
// et persistance de la dernière session active.

import { getSavedStudentProfile } from "@/lib/studentProfile";
import {
  loadFullLibraryCourseContent,
  type LibraryCourseItem,
} from "@/lib/flashcards/libraryAdapter";
import {
  analyzeCourseBlueprint,
  loadStudentManualObjectives,
} from "@/lib/flashcards/courseBlueprintEngine";
import { generateAiFlashcards } from "@/lib/flashcards/aiGenerator";
import { upsertFlashcards } from "@/lib/flashcards/store";
import type { RemFlashcardV3 } from "@/lib/flashcards/types";
import {
  ANGLE_META,
  resolveAngleBucket,
  type AngleBucket,
  type LastActiveTrackInfo,
} from "@/components/flashcards/LessonPackLibrary";
import type { QuickGenerateTargetContext } from "@/components/flashcards/QuickGenerateVolumeModal";

const LAST_ACTIVE_TRACK_KEY = "dawjang_flashcards_last_track_v6";

export function loadLastActiveTrack(): LastActiveTrackInfo | null {
  try {
    const raw = localStorage.getItem(LAST_ACTIVE_TRACK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastActiveTrackInfo>;
    if (
      parsed &&
      typeof parsed.lessonTitle === "string" &&
      typeof parsed.trackKey === "string" &&
      typeof parsed.targetTitle === "string" &&
      parsed.angle &&
      parsed.angle in ANGLE_META
    ) {
      return {
        angle: parsed.angle as AngleBucket,
        lessonTitle: parsed.lessonTitle,
        courseId: typeof parsed.courseId === "string" ? parsed.courseId : "",
        subject: typeof parsed.subject === "string" ? parsed.subject : "Général",
        trackKey: parsed.trackKey,
        targetTitle: parsed.targetTitle,
        failedCardIds: Array.isArray(parsed.failedCardIds)
          ? parsed.failedCardIds.filter((x): x is string => typeof x === "string")
          : [],
        updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
      };
    }
  } catch {
    // ignore corrupted storage
  }
  return null;
}

export function saveLastActiveTrack(track: LastActiveTrackInfo | null): void {
  try {
    if (!track) {
      localStorage.removeItem(LAST_ACTIVE_TRACK_KEY);
    } else {
      localStorage.setItem(LAST_ACTIVE_TRACK_KEY, JSON.stringify(track));
    }
  } catch {
    // ignore quota errors
  }
}

export function inferSingleTrackFromCards(pool: RemFlashcardV3[]): LastActiveTrackInfo | null {
  if (pool.length === 0) return null;
  const first = pool[0];
  const firstAngle = resolveAngleBucket(first.originMode);
  const firstTrackKey = first.anchor.trackKey || first.anchor.sectionId || "general";
  const allSameTrack = pool.every(
    (c) =>
      c.lessonTitle === first.lessonTitle &&
      resolveAngleBucket(c.originMode) === firstAngle &&
      (c.anchor.trackKey || c.anchor.sectionId || "general") === firstTrackKey
  );
  if (!allSameTrack) return null;
  return {
    angle: firstAngle,
    lessonTitle: first.lessonTitle,
    courseId: first.courseId,
    subject: first.subject,
    trackKey: firstTrackKey,
    targetTitle: first.anchor.sectionTitle || first.anchor.remPath[0] || first.lessonTitle,
    failedCardIds: pool
      .filter((c) => c.fsrs.lapses > 0 || c.fsrs.phase === "relearning")
      .map((c) => c.id),
    updatedAt: Date.now(),
  };
}

/**
 * Conserve 100 % des nouvelles cartes inédites et intercale les cartes à revoir tous les 3 items.
 */
export function interleaveReinjectedCards(
  newIds: string[],
  failedIds: string[],
  validCardIdSet: Set<string>
): { sessionIds: string[]; reinjected: string[] } {
  const newIdSet = new Set(newIds);
  const reinjected = Array.from(
    new Set(failedIds.filter((id) => validCardIdSet.has(id) && !newIdSet.has(id)))
  );
  const sessionIds = [...newIds];
  reinjected.forEach((fid, idx) => {
    const pos = Math.min(sessionIds.length, (idx + 1) * 3);
    sessionIds.splice(pos, 0, fid);
  });
  return { sessionIds, reinjected };
}

export interface QuickTrackGenerationResult {
  updatedAllCards: RemFlashcardV3[];
  newCards: RemFlashcardV3[];
  sessionIds: string[];
  reinjected: string[];
  nextTrack: LastActiveTrackInfo;
}

export async function executeQuickTrackGeneration(params: {
  target: QuickGenerateTargetContext;
  count: number;
  includeFailedCards: boolean;
  courses: LibraryCourseItem[];
  allCards: RemFlashcardV3[];
  signal?: AbortSignal;
}): Promise<QuickTrackGenerationResult> {
  const { target, count, includeFailedCards, courses, allCards, signal } = params;

  let resolvedCourseId = target.courseId;
  let fullText = resolvedCourseId ? await loadFullLibraryCourseContent(resolvedCourseId) : "";

  if (!fullText || fullText.trim().length < 120) {
    const matchedCourse = courses.find(
      (c) => c.title.trim().toLowerCase() === target.lessonTitle.trim().toLowerCase()
    );
    if (matchedCourse) {
      resolvedCourseId = matchedCourse.id;
      fullText =
        matchedCourse.content && matchedCourse.content.trim().length >= 120
          ? matchedCourse.content
          : await loadFullLibraryCourseContent(matchedCourse.id);
    }
  }

  if (!fullText || fullText.trim().length < 120) {
    throw new Error(
      "Texte source introuvable pour ce cours. Réouvrez ce cours dans Créer pour régénérer dessus."
    );
  }

  const bp = await analyzeCourseBlueprint(fullText, target.lessonTitle);
  let ranges: Array<{ startChar: number; endChar: number }> = [
    { startChar: 0, endChar: fullText.length },
  ];
  let hints: string[] = [];

  if (target.trackKey.startsWith("ch:")) {
    const ch = bp.chapters.find((c) => `ch:${c.id}` === target.trackKey);
    if (ch) {
      ranges = [{ startChar: ch.startChar, endChar: ch.endChar }];
      hints = ch.subtopics;
    }
  } else if (target.trackKey.startsWith("obj:")) {
    const manualObjs = await loadStudentManualObjectives(bp.courseHash);
    const allObjectives = [...manualObjs, ...bp.objectives];
    const obj = allObjectives.find((o) => `obj:${o.id}` === target.trackKey);
    if (obj) {
      ranges = obj.matchedRanges;
      hints = [obj.label];
    }
  } else if (target.trackKey.startsWith("trap:")) {
    const lens = bp.trapLenses.find((t) => `trap:${t.id}` === target.trackKey);
    if (lens) {
      ranges = lens.matchedRanges;
      hints = lens.previews;
    }
  }

  const existingForCourse = allCards.filter(
    (c) =>
      (resolvedCourseId && c.courseId === resolvedCourseId) ||
      c.lessonTitle === target.lessonTitle
  );

  const res = await generateAiFlashcards({
    course: {
      id: resolvedCourseId || target.courseId,
      title: target.lessonTitle,
      subject: target.subject,
      content: fullText,
    },
    mode: target.angle,
    nodeName: ANGLE_META[target.angle].label,
    count,
    existingForCourse,
    generationTargets: [
      {
        trackKey: target.trackKey,
        title: target.targetTitle,
        hints,
        ranges,
        weightPct: 100,
      },
    ],
    interactiveMix: true,
    studyLevel: getSavedStudentProfile().studyLevel,
    persistImmediately: false,
    signal,
  });

  const updatedAllCards = await upsertFlashcards(res.cards, allCards);
  const validIdSet = new Set(updatedAllCards.map((c) => c.id));
  const { sessionIds, reinjected } = interleaveReinjectedCards(
    res.cards.map((c) => c.id),
    includeFailedCards ? target.failedCardIds || [] : [],
    validIdSet
  );

  const nextTrack: LastActiveTrackInfo = {
    angle: target.angle,
    lessonTitle: target.lessonTitle,
    courseId: resolvedCourseId || target.courseId,
    subject: target.subject,
    trackKey: target.trackKey,
    targetTitle: target.targetTitle,
    failedCardIds: reinjected,
    updatedAt: Date.now(),
  };

  return {
    updatedAllCards,
    newCards: res.cards,
    sessionIds,
    reinjected,
    nextTrack,
  };
}
