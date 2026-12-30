// src/lib/flashcards/sessionBuilder.ts
// Composition de sessions FSRS-6 :
//   - Mode « srs » (quotidien) : échues les plus fragiles -> nouvelles -> anticipées
//   - Mode « exam_cram » (pré-examen) : haute criticité (importance 5->1) + faible rétention
import { currentRetrievability, createNewSrsState, type Fsrs6State } from "./fsrs";
import type { RemFlashcardV3 } from "./types";

const SESSION_HISTORY_KEY = "dawjang_flashcard_sessions_v3";
const HISTORY_DEPTH = 4;

export type StudySessionMode = "srs" | "exam_cram";

interface SessionRecord {
  ids: string[];
  at: number;
}

type SessionHistory = Record<string, SessionRecord[]>;

function readHistory(): SessionHistory {
  try {
    const raw = localStorage.getItem(SESSION_HISTORY_KEY);
    return raw ? (JSON.parse(raw) as SessionHistory) : {};
  } catch {
    return {};
  }
}

export function recordSession(scopeKey: string, ids: string[]): void {
  const history = readHistory();
  const list = history[scopeKey] || [];
  history[scopeKey] = [{ ids, at: Date.now() }, ...list].slice(0, HISTORY_DEPTH);
  try {
    localStorage.setItem(SESSION_HISTORY_KEY, JSON.stringify(history));
  } catch {
    // ignore storage quota
  }
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  const rand = () => {
    if (typeof crypto !== "undefined" && crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return buf[0] / 2 ** 32;
    }
    return Math.random();
  };
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function fsrsOf(card: RemFlashcardV3): Fsrs6State {
  return card.fsrs ?? createNewSrsState(0);
}

export function isDue(card: RemFlashcardV3, now = Date.now()): boolean {
  const s = fsrsOf(card);
  return s.phase !== "new" && s.dueAt <= now;
}

export function isNew(card: RemFlashcardV3): boolean {
  return fsrsOf(card).phase === "new";
}

export interface ScopeStats {
  total: number;
  due: number;
  fresh: number;
  learning: number;
  mastered: number;
  estimatedMinutes: number;
}

export function computeScopeStats(cards: RemFlashcardV3[], now = Date.now()): ScopeStats {
  let total = 0;
  let due = 0;
  let fresh = 0;
  let learning = 0;
  let mastered = 0;

  for (const c of cards) {
    if (c.deletedAt) continue;
    total++;
    const s = fsrsOf(c);
    if (s.phase === "new") {
      fresh++;
    } else {
      if (s.dueAt <= now) due++;
      if (s.phase === "review" && s.stability >= 21) mastered++;
      else learning++;
    }
  }

  const actionable = due > 0 ? due : Math.min(20, fresh + learning);
  const estimatedMinutes = actionable === 0 ? 0 : Math.max(1, Math.round((actionable * 11) / 60));

  return { total, due, fresh, learning, mastered, estimatedMinutes };
}

/** Entrelace les sections/leçons pour renforcer la discrimination cognitive */
function interleaveBySection(cards: RemFlashcardV3[]): RemFlashcardV3[] {
  const out: RemFlashcardV3[] = [];
  const pool = [...cards];
  while (pool.length > 0) {
    const lastTwo = out.slice(-2).map((c) => `${c.courseId}:${c.anchor.sectionId}`);
    const idx = pool.findIndex((c) => {
      const key = `${c.courseId}:${c.anchor.sectionId}`;
      return !(lastTwo.length === 2 && lastTwo.every((k) => k === key));
    });
    out.push(pool.splice(idx >= 0 ? idx : 0, 1)[0]);
  }
  return out;
}

export interface BuildSessionOptions {
  size: number;
  newLimit?: number;
  now?: number;
  scopeKey: string;
  mode?: StudySessionMode;
}

export function buildStudySession(
  rawPool: RemFlashcardV3[],
  { size, newLimit, now = Date.now(), scopeKey, mode = "srs" }: BuildSessionOptions
): string[] {
  const pool = rawPool.filter((c) => !c.deletedAt);
  if (pool.length === 0) return [];

  const target = Math.min(size, pool.length);
  const history = readHistory()[scopeKey] || [];
  const lastIds = new Set(history[0]?.ids || []);
  const recentIds = new Set(history.flatMap((h) => h.ids));

  let chosen: RemFlashcardV3[] = [];

  if (mode === "exam_cram") {
    const scored = [...pool].sort((a, b) => {
      const scoreOf = (c: RemFlashcardV3) => {
        const ret = isNew(c) ? 0.15 : currentRetrievability(fsrsOf(c), now);
        const qcmBoost = c.kind === "qcm_error" ? 1.4 : 0;
        const trapBoost = c.content.examTrap ? 0.6 : 0;
        const recentPenalty = recentIds.has(c.id) ? -0.9 : 0;
        return c.importance * 1.2 + (1 - ret) * 2.5 + qcmBoost + trapBoost + recentPenalty;
      };
      return scoreOf(b) - scoreOf(a);
    });
    chosen = scored.slice(0, target);
  } else {
    const maxNew = newLimit ?? Math.ceil(target * 0.6);

    const due = pool
      .filter((c) => isDue(c, now))
      .sort((a, b) => currentRetrievability(fsrsOf(a), now) - currentRetrievability(fsrsOf(b), now));

    const fresh = shuffle(pool.filter(isNew)).sort((a, b) => {
      const ra = recentIds.has(a.id) ? 1 : 0;
      const rb = recentIds.has(b.id) ? 1 : 0;
      if (ra !== rb) return ra - rb;
      return b.importance - a.importance;
    });

    const ahead = shuffle(pool.filter((c) => !isNew(c) && !isDue(c, now))).sort((a, b) => {
      const ra = recentIds.has(a.id) ? 1 : 0;
      const rb = recentIds.has(b.id) ? 1 : 0;
      if (ra !== rb) return ra - rb;
      return currentRetrievability(fsrsOf(a), now) - currentRetrievability(fsrsOf(b), now);
    });

    const take = (list: RemFlashcardV3[], limit: number) => {
      for (const c of list) {
        if (chosen.length >= target || limit <= 0) break;
        if (chosen.some((x) => x.id === c.id)) continue;
        chosen.push(c);
        limit--;
      }
    };

    take(due, target);
    take(fresh, maxNew);
    take(ahead, target);
    take(fresh, target);
  }

  const sameSet =
    lastIds.size > 0 && chosen.length === lastIds.size && chosen.every((c) => lastIds.has(c.id));
  if (sameSet && pool.length > chosen.length) {
    const alternatives = shuffle(pool.filter((c) => !lastIds.has(c.id)));
    const swaps = Math.min(alternatives.length, Math.max(1, Math.ceil(chosen.length / 3)));
    const replaceable = shuffle(chosen.filter((c) => !isDue(c, now)));
    for (let i = 0; i < swaps && i < replaceable.length; i++) {
      const idx = chosen.findIndex((c) => c.id === replaceable[i].id);
      if (idx >= 0) chosen[idx] = alternatives[i];
    }
  }

  const previousOrder = history[0]?.ids.join("|");
  let ordered = interleaveBySection(shuffle(chosen));
  for (let attempt = 0; attempt < 8 && ordered.map((c) => c.id).join("|") === previousOrder; attempt++) {
    ordered = interleaveBySection(shuffle(chosen));
  }

  return ordered.map((c) => c.id);
}
