// src/lib/flashcards/store.ts
// Store unifié IndexedDB (idb-keyval) + Sync Supabase v3 (`public.flashcards`).
// Zéro limite 5 Mo localStorage, zéro désynchronisation cloud, soft-delete atomique via RPC.

import { get as idbGet, set as idbSet } from "idb-keyval";
import { supabase } from "@/integrations/supabase/client";
import { untypedRpc, untypedTable } from "@/lib/untypedDb";
import { createNewSrsState, type Fsrs6State } from "./fsrs";
import { computeContentHash, formatLessonTitle } from "./remParser";
import { isGarbledCard, stripMarkdown } from "./text";
import type {
  CardDirection,
  FlashcardOriginMode,
  RemCardKind,
  RemFlashcardV3,
} from "./types";

const LEGACY_V6_KEY = "hippocampus_core_flashcards_v6";
const LEGACY_MIGRATED_FLAG = "dawjang_flashcards_v3_migrated";
const DAY = 86_400_000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const FLASHCARDS_EVENT = "dawjang-flashcards-updated";

function emitCardsUpdated(cards: RemFlashcardV3[]): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(FLASHCARDS_EVENT, { detail: { count: cards.length } }));
}

export function subscribeFlashcardsUpdated(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(FLASHCARDS_EVENT, cb);
  return () => window.removeEventListener(FLASHCARDS_EVENT, cb);
}

interface PendingFlashcardSyncOp {
  id: string;
  op: "upsert" | "soft_delete_ids" | "soft_delete_node" | "soft_delete_lesson";
  cards?: RemFlashcardV3[];
  ids?: string[];
  nodeName?: string;
  lessonTitle?: string;
  createdAt: number;
}

async function resolveUserId(): Promise<string> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.user?.id || "anon";
  } catch {
    return "anon";
  }
}

const idbCardsKey = (uid: string) => `dawjang_flashcards_v3::${uid}`;
const idbQueueKey = (uid: string) => `dawjang_flashcards_sync_queue_v3::${uid}`;

/** Calcule les champs miroirs (compatibilité Paramètres / Gamification / Stats) */
export function withDerivedFields(card: RemFlashcardV3): RemFlashcardV3 {
  const s = card.fsrs;
  const intervalDays = s.lastReviewAt
    ? Math.max(0, Math.round((s.dueAt - s.lastReviewAt) / DAY))
    : 0;
  const status: RemFlashcardV3["status"] =
    s.phase === "new" ? "new" : s.phase === "review" && s.stability >= 21 ? "mastered" : "learning";
  return {
    ...card,
    intervalDays,
    repetitionCount: s.reps,
    status,
  };
}

interface DbFlashcardRow {
  id: string;
  user_id: string;
  course_id: string | null;
  lesson_title?: string | null;
  subject?: string | null;
  node_name?: string | null;
  kind?: string | null;
  origin_mode?: string | null;
  direction?: string | null;
  importance?: number | null;
  question: string;
  answer: string;
  answer_details?: unknown;
  cloze_template?: string | null;
  exam_trap?: string | null;
  qcm_payload?: unknown;
  interactive_payload?: unknown;
  rem_path?: string[] | null;
  section_id?: string | null;
  section_title?: string | null;
  source_summary_id?: string | null;
  source_rem_id?: string | null;
  source_quote?: string | null;
  grounding_score?: number | null;
  content_hash?: string | null;
  generator?: string | null;
  schema_version?: number | null;
  fsrs_state?: Partial<Fsrs6State> | null;
  due_at?: string | null;
  next_review?: string | null;
  interval?: number | null;
  repetitions?: number | null;
  ease_factor?: number | null;
  created_at?: string | null;
  updated_at?: string | null;
  deleted_at?: string | null;
}

function dbRowToCard(row: DbFlashcardRow): RemFlashcardV3 {
  const createdMs = row.created_at ? Date.parse(row.created_at) : Date.now();
  const updatedMs = row.updated_at ? Date.parse(row.updated_at) : createdMs;
  const deletedMs = row.deleted_at ? Date.parse(row.deleted_at) : null;
  const dueMs = row.due_at
    ? Date.parse(row.due_at)
    : row.next_review
    ? Date.parse(row.next_review)
    : createdMs;

  const rawFsrs = row.fsrs_state;
  const fsrs: Fsrs6State =
    rawFsrs && typeof rawFsrs.phase === "string"
      ? {
          phase: rawFsrs.phase,
          stability: Number(rawFsrs.stability) || 0,
          difficulty: Number(rawFsrs.difficulty) || 0,
          dueAt: Number(rawFsrs.dueAt) || dueMs,
          lastReviewAt: rawFsrs.lastReviewAt ?? null,
          reps: Number(rawFsrs.reps) || 0,
          lapses: Number(rawFsrs.lapses) || 0,
          sameDayReps: Number(rawFsrs.sameDayReps) || 0,
          examDeadlineAt: rawFsrs.examDeadlineAt ?? null,
        }
      : {
          phase: (row.repetitions || 0) > 0 ? "review" : "new",
          stability: Math.max(0, Number(row.interval) || 0),
          difficulty: (row.repetitions || 0) > 0 ? 5 : 0,
          dueAt: dueMs,
          lastReviewAt: (row.repetitions || 0) > 0 ? dueMs - Math.max(1, row.interval || 1) * DAY : null,
          reps: Number(row.repetitions) || 0,
          lapses: 0,
          sameDayReps: 0,
          examDeadlineAt: null,
        };

  const rawDetails = Array.isArray(row.answer_details) ? row.answer_details : [];
  const backItems = rawDetails
    .map((item, idx) => {
      if (typeof item === "string") return { id: `item-${idx + 1}`, text: item };
      if (item && typeof item === "object" && "text" in item) {
        const obj = item as {
          id?: string;
          text: unknown;
          subItems?: unknown[];
          missedCount?: number;
        };
        const subItems = Array.isArray(obj.subItems)
          ? obj.subItems.map((s) => String(s || "")).filter(Boolean)
          : undefined;
        return {
          id: obj.id || `item-${idx + 1}`,
          text: String(obj.text || ""),
          ...(subItems && subItems.length > 0 ? { subItems } : {}),
          ...(typeof obj.missedCount === "number" ? { missedCount: obj.missedCount } : {}),
        };
      }
      return null;
    })
    .filter(
      (x): x is { id: string; text: string; subItems?: string[]; missedCount?: number } =>
        Boolean(x && x.text)
    );

  const lessonTitle = formatLessonTitle(row.lesson_title || "Leçon");
  const remPath =
    Array.isArray(row.rem_path) && row.rem_path.length > 0 ? row.rem_path : [lessonTitle];

  return withDerivedFields({
    id: row.id,
    userId: row.user_id,
    courseId: row.course_id || `lesson-${lessonTitle.toLowerCase().replace(/\s+/g, "-")}`,
    lessonTitle,
    subject: row.subject || "Général",
    nodeName: row.node_name || "Points essentiels",
    kind: (row.kind as RemCardKind) || "qa",
    originMode: (row.origin_mode as FlashcardOriginMode) || "relevance",
    direction: (row.direction as CardDirection) || "forward",
    importance: Math.max(1, Math.min(5, Number(row.importance) || 3)) as 1 | 2 | 3 | 4 | 5,
    anchor: {
      remPath,
      sectionId: row.section_id || "sec-1",
      sectionTitle: row.section_title || remPath[0] || lessonTitle,
      trackKey: row.section_id || undefined,
      sourceSummaryId: row.source_summary_id || undefined,
      sourceRemId: row.source_rem_id || undefined,
      sourceQuote: row.source_quote || row.answer,
      groundingScore: typeof row.grounding_score === "number" ? row.grounding_score : undefined,
    },
    content: {
      front: row.question,
      backSummary: row.answer,
      backItems,
      ...(row.cloze_template ? { clozeTemplate: row.cloze_template } : {}),
      ...(row.exam_trap ? { examTrap: row.exam_trap } : {}),
      ...(row.qcm_payload && typeof row.qcm_payload === "object"
        ? { qcm: row.qcm_payload as RemFlashcardV3["content"]["qcm"] }
        : {}),
      ...(row.interactive_payload && typeof row.interactive_payload === "object"
        ? { interactive: row.interactive_payload as RemFlashcardV3["content"]["interactive"] }
        : {}),
    },
    fsrs,
    contentHash: row.content_hash || computeContentHash(remPath, row.question, row.answer),
    generator:
      row.generator === "rem_compiler" ||
      row.generator === "ai_v3" ||
      row.generator === "manual" ||
      row.generator === "qcm"
        ? row.generator
        : "ai_v3",
    schemaVersion: 3,
    createdAt: createdMs,
    updatedAt: updatedMs,
    deletedAt: deletedMs,
    intervalDays: 0,
    repetitionCount: 0,
    status: "new",
  });
}

function cardToDbRow(card: RemFlashcardV3, userId: string): Record<string, unknown> {
  const derived = withDerivedFields(card);
  const dueDate = new Date(derived.fsrs.dueAt || Date.now());
  return {
    id: UUID_RE.test(derived.id) ? derived.id : crypto.randomUUID(),
    user_id: userId,
    course_id: UUID_RE.test(derived.courseId) ? derived.courseId : null,
    lesson_title: derived.lessonTitle,
    subject: derived.subject,
    node_name: derived.nodeName,
    kind: derived.kind,
    origin_mode: derived.originMode,
    direction: derived.direction,
    importance: derived.importance,
    question: derived.content.front,
    answer: derived.content.backSummary,
    answer_details: derived.content.backItems,
    cloze_template: derived.content.clozeTemplate ?? null,
    exam_trap: derived.content.examTrap ?? null,
    qcm_payload: derived.content.qcm ?? null,
    interactive_payload: derived.content.interactive ?? null,
    rem_path: derived.anchor.remPath,
    section_id: derived.anchor.trackKey || derived.anchor.sectionId,
    section_title: derived.anchor.sectionTitle,
    source_summary_id:
      derived.anchor.sourceSummaryId && UUID_RE.test(derived.anchor.sourceSummaryId)
        ? derived.anchor.sourceSummaryId
        : null,
    source_rem_id: derived.anchor.sourceRemId ?? null,
    source_quote: derived.anchor.sourceQuote,
    grounding_score: derived.anchor.groundingScore ?? null,
    content_hash: derived.contentHash,
    generator: derived.generator,
    schema_version: 3,
    fsrs_state: derived.fsrs,
    due_at: dueDate.toISOString(),
    interval: derived.intervalDays,
    repetitions: derived.repetitionCount,
    next_review: dueDate.toISOString().slice(0, 10),
    deleted_at: derived.deletedAt ? new Date(derived.deletedAt).toISOString() : null,
  };
}

function migrateLegacyV6LocalStorage(): RemFlashcardV3[] {
  try {
    if (localStorage.getItem(LEGACY_MIGRATED_FLAG) === "1") return [];
    const raw = localStorage.getItem(LEGACY_V6_KEY);
    if (!raw) {
      localStorage.setItem(LEGACY_MIGRATED_FLAG, "1");
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      localStorage.setItem(LEGACY_MIGRATED_FLAG, "1");
      return [];
    }

    const now = Date.now();
    const migrated: RemFlashcardV3[] = [];

    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      if (String(item.id || "").startsWith("core-default-")) continue;
      if (isGarbledCard(item)) continue;

      const front = stripMarkdown(String(item.question || ""));
      const backSummary = stripMarkdown(String(item.answerSummary || ""));
      if (front.length < 8 || (!backSummary && !Array.isArray(item.qcmPropositions))) continue;

      const lessonTitle = formatLessonTitle(String(item.lessonTitle || "Leçon"));
      const remPath = [lessonTitle, String(item.customNode || "Points essentiels")];
      const legacySrs = item.srs;
      const fsrs: Fsrs6State = legacySrs
        ? {
            phase: legacySrs.phase || "new",
            stability: Number(legacySrs.stability) || 0,
            difficulty: Number(legacySrs.difficulty) || 0,
            dueAt: Number(legacySrs.due) || now,
            lastReviewAt: legacySrs.lastReview ?? null,
            reps: Number(legacySrs.reps) || 0,
            lapses: Number(legacySrs.lapses) || 0,
            sameDayReps: 0,
            examDeadlineAt: null,
          }
        : createNewSrsState(now);

      const isQcm = item.originMode === "qcm_error" && Array.isArray(item.qcmPropositions);
      const backItems = Array.isArray(item.answerDetails)
        ? item.answerDetails
            .map((d: unknown, idx: number) => ({ id: `item-${idx + 1}`, text: stripMarkdown(String(d)) }))
            .filter((x: { text: string }) => x.text.length > 2)
            .slice(0, 5)
        : [];

      migrated.push(
        withDerivedFields({
          id: UUID_RE.test(String(item.id || "")) ? String(item.id) : crypto.randomUUID(),
          courseId: String(item.courseId || `legacy-${lessonTitle}`),
          lessonTitle,
          subject: String(item.subject || "Général"),
          nodeName: String(item.customNode || "Points essentiels"),
          kind: isQcm
            ? "qcm_error"
            : item.format === "definition"
            ? "concept"
            : backItems.length >= 2
            ? "multi_set"
            : "qa",
          originMode:
            item.originMode === "objectives" ||
            item.originMode === "qcm_error" ||
            item.originMode === "manual"
              ? item.originMode
              : "relevance",
          direction: item.format === "definition" ? "bidirectional" : "forward",
          importance: Math.max(1, Math.min(5, Number(item.importance) || 3)) as 1 | 2 | 3 | 4 | 5,
          anchor: {
            remPath,
            sectionId: "legacy",
            sectionTitle: lessonTitle,
            sourceQuote: stripMarkdown(String(item.sourceExcerpt || backSummary)),
          },
          content: {
            front,
            backSummary: backSummary || "Voir les propositions ci-dessous.",
            backItems,
            ...(isQcm
              ? {
                  qcm: {
                    deckId: String(item.courseId || "qcm"),
                    questionId: String(item.id || crypto.randomUUID()),
                    qcmType: item.qcmType === "jumelage" ? "jumelage" : "multiple",
                    propositions: item.qcmPropositions,
                    explanation: String(item.qcmExplanation || backSummary),
                  },
                }
              : {}),
          },
          fsrs,
          contentHash: computeContentHash(remPath, front, backSummary),
          generator: isQcm ? "qcm" : item.generator === "manual" ? "manual" : "ai_v3",
          schemaVersion: 3,
          createdAt: Number(item.createdAt) || now,
          updatedAt: now,
          deletedAt: null,
          intervalDays: 0,
          repetitionCount: 0,
          status: "new",
        })
      );
    }

    localStorage.setItem(LEGACY_MIGRATED_FLAG, "1");
    return migrated;
  } catch {
    return [];
  }
}

async function enqueueSyncOp(uid: string, op: Omit<PendingFlashcardSyncOp, "id" | "createdAt">) {
  const key = idbQueueKey(uid);
  const existing = (await idbGet<PendingFlashcardSyncOp[]>(key).catch(() => [])) || [];
  existing.push({ ...op, id: crypto.randomUUID(), createdAt: Date.now() });
  await idbSet(key, existing.slice(-200)).catch(() => {});
}

export async function flushPendingFlashcardSync(): Promise<void> {
  const uid = await resolveUserId();
  if (uid === "anon") return;

  const key = idbQueueKey(uid);
  const queue = (await idbGet<PendingFlashcardSyncOp[]>(key).catch(() => [])) || [];
  if (queue.length === 0) return;

  const remaining: PendingFlashcardSyncOp[] = [];
  for (const item of queue) {
    try {
      if (item.op === "upsert" && item.cards?.length) {
        const rows = item.cards.map((c) => cardToDbRow(c, uid));
        const { error } = await untypedTable("flashcards").upsert(rows, { onConflict: "id" });
        if (error) throw error;
      } else if (item.op === "soft_delete_ids" && item.ids?.length) {
        const uuids = item.ids.filter((id) => UUID_RE.test(id));
        if (uuids.length > 0) {
          const { error } = await untypedRpc("soft_delete_flashcards_scope", { p_card_ids: uuids });
          if (error) throw error;
        }
      } else if (item.op === "soft_delete_node" && item.nodeName) {
        const { error } = await untypedRpc("soft_delete_flashcards_scope", {
          p_node_name: item.nodeName,
        });
        if (error) throw error;
      } else if (item.op === "soft_delete_lesson" && item.lessonTitle) {
        const { error } = await untypedRpc("soft_delete_flashcards_scope", {
          p_lesson_title: item.lessonTitle,
        });
        if (error) throw error;
      }
    } catch {
      remaining.push(item);
    }
  }

  await idbSet(key, remaining).catch(() => {});
}

/** Charge instantanément depuis IndexedDB (+ migration v6 unique si présente) */
export async function loadLocalFlashcards(): Promise<RemFlashcardV3[]> {
  const uid = await resolveUserId();
  let local = (await idbGet<RemFlashcardV3[]>(idbCardsKey(uid)).catch(() => null)) || [];

  const legacy = migrateLegacyV6LocalStorage();
  if (legacy.length > 0) {
    const existingHashes = new Set(local.map((c) => c.contentHash));
    const additions = legacy.filter((c) => !existingHashes.has(c.contentHash));
    if (additions.length > 0) {
      local = [...additions, ...local];
      await idbSet(idbCardsKey(uid), local).catch(() => {});
      if (uid !== "anon") {
        await enqueueSyncOp(uid, { op: "upsert", cards: additions });
      }
    }
  }

  return local.filter((c) => !c.deletedAt).map(withDerivedFields);
}

/** Synchronisation bidirectionnelle avec Supabase (last-write-wins par updatedAt + respect deleted_at) */
export async function syncFlashcardsWithCloud(): Promise<RemFlashcardV3[]> {
  const uid = await resolveUserId();
  const local = await loadLocalFlashcards();
  if (uid === "anon") return local;

  await flushPendingFlashcardSync();

  try {
    const { data, error } = await untypedTable("flashcards")
      .select("*")
      .eq("user_id", uid)
      .order("updated_at", { ascending: false })
      .limit(2000);

    if (error || !Array.isArray(data)) return local;

    const remoteMap = new Map<string, RemFlashcardV3>();
    for (const row of data as DbFlashcardRow[]) {
      remoteMap.set(row.id, dbRowToCard(row));
    }

    const mergedMap = new Map<string, RemFlashcardV3>();
    const toPush: RemFlashcardV3[] = [];

    for (const card of local) {
      const remote = remoteMap.get(card.id);
      if (!remote) {
        mergedMap.set(card.id, card);
        toPush.push(card);
      } else if (remote.deletedAt && remote.updatedAt >= card.updatedAt) {
        continue;
      } else if (card.updatedAt > remote.updatedAt) {
        mergedMap.set(card.id, card);
        toPush.push(card);
      } else {
        mergedMap.set(remote.id, remote);
      }
    }

    for (const [id, remote] of remoteMap.entries()) {
      if (!mergedMap.has(id) && !remote.deletedAt) {
        mergedMap.set(id, remote);
      }
    }

    const merged = Array.from(mergedMap.values()).sort((a, b) => b.createdAt - a.createdAt);
    await idbSet(idbCardsKey(uid), merged).catch(() => {});

    if (toPush.length > 0) {
      const rows = toPush.map((c) => cardToDbRow(c, uid));
      const { error: upsertErr } = await untypedTable("flashcards").upsert(rows, { onConflict: "id" });
      if (upsertErr) {
        await enqueueSyncOp(uid, { op: "upsert", cards: toPush });
      }
    }

    emitCardsUpdated(merged);
    return merged;
  } catch {
    return local;
  }
}

/** Ajoute ou met à jour une ou plusieurs cartes (optimiste en IndexedDB + upsert cloud) */
export async function upsertFlashcards(
  incoming: RemFlashcardV3[],
  currentList?: RemFlashcardV3[]
): Promise<RemFlashcardV3[]> {
  if (incoming.length === 0) return currentList ?? (await loadLocalFlashcards());
  const uid = await resolveUserId();
  const base = currentList ?? (await loadLocalFlashcards());
  const now = Date.now();

  const normalizedIncoming = incoming.map((c) =>
    withDerivedFields({
      ...c,
      id: UUID_RE.test(c.id) ? c.id : crypto.randomUUID(),
      userId: uid === "anon" ? c.userId : uid,
      updatedAt: now,
    })
  );

  const byId = new Map<string, RemFlashcardV3>(base.map((c) => [c.id, c]));
  for (const card of normalizedIncoming) {
    byId.set(card.id, card);
  }
  const next = Array.from(byId.values())
    .filter((c) => !c.deletedAt)
    .sort((a, b) => b.createdAt - a.createdAt);

  await idbSet(idbCardsKey(uid), next).catch(() => {});
  emitCardsUpdated(next);

  if (uid !== "anon") {
    const rows = normalizedIncoming.map((c) => cardToDbRow(c, uid));
    const { error } = await untypedTable("flashcards").upsert(rows, { onConflict: "id" });
    if (error) {
      await enqueueSyncOp(uid, { op: "upsert", cards: normalizedIncoming });
    }
  }

  return next;
}

/** Soft-delete atomique d'une ou plusieurs cartes */
export async function deleteFlashcardsByIds(
  ids: string[],
  currentList?: RemFlashcardV3[]
): Promise<RemFlashcardV3[]> {
  if (ids.length === 0) return currentList ?? (await loadLocalFlashcards());
  const uid = await resolveUserId();
  const base = currentList ?? (await loadLocalFlashcards());
  const idSet = new Set(ids);
  const next = base.filter((c) => !idSet.has(c.id));

  await idbSet(idbCardsKey(uid), next).catch(() => {});
  emitCardsUpdated(next);

  if (uid !== "anon") {
    const uuids = ids.filter((id) => UUID_RE.test(id));
    if (uuids.length > 0) {
      const { error } = await untypedRpc("soft_delete_flashcards_scope", { p_card_ids: uuids });
      if (error) {
        await enqueueSyncOp(uid, { op: "soft_delete_ids", ids: uuids });
      }
    }
  }
  return next;
}

/** Soft-delete atomique d'un nœud entier */
export async function deleteFlashcardsByNode(
  nodeName: string,
  currentList?: RemFlashcardV3[]
): Promise<RemFlashcardV3[]> {
  const clean = nodeName.trim();
  const uid = await resolveUserId();
  const base = currentList ?? (await loadLocalFlashcards());
  const next = base.filter((c) => c.nodeName.trim().toLowerCase() !== clean.toLowerCase());

  await idbSet(idbCardsKey(uid), next).catch(() => {});
  emitCardsUpdated(next);

  if (uid !== "anon" && clean) {
    const { error } = await untypedRpc("soft_delete_flashcards_scope", { p_node_name: clean });
    if (error) {
      await enqueueSyncOp(uid, { op: "soft_delete_node", nodeName: clean });
    }
  }
  return next;
}

/** Soft-delete atomique d'une leçon entière */
export async function deleteFlashcardsByLesson(
  lessonTitle: string,
  currentList?: RemFlashcardV3[]
): Promise<RemFlashcardV3[]> {
  const clean = lessonTitle.trim();
  const uid = await resolveUserId();
  const base = currentList ?? (await loadLocalFlashcards());
  const next = base.filter((c) => c.lessonTitle.trim().toLowerCase() !== clean.toLowerCase());

  await idbSet(idbCardsKey(uid), next).catch(() => {});
  emitCardsUpdated(next);

  if (uid !== "anon" && clean) {
    const { error } = await untypedRpc("soft_delete_flashcards_scope", {
      p_lesson_title: clean,
    });
    if (error) {
      await enqueueSyncOp(uid, { op: "soft_delete_lesson", lessonTitle: clean });
    }
  }
  return next;
}

/** Applique une date d'examen (mode Exam Deadline) à toutes les cartes d'une leçon */
export async function setLessonExamDeadline(
  lessonTitle: string,
  examDeadlineAt: number | null,
  currentList?: RemFlashcardV3[]
): Promise<RemFlashcardV3[]> {
  const base = currentList ?? (await loadLocalFlashcards());
  const target = base
    .filter((c) => c.lessonTitle === lessonTitle)
    .map((c) => ({
      ...c,
      fsrs: { ...c.fsrs, examDeadlineAt },
    }));
  return upsertFlashcards(target, base);
}
