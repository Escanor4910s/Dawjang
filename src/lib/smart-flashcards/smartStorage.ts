// src/lib/smart-flashcards/smartStorage.ts
// Persistance hybride IndexedDB (isolée par userId) + Supabase RLS (smart_decks / smart_cards / smart_card_progress)

import { del as idbDel, get as idbGet, set as idbSet } from "idb-keyval";
import { supabase } from "@/integrations/supabase/client";
import { untypedTable } from "@/lib/untypedDb";
import {
  normalizeLessonKey,
  type SmartChapterSessionRecord,
  type SmartDeckSection,
} from "./courseOutline";
import { deleteDeckSourceFile } from "./sourceFileStore";
import type {
  SmartCard,
  SmartCardEditablePatch,
  SmartCardProgress,
  SmartDeck,
  SmartDeckSourceFileMeta,
  SmartQuestionModality,
  SmartReviewLogEntry,
  SmartSourceType,
} from "./types";

const IDB_PREFIX = "dawjang_smart_decks_v2::";
const IDB_CHAPTER_SESSIONS_PREFIX = "dawjang_smart_chapter_sessions_v3::";
const IDB_REVIEW_LOGS_PREFIX = "dawjang_smart_review_logs_v1::";
const IDB_REVIEW_LOGS_PENDING_PREFIX = "dawjang_smart_review_logs_pending_v1::";
const MAX_LOCAL_REVIEW_LOGS = 2000;
const LEGACY_STORAGE_KEYS = [
  "dawjang_smart_flashcards_library_v3",
  "dawjang_smart_flashcards_library_v2",
];

function getIdbKey(userId: string): string {
  return `${IDB_PREFIX}${userId}`;
}

function getChapterSessionsIdbKey(userId: string): string {
  return `${IDB_CHAPTER_SESSIONS_PREFIX}${userId}`;
}

function getReviewLogsIdbKey(userId: string): string {
  return `${IDB_REVIEW_LOGS_PREFIX}${userId}`;
}

function getPendingReviewLogsIdbKey(userId: string): string {
  return `${IDB_REVIEW_LOGS_PENDING_PREFIX}${userId}`;
}

export function purgeLegacySmartLocalStorage(): void {
  if (typeof window === "undefined") return;
  try {
    for (const key of LEGACY_STORAGE_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage restriction
  }
}

export async function clearSmartOfflineCache(userId?: string): Promise<void> {
  if (!userId) return;
  try {
    await Promise.all([
      idbDel(getIdbKey(userId)),
      idbDel(getChapterSessionsIdbKey(userId)),
      idbDel(getReviewLogsIdbKey(userId)),
      idbDel(getPendingReviewLogsIdbKey(userId)),
    ]);
  } catch {
    // ignore IndexedDB error
  }
}

async function resolveCurrentUserId(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user?.id ?? null;
  } catch {
    return null;
  }
}

function normalizeStoredDeck(deck: SmartDeck): SmartDeck {
  const sections = Array.isArray(deck.sections)
    ? deck.sections.map((sec) => ({
        ...sec,
        subSections: Array.isArray(sec.subSections) ? sec.subSections : [],
      }))
    : [];
  const excludedPrompts = Array.isArray(deck.excludedPrompts)
    ? deck.excludedPrompts
    : deck.cards.map((c) => c.prompt.trim()).filter(Boolean);
  const lessonKey =
    deck.lessonKey && deck.lessonKey.trim().length > 0
      ? deck.lessonKey
      : normalizeLessonKey({
          sourceCourseId: deck.sourceCourseId,
          sourceSummaryId: deck.sourceSummaryId,
          title: deck.title,
        });
  return {
    ...deck,
    lessonKey,
    sections,
    excludedPrompts,
    sourceFileMeta: deck.sourceFileMeta ?? null,
  };
}

async function readLocalDecks(userId: string): Promise<SmartDeck[]> {
  try {
    const stored = await idbGet<SmartDeck[]>(getIdbKey(userId));
    return Array.isArray(stored) ? stored.map(normalizeStoredDeck) : [];
  } catch {
    return [];
  }
}

async function writeLocalDecks(userId: string, decks: SmartDeck[]): Promise<void> {
  try {
    await idbSet(getIdbKey(userId), decks);
  } catch {
    // ignore quota error
  }
}

function isValidUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}

export function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function mapCardFromRow(row: Record<string, unknown>): SmartCard {
  const deepDive = (row.deep_dive || {}) as SmartCard["deepDive"];
  const shortWhyWrong =
    typeof row.short_why_wrong === "string" && row.short_why_wrong.trim()
      ? row.short_why_wrong.trim()
      : typeof deepDive?.shortWhyWrong === "string" && deepDive.shortWhyWrong.trim()
      ? deepDive.shortWhyWrong.trim()
      : undefined;
  const rawSourceRef = (row.source_ref ?? deepDive?.sourceRef ?? null) as
    | { page?: unknown; quote?: unknown; label?: unknown }
    | null;
  const sourceRef =
    rawSourceRef &&
    typeof rawSourceRef === "object" &&
    Number.isFinite(Number(rawSourceRef.page)) &&
    Number(rawSourceRef.page) >= 1 &&
    typeof rawSourceRef.quote === "string" &&
    rawSourceRef.quote.trim().length > 0
      ? {
          page: Math.floor(Number(rawSourceRef.page)),
          quote: rawSourceRef.quote.trim(),
          ...(typeof rawSourceRef.label === "string" && rawSourceRef.label.trim()
            ? { label: rawSourceRef.label.trim() }
            : {}),
        }
      : null;
  return {
    id: String(row.id),
    deckId: String(row.deck_id),
    sectionId: row.section_id ? String(row.section_id) : null,
    sourceUnitIds: Array.isArray(row.source_unit_ids)
      ? row.source_unit_ids.map(String).filter(Boolean)
      : [],
    position: Number(row.position ?? 0),
    subjectTag: String(row.subject_tag || "UNIVERSITAIRE"),
    courseSection: String(row.course_section || "Section"),
    objectiveTitle: String(row.objective_title || ""),
    remNodeId: row.rem_node_id ? String(row.rem_node_id) : null,
    customTags: Array.isArray(row.custom_tags) ? row.custom_tags.map(String) : [],
    difficulty: (row.difficulty === 1 || row.difficulty === 3 ? row.difficulty : 2) as 1 | 2 | 3,
    prompt: String(row.prompt || ""),
    answer: String(row.answer || ""),
    ...(shortWhyWrong ? { shortWhyWrong } : {}),
    hint: String(row.hint || ""),
    keywords: Array.isArray(row.keywords) ? row.keywords.map(String) : [],
    variants: (row.variants || {}) as SmartCard["variants"],
    mcq: (row.mcq ?? null) as SmartCard["mcq"],
    trueFalse: (row.true_false ?? null) as SmartCard["trueFalse"],
    cloze: (row.cloze ?? null) as SmartCard["cloze"],
    categorize: (row.categorize ?? null) as SmartCard["categorize"],
    matching: (row.matching ?? null) as SmartCard["matching"],
    openCriteria: Array.isArray(row.open_criteria)
      ? (row.open_criteria as SmartCard["openCriteria"])
      : [],
    deepDive,
    ...(sourceRef ? { sourceRef } : {}),
    availableModalities: Array.isArray(row.available_modalities)
      ? (row.available_modalities as SmartQuestionModality[])
      : ["multiple_choice", "word_bank", "true_false", "fill_blank", "open_question", "read_understand"],
    createdAt: row.created_at ? new Date(String(row.created_at)).getTime() : Date.now(),
    updatedAt: row.updated_at ? new Date(String(row.updated_at)).getTime() : Date.now(),
  };
}

function mapProgressFromRow(row: Record<string, unknown>): SmartCardProgress {
  return {
    cardId: String(row.card_id),
    deckId: String(row.deck_id),
    fsrsState: Number(row.fsrs_state ?? 0) as SmartCardProgress["fsrsState"],
    stability: Number(row.stability ?? 0),
    fsrsDifficulty: Number(row.fsrs_difficulty ?? 5),
    elapsedDays: Number(row.elapsed_days ?? 0),
    scheduledDays: Number(row.scheduled_days ?? 0),
    reps: Number(row.reps ?? 0),
    lapses: Number(row.lapses ?? 0),
    dueAt: row.due_at ? new Date(String(row.due_at)).getTime() : Date.now(),
    lastReviewAt: row.last_review_at ? new Date(String(row.last_review_at)).getTime() : null,
    usedModalities: Array.isArray(row.used_modalities)
      ? (row.used_modalities as SmartQuestionModality[])
      : [],
    lastModality: row.last_modality ? (String(row.last_modality) as SmartQuestionModality) : null,
    currentTier: (row.current_tier === 2 || row.current_tier === 3 ? row.current_tier : 1) as 1 | 2 | 3,
    timesCorrect: Number(row.times_correct ?? 0),
    timesFailed: Number(row.times_failed ?? 0),
    updatedAt: row.updated_at ? new Date(String(row.updated_at)).getTime() : Date.now(),
  };
}

export async function loadUserSmartDecks(): Promise<SmartDeck[]> {
  purgeLegacySmartLocalStorage();
  const userId = await resolveCurrentUserId();
  if (!userId) return [];

  const localDecks = await readLocalDecks(userId);

  try {
    const { data: deckRows, error: deckErr } = await untypedTable("smart_decks")
      .select("*")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });

    if (deckErr || !Array.isArray(deckRows) || deckRows.length === 0) {
      return localDecks;
    }

    const deckIds = (deckRows as Array<{ id: string }>).map((d) => d.id);
    const [{ data: cardRows }, { data: progRows }] = await Promise.all([
      untypedTable("smart_cards")
        .select("*")
        .in("deck_id", deckIds)
        .order("position", { ascending: true }),
      untypedTable("smart_card_progress").select("*").in("deck_id", deckIds),
    ]);

    const cardsByDeck = new Map<string, SmartCard[]>();
    for (const row of Array.isArray(cardRows) ? (cardRows as Record<string, unknown>[]) : []) {
      const card = mapCardFromRow(row);
      const list = cardsByDeck.get(card.deckId || "") || [];
      list.push(card);
      cardsByDeck.set(card.deckId || "", list);
    }

    const progressByDeck = new Map<string, Record<string, SmartCardProgress>>();
    for (const row of Array.isArray(progRows) ? (progRows as Record<string, unknown>[]) : []) {
      const prog = mapProgressFromRow(row);
      const map = progressByDeck.get(prog.deckId) || {};
      map[prog.cardId] = prog;
      progressByDeck.set(prog.deckId, map);
    }

    const remoteDecks: SmartDeck[] = (deckRows as Record<string, unknown>[])
      .map((row) => {
        const id = String(row.id);
        const title = String(row.title || "Paquet sans titre");
        const sourceCourseId = row.source_course_id ? String(row.source_course_id) : null;
        const sourceSummaryId = row.source_summary_id ? String(row.source_summary_id) : null;
        const cards = cardsByDeck.get(id) || [];
        const sections = Array.isArray(row.sections) ? (row.sections as SmartDeckSection[]) : [];
        const excludedPrompts = Array.isArray(row.excluded_prompts)
          ? row.excluded_prompts.map(String)
          : cards.map((c) => c.prompt.trim()).filter(Boolean);
        const lessonKey =
          typeof row.lesson_key === "string" && row.lesson_key.trim()
            ? row.lesson_key.trim()
            : normalizeLessonKey({ sourceCourseId, sourceSummaryId, title });
        return {
          id,
          userId,
          lessonKey,
          title,
          subjectTag: String(row.subject_tag || "UNIVERSITAIRE"),
          sourceType: (row.source_type || "text") as SmartSourceType,
          sourceCourseId,
          sourceSummaryId,
          sections,
          excludedPrompts,
          sourceFileMeta: (row.source_file_meta ?? null) as SmartDeckSourceFileMeta | null,
          sessionsCompleted: Number(row.sessions_completed ?? 0),
          averageMastery: Number(row.average_mastery ?? 0),
          lastStudiedAt: row.last_studied_at ? new Date(String(row.last_studied_at)).getTime() : null,
          createdAt: row.created_at ? new Date(String(row.created_at)).getTime() : Date.now(),
          updatedAt: row.updated_at ? new Date(String(row.updated_at)).getTime() : Date.now(),
          cards,
          progress: progressByDeck.get(id) || {},
        };
      })
      .filter((d) => d.cards.length > 0 || d.sections.length > 0);

    const remoteIds = new Set(remoteDecks.map((d) => d.id));
    const offlineOnly = localDecks.filter((d) => !remoteIds.has(d.id));
    const merged = [...offlineOnly, ...remoteDecks].sort((a, b) => b.updatedAt - a.updatedAt);

    await writeLocalDecks(userId, merged);
    return merged;
  } catch (err) {
    console.warn("[smartStorage] Mode hors-ligne actif :", err);
    return localDecks;
  }
}

export async function saveSmartDeck(deck: SmartDeck): Promise<SmartDeck> {
  const userId = await resolveCurrentUserId();
  const deckId = isValidUuid(deck.id) ? deck.id : generateUuid();
  const now = Date.now();

  const normalizedCards: SmartCard[] = deck.cards.map((card, idx) => ({
    ...card,
    id: isValidUuid(card.id) ? card.id : generateUuid(),
    deckId,
    position: idx,
    updatedAt: now,
  }));

  const normalizedDeck: SmartDeck = normalizeStoredDeck({
    ...deck,
    id: deckId,
    userId: userId ?? deck.userId,
    cards: normalizedCards,
    updatedAt: now,
  });

  if (!userId) return normalizedDeck;

  const existing = await readLocalDecks(userId);
  const nextLocal = [normalizedDeck, ...existing.filter((d) => d.id !== deckId)];
  await writeLocalDecks(userId, nextLocal);

  try {
    await untypedTable("smart_decks").upsert({
      id: normalizedDeck.id,
      user_id: userId,
      lesson_key: normalizedDeck.lessonKey,
      title: normalizedDeck.title,
      subject_tag: normalizedDeck.subjectTag,
      source_type: normalizedDeck.sourceType,
      source_course_id: normalizedDeck.sourceCourseId ?? null,
      source_summary_id: normalizedDeck.sourceSummaryId ?? null,
      sections: normalizedDeck.sections,
      excluded_prompts: normalizedDeck.excludedPrompts,
      source_file_meta: normalizedDeck.sourceFileMeta ?? null,
      sessions_completed: normalizedDeck.sessionsCompleted,
      average_mastery: normalizedDeck.averageMastery,
      last_studied_at: normalizedDeck.lastStudiedAt
        ? new Date(normalizedDeck.lastStudiedAt).toISOString()
        : null,
    });

    if (normalizedCards.length > 0) {
      await untypedTable("smart_cards").upsert(
        normalizedCards.map((c) => ({
          id: c.id,
          deck_id: normalizedDeck.id,
          user_id: userId,
          section_id: c.sectionId ?? null,
          source_unit_ids: Array.isArray(c.sourceUnitIds) ? c.sourceUnitIds : [],
          position: c.position,
          subject_tag: c.subjectTag,
          course_section: c.courseSection,
          objective_title: c.objectiveTitle,
          rem_node_id: c.remNodeId ?? null,
          custom_tags: c.customTags,
          difficulty: c.difficulty,
          prompt: c.prompt,
          answer: c.answer,
          hint: c.hint,
          keywords: c.keywords,
          variants: c.variants,
          mcq: c.mcq,
          true_false: c.trueFalse,
          cloze: c.cloze,
          categorize: c.categorize,
          matching: c.matching,
          open_criteria: c.openCriteria,
          deep_dive: {
            ...c.deepDive,
            ...(c.shortWhyWrong ? { shortWhyWrong: c.shortWhyWrong } : {}),
            ...(c.sourceRef ? { sourceRef: c.sourceRef } : {}),
          },
          available_modalities: c.availableModalities,
        }))
      );
    }
  } catch (err) {
    console.warn("[smartStorage] Sync Supabase différée (deck sauvegardé localement) :", err);
  }

  return normalizedDeck;
}

export async function persistCardProgress(
  deckId: string,
  progress: SmartCardProgress
): Promise<void> {
  const userId = await resolveCurrentUserId();
  if (!userId) return;

  const existing = await readLocalDecks(userId);
  const updated = existing.map((d) =>
    d.id === deckId
      ? {
          ...d,
          lastStudiedAt: Date.now(),
          updatedAt: Date.now(),
          progress: { ...d.progress, [progress.cardId]: progress },
        }
      : d
  );
  await writeLocalDecks(userId, updated);

  try {
    await untypedTable("smart_card_progress").upsert({
      card_id: progress.cardId,
      deck_id: deckId,
      user_id: userId,
      fsrs_state: progress.fsrsState,
      stability: progress.stability,
      fsrs_difficulty: progress.fsrsDifficulty,
      elapsed_days: progress.elapsedDays,
      scheduled_days: progress.scheduledDays,
      reps: progress.reps,
      lapses: progress.lapses,
      due_at: new Date(progress.dueAt).toISOString(),
      last_review_at: progress.lastReviewAt
        ? new Date(progress.lastReviewAt).toISOString()
        : null,
      used_modalities: progress.usedModalities,
      last_modality: progress.lastModality,
      current_tier: progress.currentTier,
      times_correct: progress.timesCorrect,
      times_failed: progress.timesFailed,
    });
  } catch (err) {
    console.warn("[smartStorage] Sync progress différée :", err);
  }
}

export async function persistDeckSessionStats(
  deckId: string,
  sessionsCompleted: number,
  averageMastery: number
): Promise<void> {
  const userId = await resolveCurrentUserId();
  if (!userId) return;

  const now = Date.now();
  const existing = await readLocalDecks(userId);
  const updated = existing.map((d) =>
    d.id === deckId
      ? { ...d, sessionsCompleted, averageMastery, lastStudiedAt: now, updatedAt: now }
      : d
  );
  await writeLocalDecks(userId, updated);

  try {
    await untypedTable("smart_decks")
      .update({
        sessions_completed: sessionsCompleted,
        average_mastery: averageMastery,
        last_studied_at: new Date(now).toISOString(),
      })
      .eq("id", deckId)
      .eq("user_id", userId);
  } catch (err) {
    console.warn("[smartStorage] Sync stats session différée :", err);
  }
}

export async function updateCardInline(
  deckId: string,
  cardId: string,
  patch: SmartCardEditablePatch
): Promise<SmartCard | null> {
  const userId = await resolveCurrentUserId();
  if (!userId) return null;

  let updatedCard: SmartCard | null = null;
  const now = Date.now();
  const existing = await readLocalDecks(userId);
  const nextDecks = existing.map((d) => {
    if (d.id !== deckId) return d;
    return {
      ...d,
      updatedAt: now,
      cards: d.cards.map((c) => {
        if (c.id !== cardId) return c;
        updatedCard = {
          ...c,
          prompt: patch.prompt !== undefined ? patch.prompt.trim() : c.prompt,
          answer: patch.answer !== undefined ? patch.answer.trim() : c.answer,
          hint: patch.hint !== undefined ? patch.hint.trim() : c.hint,
          courseSection:
            patch.courseSection !== undefined ? patch.courseSection.trim() : c.courseSection,
          customTags: patch.customTags !== undefined ? patch.customTags : c.customTags,
          deepDive: patch.deepDive ? { ...c.deepDive, ...patch.deepDive } : c.deepDive,
          variants:
            patch.prompt !== undefined
              ? { ...c.variants, level1Prompt: patch.prompt.trim() }
              : c.variants,
          updatedAt: now,
        };
        return updatedCard;
      }),
    };
  });

  await writeLocalDecks(userId, nextDecks);

  if (updatedCard) {
    const cardToSave: SmartCard = updatedCard;
    try {
      await untypedTable("smart_cards")
        .update({
          prompt: cardToSave.prompt,
          answer: cardToSave.answer,
          hint: cardToSave.hint,
          course_section: cardToSave.courseSection,
          custom_tags: cardToSave.customTags,
          deep_dive: cardToSave.deepDive,
          variants: cardToSave.variants,
        })
        .eq("id", cardId)
        .eq("user_id", userId);
    } catch (err) {
      console.warn("[smartStorage] Sync édition inline différée :", err);
    }
  }

  return updatedCard;
}

export async function mergeSectionCardsIntoDeck(params: {
  existingDeck: SmartDeck;
  sectionId: string;
  newCards: SmartCard[];
}): Promise<SmartDeck> {
  const { existingDeck, sectionId, newCards } = params;
  const startPos = existingDeck.cards.length;

  const taggedNewCards: SmartCard[] = newCards.map((c, idx) => ({
    ...c,
    id: isValidUuid(c.id) ? c.id : generateUuid(),
    deckId: existingDeck.id,
    sectionId,
    position: startPos + idx,
  }));

  const mergedCards = [...existingDeck.cards, ...taggedNewCards];
  const nextExcluded = Array.from(
    new Set([
      ...(existingDeck.excludedPrompts || []),
      ...taggedNewCards.map((c) => c.prompt.trim()).filter(Boolean),
    ])
  ).slice(-120);

  const nextSections = (existingDeck.sections || []).map((sec) => {
    if (sec.id !== sectionId) return sec;
    const countForSec = mergedCards.filter((c) => c.sectionId === sectionId).length;
    return {
      ...sec,
      status: "generated" as const,
      generatedCount: countForSec,
    };
  });

  const updatedDeck: SmartDeck = {
    ...existingDeck,
    cards: mergedCards,
    sections: nextSections,
    excludedPrompts: nextExcluded,
    updatedAt: Date.now(),
  };

  return saveSmartDeck(updatedDeck);
}

export async function deleteCardAndRememberExclusion(
  deck: SmartDeck,
  cardId: string
): Promise<SmartDeck> {
  const target = deck.cards.find((c) => c.id === cardId);
  const remainingCards = deck.cards.filter((c) => c.id !== cardId);
  const nextExcluded = target
    ? Array.from(
        new Set([...(deck.excludedPrompts || []), target.prompt.trim()].filter(Boolean))
      ).slice(-120)
    : deck.excludedPrompts || [];

  const nextSections = (deck.sections || []).map((sec) => {
    const count = remainingCards.filter((c) => c.sectionId === sec.id).length;
    return {
      ...sec,
      generatedCount: count,
      status: count === 0 ? ("locked" as const) : sec.status,
    };
  });

  const updatedDeck: SmartDeck = {
    ...deck,
    cards: remainingCards,
    sections: nextSections,
    excludedPrompts: nextExcluded,
    updatedAt: Date.now(),
  };

  try {
    const userId = await resolveCurrentUserId();
    if (userId) {
      await untypedTable("smart_cards").delete().eq("id", cardId).eq("user_id", userId);
    }
  } catch {
    // ignore offline
  }

  return saveSmartDeck(updatedDeck);
}

export async function deleteSmartDeck(deckId: string): Promise<SmartDeck[]> {
  const userId = await resolveCurrentUserId();
  if (!userId) return [];

  const existing = await readLocalDecks(userId);
  const remaining = existing.filter((d) => d.id !== deckId);
  await writeLocalDecks(userId, remaining);
  await deleteDeckSourceFile(userId, deckId);

  try {
    const localSessions = await readLocalChapterSessions(userId);
    if (localSessions[deckId]) {
      delete localSessions[deckId];
      await writeLocalChapterSessions(userId, localSessions);
    }
  } catch {
    // ignore
  }

  try {
    await untypedTable("smart_decks").delete().eq("id", deckId).eq("user_id", userId);
  } catch (err) {
    console.warn("[smartStorage] Suppression Supabase différée :", err);
  }

  return remaining;
}

export async function submitCardReport(params: {
  deckId: string;
  card: SmartCard;
  modality: SmartQuestionModality;
  reason: string;
}): Promise<boolean> {
  const userId = await resolveCurrentUserId();
  if (!userId) return false;

  const cleanReason = params.reason.trim().slice(0, 1000);
  if (cleanReason.length < 3) return false;

  try {
    const { error } = await untypedTable("smart_card_reports").insert({
      user_id: userId,
      deck_id: isValidUuid(params.deckId) ? params.deckId : null,
      card_id: isValidUuid(params.card.id) ? params.card.id : null,
      modality: params.modality,
      reason: cleanReason,
      card_snapshot: {
        prompt: params.card.prompt,
        answer: params.card.answer,
        courseSection: params.card.courseSection,
      },
    });
    return !error;
  } catch (err) {
    console.warn("[smartStorage] Échec enregistrement signalement :", err);
    return false;
  }
}

async function readLocalChapterSessions(
  userId: string
): Promise<Record<string, SmartChapterSessionRecord[]>> {
  try {
    const stored = await idbGet<Record<string, SmartChapterSessionRecord[]>>(
      getChapterSessionsIdbKey(userId)
    );
    return stored && typeof stored === "object" ? stored : {};
  } catch {
    return {};
  }
}

async function writeLocalChapterSessions(
  userId: string,
  map: Record<string, SmartChapterSessionRecord[]>
): Promise<void> {
  try {
    await idbSet(getChapterSessionsIdbKey(userId), map);
  } catch {
    // ignore quota
  }
}

function mapChapterSessionFromRow(row: Record<string, unknown>): {
  deckId: string;
  record: SmartChapterSessionRecord;
} {
  const validAngles = new Set([
    "fundamentals",
    "traps_distinctions",
    "applied_cases",
    "expert_synthesis",
  ]);
  const rawAngle = String(row.angle_id || "fundamentals");
  const angleId = (
    validAngles.has(rawAngle) ? rawAngle : "fundamentals"
  ) as SmartChapterSessionRecord["angleId"];

  return {
    deckId: String(row.deck_id),
    record: {
      id: String(row.id),
      chapterId: String(row.chapter_id || ""),
      sessionNumber: Math.max(1, Number(row.session_number ?? 1)),
      angleId,
      cardIds: Array.isArray(row.card_ids) ? row.card_ids.map(String) : [],
      requestedCount: Math.max(1, Number(row.requested_count ?? 8)),
      scorePct: Math.max(0, Math.min(100, Number(row.score_pct ?? 0))),
      firstTryCount: Math.max(0, Number(row.first_try_count ?? 0)),
      partialCount: Math.max(0, Number(row.partial_count ?? 0)),
      weakCount: Math.max(0, Number(row.weak_count ?? 0)),
      completedAt: row.completed_at
        ? new Date(String(row.completed_at)).getTime()
        : Date.now(),
    },
  };
}

export async function loadChapterSessionsForDecks(
  deckIds: string[]
): Promise<Record<string, SmartChapterSessionRecord[]>> {
  const userId = await resolveCurrentUserId();
  if (!userId) return {};

  const localMap = await readLocalChapterSessions(userId);
  const validDeckIds = deckIds.filter(isValidUuid);
  if (validDeckIds.length === 0) return localMap;

  try {
    const { data, error } = await untypedTable("smart_chapter_sessions")
      .select("*")
      .eq("user_id", userId)
      .in("deck_id", validDeckIds)
      .order("session_number", { ascending: false });

    if (error || !Array.isArray(data)) return localMap;

    const merged: Record<string, SmartChapterSessionRecord[]> = { ...localMap };
    const seenByDeck = new Map<string, Set<string>>();

    for (const [dId, list] of Object.entries(merged)) {
      seenByDeck.set(dId, new Set(list.map((r) => r.id)));
    }

    for (const row of data as Record<string, unknown>[]) {
      const { deckId, record } = mapChapterSessionFromRow(row);
      const seen = seenByDeck.get(deckId) ?? new Set<string>();
      if (!seen.has(record.id)) {
        seen.add(record.id);
        seenByDeck.set(deckId, seen);
        merged[deckId] = [...(merged[deckId] || []), record];
      }
    }

    for (const dId of Object.keys(merged)) {
      merged[dId] = [...merged[dId]].sort((a, b) => b.completedAt - a.completedAt);
    }

    await writeLocalChapterSessions(userId, merged);
    return merged;
  } catch (err) {
    console.warn("[smartStorage] Chargement hors-ligne smart_chapter_sessions :", err);
    return localMap;
  }
}

export async function persistChapterSessionRecord(
  deckId: string,
  record: SmartChapterSessionRecord
): Promise<void> {
  const userId = await resolveCurrentUserId();
  if (!userId) return;

  const safeRecord: SmartChapterSessionRecord = {
    ...record,
    id: isValidUuid(record.id) ? record.id : generateUuid(),
  };

  const localMap = await readLocalChapterSessions(userId);
  const existing = localMap[deckId] || [];
  localMap[deckId] = [safeRecord, ...existing.filter((r) => r.id !== safeRecord.id)];
  await writeLocalChapterSessions(userId, localMap);

  if (!isValidUuid(deckId)) return;

  try {
    await untypedTable("smart_chapter_sessions").upsert({
      id: safeRecord.id,
      deck_id: deckId,
      user_id: userId,
      chapter_id: safeRecord.chapterId,
      session_number: safeRecord.sessionNumber,
      angle_id: safeRecord.angleId,
      card_ids: safeRecord.cardIds.filter(isValidUuid),
      requested_count: safeRecord.requestedCount,
      score_pct: safeRecord.scorePct,
      first_try_count: safeRecord.firstTryCount,
      partial_count: safeRecord.partialCount,
      weak_count: safeRecord.weakCount,
      completed_at: new Date(safeRecord.completedAt).toISOString(),
    });
  } catch (err) {
    console.warn("[smartStorage] Sync smart_chapter_sessions différée :", err);
  }
}

function toReviewLogRow(userId: string, entry: SmartReviewLogEntry) {
  return {
    id: entry.id,
    user_id: userId,
    deck_id: entry.deckId,
    card_id: entry.cardId,
    rating: entry.rating,
    outcome_status: entry.outcomeStatus,
    modality: entry.modality,
    confidence: entry.confidence,
    conviction_error: entry.convictionError,
    response_time_ms: entry.responseTimeMs,
    hint_used: entry.hintUsed,
    was_remediation: entry.wasRemediation,
    stability_before: entry.stabilityBefore,
    stability_after: entry.stabilityAfter,
    scheduled_days: entry.scheduledDays,
    reviewed_at: new Date(entry.reviewedAt).toISOString(),
  };
}

async function enqueuePendingReviewLog(
  userId: string,
  entry: SmartReviewLogEntry
): Promise<void> {
  try {
    const existing =
      (await idbGet<SmartReviewLogEntry[]>(getPendingReviewLogsIdbKey(userId))) || [];
    if (existing.some((e) => e.id === entry.id)) return;
    await idbSet(
      getPendingReviewLogsIdbKey(userId),
      [...existing, entry].slice(-MAX_LOCAL_REVIEW_LOGS)
    );
  } catch {
    // ignore local quota error
  }
}

async function flushPendingReviewLogsQueue(userId: string): Promise<void> {
  try {
    const pending =
      (await idbGet<SmartReviewLogEntry[]>(getPendingReviewLogsIdbKey(userId))) || [];
    if (pending.length === 0) return;

    const valid = pending.filter(
      (e) => isValidUuid(e.deckId) && isValidUuid(e.cardId)
    );
    if (valid.length === 0) {
      await idbSet(getPendingReviewLogsIdbKey(userId), []);
      return;
    }

    const { error } = await untypedTable("smart_review_logs").insert(
      valid.map((e) => toReviewLogRow(userId, e))
    );
    if (!error) {
      await idbSet(getPendingReviewLogsIdbKey(userId), []);
    } else {
      console.warn("[smartStorage] Flush différé smart_review_logs en attente :", error.message);
    }
  } catch {
    // offline : réessaiera au prochain appel
  }
}

export async function appendReviewLog(entry: SmartReviewLogEntry): Promise<void> {
  const userId = await resolveCurrentUserId();
  if (!userId) return;

  const safeMs = Number.isFinite(entry.responseTimeMs)
    ? Math.max(0, Math.min(3_600_000, Math.round(entry.responseTimeMs)))
    : 0;
  const safeEntry: SmartReviewLogEntry = {
    ...entry,
    id: isValidUuid(entry.id) ? entry.id : generateUuid(),
    responseTimeMs: safeMs,
  };

  try {
    const existing =
      (await idbGet<SmartReviewLogEntry[]>(getReviewLogsIdbKey(userId))) || [];
    const next = [...existing, safeEntry].slice(-MAX_LOCAL_REVIEW_LOGS);
    await idbSet(getReviewLogsIdbKey(userId), next);
  } catch {
    // ignore local quota error
  }

  if (!isValidUuid(safeEntry.deckId) || !isValidUuid(safeEntry.cardId)) return;

  try {
    const { error } = await untypedTable("smart_review_logs").insert(
      toReviewLogRow(userId, safeEntry)
    );
    if (error) {
      console.warn("[smartStorage] Échec insert smart_review_logs (mis en file locale) :", error.message);
      await enqueuePendingReviewLog(userId, safeEntry);
      return;
    }
    void flushPendingReviewLogsQueue(userId);
  } catch (err) {
    console.warn("[smartStorage] Sync smart_review_logs différée :", err);
    await enqueuePendingReviewLog(userId, safeEntry);
  }
}

export async function loadRecentReviewLogs(limit = 500): Promise<SmartReviewLogEntry[]> {
  const userId = await resolveCurrentUserId();
  if (!userId) return [];

  void flushPendingReviewLogsQueue(userId);
  try {
    const stored = await idbGet<SmartReviewLogEntry[]>(getReviewLogsIdbKey(userId));
    if (!Array.isArray(stored)) return [];
    return stored.slice(-Math.max(1, limit));
  } catch {
    return [];
  }
}
