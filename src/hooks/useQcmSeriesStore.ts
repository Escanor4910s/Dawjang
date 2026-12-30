import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  CognitiveErrorCause,
  OptionLetter,
  QuizQuestion,
  QuizSeriesSession,
  UserQuestionAnswerState,
} from "@/types/quiz";
import {
  computeQuestionFingerprint,
  computeQrmDiscordanceScore,
  getDueFsrs6QcmCards,
  loadFsrs6QcmQueue,
  recordQcmFsrs6Outcome,
  saveFsrs6QcmQueue,
  updateQcmFsrs6ErrorCauseMetadata,
  type QcmFsrs6Card,
} from "@/lib/qcmPedagogyEngine";
import {
  createUuid,
  getEffectiveCorrectLetters,
  getEffectivePickedLetters,
  isMultiSelectArchetype,
  isValidUuid,
  formatMinuteTimestamp,
  loadCustomQcmFolders,
  normalizeFolderKey,
  resolveCaseInitialVignette,
  saveCustomQcmFolders,
  shuffleQuestionOptionsSafely,
} from "@/lib/qcmConstructeurHelpers";
import { supabase } from "@/integrations/supabase/client";
import { notify } from "@/lib/notificationHub";
import { recordStudyAction } from "@/hooks/useGamification";
import { setExamSilentMode } from "@/lib/dragonEventBus";

export interface QcmGamificationOutcome {
  shouldReward: boolean;
  effectiveCorrect: boolean;
  partialCredit: boolean;
  resetCombo: boolean;
  nextRewardedIds: string[];
}

/**
 * Règle pure anti-farming & barème QRM nuancé pour le Constructeur QCM (/qcm) :
 * - Bloque tout double octroi XP/combo si la question est déjà dans rewardedQuestionIds (Réessayer / Refaire à zéro).
 * - Reste silencieuse par question en examMode (déléguée à la validation globale de finishActiveSeries).
 * - Gère le crédit partiel QRM (0 < discordanceScore < 1) sans casser le combo tant que discordanceScore >= 0.5.
 */
export function evaluateQcmGamificationOutcome(params: {
  questionId: string;
  rewardedQuestionIds: string[];
  isCorrect: boolean;
  discordanceScore?: number;
  examMode: boolean;
}): QcmGamificationOutcome {
  const { questionId, rewardedQuestionIds, isCorrect, discordanceScore, examMode } = params;
  if (examMode || rewardedQuestionIds.includes(questionId)) {
    return {
      shouldReward: false,
      effectiveCorrect: isCorrect,
      partialCredit: false,
      resetCombo: false,
      nextRewardedIds: rewardedQuestionIds,
    };
  }

  const nextRewardedIds = [...rewardedQuestionIds, questionId];
  const isPartial =
    !isCorrect &&
    typeof discordanceScore === "number" &&
    discordanceScore > 0 &&
    discordanceScore < 1;

  if (isPartial) {
    const keepCombo = discordanceScore >= 0.5;
    return {
      shouldReward: true,
      effectiveCorrect: keepCombo,
      partialCredit: true,
      resetCombo: !keepCombo,
      nextRewardedIds,
    };
  }

  return {
    shouldReward: true,
    effectiveCorrect: isCorrect,
    partialCredit: false,
    resetCombo: !isCorrect,
    nextRewardedIds,
  };
}

const STORAGE_SERIES_KEY = "dawjang_qcm_series_v2";
const SESSION_STATE_KEY = "dawjang_qcm_active_session_v4";

export interface ActivePassationSessionSnapshot {
  activeSeriesId: string;
  examMode: boolean;
  examEndAt: number | null;
  focusedQuestionIndex: number;
  struckOptions: Record<string, Record<string, boolean>>;
  revealedHints: Record<string, boolean>;
  passationLayout: "focused" | "list";
}

function loadSessionSnapshot(): Partial<ActivePassationSessionSnapshot> {
  if (typeof sessionStorage === "undefined") return {};
  try {
    const raw = sessionStorage.getItem(SESSION_STATE_KEY);
    return raw ? (JSON.parse(raw) as Partial<ActivePassationSessionSnapshot>) : {};
  } catch {
    return {};
  }
}

export function useQcmSeriesStore() {
  const [seriesList, setSeriesList] = useState<QuizSeriesSession[]>(() => {
    if (typeof localStorage === "undefined") return [];
    try {
      const saved = localStorage.getItem(STORAGE_SERIES_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          // Migre automatiquement les anciens IDs locaux non-UUID ("series_...", "fsrs_daily_review", "missed_...") vers de vrais UUID
          return (parsed as QuizSeriesSession[]).map((s) =>
            isValidUuid(s?.id) ? s : { ...s, id: createUuid() }
          );
        }
      }
    } catch {
      // ignore corrupted storage
    }
    return [];
  });

  const initialSnap = useMemo(() => loadSessionSnapshot(), []);

  const [activeSeriesId, setActiveSeriesId] = useState<string>(
    () => initialSnap.activeSeriesId || ""
  );
  const [examMode, setExamMode] = useState<boolean>(() => Boolean(initialSnap.examMode));
  const [examEndAt, setExamEndAt] = useState<number | null>(() =>
    typeof initialSnap.examEndAt === "number" ? initialSnap.examEndAt : null
  );
  const [examSecondsLeft, setExamSecondsLeft] = useState<number | null>(() => {
    if (typeof initialSnap.examEndAt === "number") {
      return Math.max(0, Math.round((initialSnap.examEndAt - Date.now()) / 1000));
    }
    return null;
  });
  const [focusedQuestionIndex, setFocusedQuestionIndex] = useState<number>(
    () => Number(initialSnap.focusedQuestionIndex) || 0
  );
  const [struckOptions, setStruckOptions] = useState<Record<string, Record<string, boolean>>>(
    () => initialSnap.struckOptions || {}
  );
  const [revealedHints, setRevealedHints] = useState<Record<string, boolean>>(
    () => initialSnap.revealedHints || {}
  );
  const [passationLayout, setPassationLayout] = useState<"focused" | "list">(
    () => (initialSnap.passationLayout === "list" ? "list" : "focused")
  );
  const [showDebrief, setShowDebrief] = useState<boolean>(false);
  const [debriefSeriesId, setDebriefSeriesId] = useState<string | null>(null);
  const [resetNonce, setResetNonce] = useState<number>(0);
  const [customFolders, setCustomFolders] = useState<string[]>(() => loadCustomQcmFolders());
  const [isHydratingCloud, setIsHydratingCloud] = useState<boolean>(false);

  const [fsrsQueue, setFsrsQueue] = useState<QcmFsrs6Card[]>(() => loadFsrs6QcmQueue());
  const dueFsrsCards = useMemo(() => getDueFsrs6QcmCards(fsrsQueue), [fsrsQueue]);

  // Keep a ref to latest seriesList so async callbacks never read stale closures
  const seriesListRef = useRef(seriesList);
  seriesListRef.current = seriesList;

  const activeSeries = useMemo(
    () => (activeSeriesId ? seriesList.find((s) => s.id === activeSeriesId) || null : null),
    [seriesList, activeSeriesId]
  );

  const debriefSeries = useMemo(
    () => (debriefSeriesId ? seriesList.find((s) => s.id === debriefSeriesId) || null : null),
    [seriesList, debriefSeriesId]
  );

  // Debounced localStorage persistence (prevents main-thread jank on every option click)
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_SERIES_KEY, JSON.stringify(seriesList.slice(0, 60)));
      } catch {
        // QuotaExceededError — keep in-memory state intact
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [seriesList]);

  // Persist active passation / timer state in sessionStorage so refresh NEVER loses timed exam
  useEffect(() => {
    if (typeof sessionStorage === "undefined") return;
    try {
      const snap: ActivePassationSessionSnapshot = {
        activeSeriesId,
        examMode,
        examEndAt,
        focusedQuestionIndex,
        struckOptions,
        revealedHints,
        passationLayout,
      };
      sessionStorage.setItem(SESSION_STATE_KEY, JSON.stringify(snap));
    } catch {
      // ignore
    }
  }, [activeSeriesId, examMode, examEndAt, focusedQuestionIndex, struckOptions, revealedHints, passationLayout]);

  // Hydrate series + FSRS queue from Supabase on mount (preserving ALL metadata fields!)
  useEffect(() => {
    let cancelled = false;
    const hydrate = async () => {
      setIsHydratingCloud(true);
      try {
        const { data: authData } = await supabase.auth.getUser();
        if (!authData?.user || cancelled) return;

        const { data, error } = await supabase.functions.invoke("qcm-session", {
          body: { action: "list" },
        });
        if (!cancelled && !error && Array.isArray(data)) {
          const cloudSeries: QuizSeriesSession[] = data
            .map((row: Record<string, unknown>, idx: number) => {
              const payload = (row.quiz || {}) as Partial<QuizSeriesSession>;
              const questions = Array.isArray(payload.questions)
                ? (payload.questions as QuizQuestion[])
                : [];
              if (questions.length === 0) return null;
              return {
                id: String(row.id || payload.id || `cloud_${idx}`),
                courseRootTitle: String(payload.courseRootTitle || row.subject || row.title || "Médecine"),
                seriesNumber: Number(payload.seriesNumber || idx + 1),
                displayTitle: String(payload.displayTitle || row.title || `Série ${idx + 1}`),
                createdAt: String(payload.createdAt || row.created_at || formatMinuteTimestamp()),
                archetypes: Array.isArray(payload.archetypes) ? payload.archetypes : ["election"],
                cognitiveTier: payload.cognitiveTier || "mecanismes",
                questions,
                userAnswers: payload.userAnswers || {},
                examTimeLimitSec: payload.examTimeLimitSec ?? null,
                isFacultyExamPreset: Boolean(payload.isFacultyExamPreset),
                isCompetitionLevel: Boolean(payload.isCompetitionLevel),
                trainingChapterIndex:
                  typeof payload.trainingChapterIndex === "number"
                    ? payload.trainingChapterIndex
                    : undefined,
                trainingTotalChapters:
                  typeof payload.trainingTotalChapters === "number"
                    ? payload.trainingTotalChapters
                    : undefined,
                isFsrsReviewSession: Boolean(payload.isFsrsReviewSession),
                trainingSourceCourseId: payload.trainingSourceCourseId,
                chapterTitle: payload.chapterTitle,
                folderName: typeof payload.folderName === "string" ? payload.folderName : undefined,
                resetAt: typeof payload.resetAt === "number" ? payload.resetAt : undefined,
                // Préservation des métadonnées Track QCM v3 (multi-appareils & hors-cache local)
                trackId: payload.trackId,
                trackSessionId: payload.trackSessionId,
                cycleNumber:
                  typeof payload.cycleNumber === "number" ? payload.cycleNumber : undefined,
                sessionNumber:
                  typeof payload.sessionNumber === "number" ? payload.sessionNumber : undefined,
                sessionKind: payload.sessionKind,
                traversalOrder: payload.traversalOrder,
                courseHash: payload.courseHash,
                segmentId: payload.segmentId,
                domainLabel: payload.domainLabel,
                engineVersion: payload.engineVersion,
                avgRigorScore:
                  typeof payload.avgRigorScore === "number" ? payload.avgRigorScore : undefined,
                coverageBeforePct:
                  typeof payload.coverageBeforePct === "number"
                    ? payload.coverageBeforePct
                    : undefined,
                coverageAfterPct:
                  typeof payload.coverageAfterPct === "number"
                    ? payload.coverageAfterPct
                    : undefined,
                badgeUnlockedNow: Boolean(payload.badgeUnlockedNow),
                pendingMissedCount:
                  typeof payload.pendingMissedCount === "number"
                    ? payload.pendingMissedCount
                    : undefined,
                injectedMissedCount:
                  typeof payload.injectedMissedCount === "number"
                    ? payload.injectedMissedCount
                    : undefined,
              } as QuizSeriesSession;
            })
            .filter((s): s is QuizSeriesSession => s !== null);

          if (cloudSeries.length > 0) {
            setSeriesList((prev) => {
              const byId = new Map<string, QuizSeriesSession>();
              for (const s of cloudSeries) byId.set(s.id, s);
              for (const s of prev) {
                const existing = byId.get(s.id);
                if (!existing) {
                  byId.set(s.id, s);
                } else {
                  const localReset = Number(s.resetAt || 0);
                  const cloudReset = Number(existing.resetAt || 0);
                  if (localReset > cloudReset) {
                    // Une remise à zéro locale plus récente prime toujours sur d'anciennes réponses serveur
                    byId.set(s.id, { ...existing, ...s });
                    continue;
                  }
                  const prevAnswered = Object.keys(s.userAnswers || {}).length;
                  const cloudAnswered = Object.keys(existing.userAnswers || {}).length;
                  if (
                    prevAnswered > cloudAnswered ||
                    s.questions.length > existing.questions.length ||
                    (s.folderName && !existing.folderName)
                  ) {
                    byId.set(s.id, { ...existing, ...s });
                  }
                }
              }
              return Array.from(byId.values());
            });
          }
        }

        // Hydrate FSRS-6 reviews from qcm_fsrs_reviews if table is available
        const { data: fsrsRows } = await (supabase as unknown as {
          from: (t: string) => {
            select: (cols: string) => {
              eq: (col: string, val: string) => Promise<{ data: Array<Record<string, unknown>> | null }>;
            };
          };
        })
          .from("qcm_fsrs_reviews")
          .select("*")
          .eq("user_id", authData.user.id);

        if (!cancelled && Array.isArray(fsrsRows) && fsrsRows.length > 0) {
          setFsrsQueue((localCards) => {
            const byFp = new Map<string, QcmFsrs6Card>();
            for (const c of localCards) byFp.set(c.fingerprint, c);
            for (const row of fsrsRows) {
              const fp = String(row.question_fingerprint || "");
              if (!fp || !row.question_snapshot) continue;
              const cloudDue = new Date(String(row.due_at || Date.now())).getTime();
              const cloudLast = new Date(String(row.last_review_at || Date.now())).getTime();
              const existing = byFp.get(fp);
              if (!existing || cloudLast > existing.lastReviewAt) {
                const snap = row.question_snapshot as QuizQuestion;
                byFp.set(fp, {
                  fingerprint: fp,
                  questionId: snap.id || fp,
                  seriesId: String(row.series_id || existing?.seriesId || "cloud"),
                  courseTitle: String(row.course_title || "Médecine"),
                  stem: snap.stem || "",
                  correctLetter: snap.correctLetter || "A",
                  globalExplanation: snap.globalExplanation || "",
                  questionSnapshot: { ...snap, originFingerprint: fp },
                  stability: Number(row.stability || 1),
                  difficulty: Number(row.difficulty || 5),
                  decay: Number(row.decay || 0.1542),
                  dueAt: cloudDue,
                  lastReviewAt: cloudLast,
                  reps: Number(row.reps || 1),
                  lapses: Number(row.lapses || 0),
                  lastErrorCause: row.last_error_cause as CognitiveErrorCause | undefined,
                });
              }
            }
            const merged = Array.from(byFp.values());
            saveFsrs6QcmQueue(merged);
            return merged;
          });
        }
      } catch {
        // Offline mode: localStorage stays authoritative
      } finally {
        if (!cancelled) setIsHydratingCloud(false);
      }
    };
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  const persistSeriesToCloud = useCallback(async (series: QuizSeriesSession) => {
    try {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData?.user) return;
      const safeId = isValidUuid(series.id) ? series.id : createUuid();
      const payloadSeries = safeId === series.id ? series : { ...series, id: safeId };
      await supabase.functions.invoke("qcm-session", {
        body: {
          action: "saveQuiz",
          quizId: safeId,
          title: `${payloadSeries.courseRootTitle} — ${payloadSeries.displayTitle}`,
          subject: payloadSeries.courseRootTitle,
          quizData: payloadSeries,
        },
      });
    } catch {
      // Offline resilient
    }
  }, []);

  const syncFsrsCardsBatchToCloud = useCallback(async (cards: QcmFsrs6Card[]) => {
    if (!cards || cards.length === 0) return;
    try {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData?.user) return;
      const nowIso = new Date().toISOString();
      const byFp = new Map<string, QcmFsrs6Card>();
      for (const c of cards) {
        if (c?.fingerprint) byFp.set(c.fingerprint, c);
      }
      const rows = Array.from(byFp.values()).map((card) => ({
        user_id: authData.user.id,
        question_fingerprint: card.fingerprint,
        series_id: card.seriesId || null,
        course_title: card.courseTitle || "Médecine",
        stem: (card.stem || card.questionSnapshot?.stem || "Question QCM").trim(),
        correct_letter: card.correctLetter || card.questionSnapshot?.correctLetter || "A",
        global_explanation:
          card.globalExplanation || card.questionSnapshot?.globalExplanation || "",
        question_snapshot: card.questionSnapshot || null,
        stability: Number.isFinite(card.stability) ? card.stability : 0.212,
        difficulty: Number.isFinite(card.difficulty) ? card.difficulty : 6.4133,
        decay: Number.isFinite(card.decay) ? card.decay : 0.1542,
        due_at: new Date(card.dueAt || Date.now()).toISOString(),
        last_review_at: new Date(card.lastReviewAt || Date.now()).toISOString(),
        reps: Math.max(0, Math.round(card.reps || 0)),
        lapses: Math.max(0, Math.round(card.lapses || 0)),
        last_error_cause: card.lastErrorCause || null,
        updated_at: nowIso,
      }));
      if (rows.length === 0) return;
      await (supabase as unknown as {
        from: (t: string) => {
          upsert: (
            rowsPayload: Array<Record<string, unknown>>,
            opts: { onConflict: string }
          ) => Promise<unknown>;
        };
      })
        .from("qcm_fsrs_reviews")
        .upsert(rows, { onConflict: "user_id,question_fingerprint" });
    } catch {
      // LocalStorage already saved
    }
  }, []);

  const syncFsrsCardToCloud = useCallback(
    async (card: QcmFsrs6Card) => {
      await syncFsrsCardsBatchToCloud([card]);
    },
    [syncFsrsCardsBatchToCloud]
  );

  const openSeriesInPassation = useCallback(
    (series: QuizSeriesSession, asExamMode: boolean) => {
      setActiveSeriesId(series.id);
      setDebriefSeriesId(null);
      setExamMode(asExamMode);
      setShowDebrief(false);
      setStruckOptions({});
      setRevealedHints({});
      // Reprend directement sur la première question non validée (au lieu de renvoyer systématiquement à Q1 !)
      const firstUnanswered = series.questions.findIndex(
        (q) => !series.userAnswers?.[q.id]?.validated
      );
      setFocusedQuestionIndex(firstUnanswered >= 0 ? firstUnanswered : 0);
      if (asExamMode && series.examTimeLimitSec && series.examTimeLimitSec > 0) {
        const endTs = Date.now() + series.examTimeLimitSec * 1000;
        setExamEndAt(endTs);
        setExamSecondsLeft(series.examTimeLimitSec);
      } else {
        setExamEndAt(null);
        setExamSecondsLeft(null);
      }
    },
    []
  );

  const resetSeriesAnswers = useCallback(
    (seriesId: string): QuizSeriesSession | null => {
      const current = seriesListRef.current.find((s) => s.id === seriesId);
      if (!current) return null;
      const nowTs = Date.now();
      const reshuffledQuestions = shuffleQuestionOptionsSafely(current.questions);
      const updatedTarget: QuizSeriesSession = {
        ...current,
        questions: reshuffledQuestions,
        userAnswers: {},
        resetAt: nowTs,
      };
      const nextList = seriesListRef.current.map((s) => (s.id === seriesId ? updatedTarget : s));
      seriesListRef.current = nextList;
      setSeriesList(nextList);

      // Écriture synchrone immédiate dans localStorage (zéro risque de résurrection si l'étudiant navigue vite)
      if (typeof localStorage !== "undefined") {
        try {
          localStorage.setItem(STORAGE_SERIES_KEY, JSON.stringify(nextList.slice(0, 60)));
        } catch {
          // ignore storage quota
        }
      }

      setActiveSeriesId(seriesId);
      setDebriefSeriesId(null);
      setExamMode(false);
      setExamEndAt(null);
      setExamSecondsLeft(null);
      setStruckOptions({});
      setRevealedHints({});
      setFocusedQuestionIndex(0);
      setShowDebrief(false);
      setResetNonce((n) => n + 1);
      void persistSeriesToCloud(updatedTarget);
      return updatedTarget;
    },
    [persistSeriesToCloud]
  );

  const addCustomFolder = useCallback((rawName: string): string | null => {
    const clean = rawName.trim();
    if (clean.length < 2) return null;
    const key = normalizeFolderKey(clean);
    setCustomFolders((prev) => {
      if (prev.some((f) => normalizeFolderKey(f) === key)) return prev;
      const next = [clean, ...prev];
      saveCustomQcmFolders(next);
      return next;
    });
    return clean;
  }, []);

  const moveSeriesToFolder = useCallback(
    (seriesIds: string[], rawFolderName: string) => {
      const cleanFolder = rawFolderName.trim();
      if (!cleanFolder || seriesIds.length === 0) return;
      addCustomFolder(cleanFolder);
      const idSet = new Set(seriesIds);
      const updated: QuizSeriesSession[] = [];
      setSeriesList((prev) =>
        prev.map((s) => {
          if (!idSet.has(s.id)) return s;
          const next = { ...s, folderName: cleanFolder };
          updated.push(next);
          return next;
        })
      );
      updated.forEach((s) => void persistSeriesToCloud(s));
    },
    [addCustomFolder, persistSeriesToCloud]
  );

  const renameFolder = useCallback(
    (oldFolderName: string, newFolderName: string, seriesIdsInFolder: string[]) => {
      const cleanNew = newFolderName.trim();
      if (cleanNew.length < 2) return;
      const oldKey = normalizeFolderKey(oldFolderName);
      const newKey = normalizeFolderKey(cleanNew);

      setCustomFolders((prev) => {
        const filtered = prev.filter((f) => normalizeFolderKey(f) !== oldKey);
        const next = filtered.some((f) => normalizeFolderKey(f) === newKey)
          ? filtered
          : [cleanNew, ...filtered];
        saveCustomQcmFolders(next);
        return next;
      });

      if (seriesIdsInFolder.length > 0) {
        moveSeriesToFolder(seriesIdsInFolder, cleanNew);
      }
      notify.success(`Dossier renommé en « ${cleanNew} ».`);
    },
    [moveSeriesToFolder]
  );

  const deleteMultipleSeriesWithUndo = useCallback(
    (seriesIds: string[], label?: string) => {
      const idSet = new Set(seriesIds);
      const targets = seriesListRef.current.filter((s) => idSet.has(s.id));
      if (targets.length === 0) return;

      const remaining = seriesListRef.current.filter((s) => !idSet.has(s.id));
      setSeriesList(remaining);
      if (idSet.has(activeSeriesId)) {
        setActiveSeriesId("");
        setExamMode(false);
        setExamEndAt(null);
        setExamSecondsLeft(null);
        setShowDebrief(false);
        setDebriefSeriesId(null);
      } else if (debriefSeriesId && idSet.has(debriefSeriesId)) {
        setShowDebrief(false);
        setDebriefSeriesId(null);
      }

      let undone = false;
      const deleteTimer = setTimeout(async () => {
        if (undone) return;
        try {
          const { data: authData } = await supabase.auth.getUser();
          if (!authData?.user) return;
          for (const t of targets) {
            if (!isValidUuid(t.id)) continue;
            await supabase.functions.invoke("qcm-session", {
              body: { action: "deleteQuiz", quizId: t.id },
            });
          }
        } catch {
          // ignore offline
        }
      }, 5400);

      const titleText =
        label ||
        `${targets.length} série${targets.length > 1 ? "s" : ""} supprimée${
          targets.length > 1 ? "s" : ""
        }.`;
      notify.warning(titleText, "Vous pouvez annuler pendant 5 secondes.", {
        action: {
          label: "Annuler",
          onClick: () => {
            undone = true;
            clearTimeout(deleteTimer);
            setSeriesList((prev) => {
              const existingIds = new Set(prev.map((s) => s.id));
              const restored = targets.filter((t) => !existingIds.has(t.id));
              return [...restored, ...prev];
            });
          },
        },
        durationMs: 5200,
      });
    },
    [activeSeriesId, debriefSeriesId]
  );

  const deleteFolderWithUndo = useCallback(
    (folderName: string, seriesIdsInFolder: string[]) => {
      const folderKey = normalizeFolderKey(folderName);
      const prevFolders = [...customFolders];
      const nextFolders = customFolders.filter((f) => normalizeFolderKey(f) !== folderKey);
      setCustomFolders(nextFolders);
      saveCustomQcmFolders(nextFolders);

      if (seriesIdsInFolder.length === 0) {
        notify.warning(`Dossier « ${folderName} » supprimé.`, "Vous pouvez annuler.", {
          action: {
            label: "Annuler",
            onClick: () => {
              setCustomFolders(prevFolders);
              saveCustomQcmFolders(prevFolders);
            },
          },
          durationMs: 5000,
        });
        return;
      }

      const idSet = new Set(seriesIdsInFolder);
      const targets = seriesListRef.current.filter((s) => idSet.has(s.id));
      const remaining = seriesListRef.current.filter((s) => !idSet.has(s.id));
      setSeriesList(remaining);
      if (idSet.has(activeSeriesId)) {
        setActiveSeriesId("");
        setExamMode(false);
        setExamEndAt(null);
        setExamSecondsLeft(null);
        setShowDebrief(false);
        setDebriefSeriesId(null);
      } else if (debriefSeriesId && idSet.has(debriefSeriesId)) {
        setShowDebrief(false);
        setDebriefSeriesId(null);
      }

      let undone = false;
      const deleteTimer = setTimeout(async () => {
        if (undone) return;
        try {
          const { data: authData } = await supabase.auth.getUser();
          if (!authData?.user) return;
          for (const t of targets) {
            if (!isValidUuid(t.id)) continue;
            await supabase.functions.invoke("qcm-session", {
              body: { action: "deleteQuiz", quizId: t.id },
            });
          }
        } catch {
          // ignore offline
        }
      }, 5400);

      notify.warning(
        `Dossier « ${folderName} » supprimé (${targets.length} série${targets.length > 1 ? "s" : ""}).`,
        "Vous pouvez annuler pendant 5 secondes.",
        {
          action: {
            label: "Annuler",
            onClick: () => {
              undone = true;
              clearTimeout(deleteTimer);
              setCustomFolders(prevFolders);
              saveCustomQcmFolders(prevFolders);
              setSeriesList((prev) => {
                const existingIds = new Set(prev.map((s) => s.id));
                const restored = targets.filter((t) => !existingIds.has(t.id));
                return [...restored, ...prev];
              });
            },
          },
          durationMs: 5200,
        }
      );
    },
    [activeSeriesId, customFolders, debriefSeriesId]
  );

  const deleteSeriesWithUndo = useCallback(
    (seriesId: string) => {
      const target = seriesListRef.current.find((s) => s.id === seriesId);
      if (!target) return;

      setSeriesList((prev) => prev.filter((s) => s.id !== seriesId));
      if (activeSeriesId === seriesId) {
        setActiveSeriesId("");
        setExamMode(false);
        setExamEndAt(null);
        setExamSecondsLeft(null);
        setShowDebrief(false);
        setDebriefSeriesId(null);
      } else if (debriefSeriesId === seriesId) {
        setShowDebrief(false);
        setDebriefSeriesId(null);
      }

      let undone = false;
      const deleteTimer = setTimeout(async () => {
        if (undone || !isValidUuid(seriesId)) return;
        try {
          const { data: authData } = await supabase.auth.getUser();
          if (!authData?.user) return;
          await supabase.functions.invoke("qcm-session", {
            body: { action: "deleteQuiz", quizId: seriesId },
          });
        } catch {
          // ignore
        }
      }, 5200);

      notify.warning(`« ${target.displayTitle} » supprimée.`, "Vous pouvez annuler pendant 5 secondes.", {
        action: {
          label: "Annuler",
          onClick: () => {
            undone = true;
            clearTimeout(deleteTimer);
            setSeriesList((prev) => [target, ...prev.filter((s) => s.id !== target.id)]);
          },
        },
        durationMs: 5000,
      });
    },
    [activeSeriesId, debriefSeriesId]
  );

  const pickOption = useCallback(
    (q: QuizQuestion, letter: OptionLetter) => {
      if (!activeSeries) return;
      const existing = activeSeries.userAnswers?.[q.id];
      if (existing?.validated) return;

      const multi = isMultiSelectArchetype(q);
      let nextPickedLetters: OptionLetter[];
      if (multi) {
        const curr = getEffectivePickedLetters(existing);
        nextPickedLetters = curr.includes(letter)
          ? curr.filter((l) => l !== letter)
          : [...curr, letter].sort();
      } else {
        nextPickedLetters = [letter];
      }

      setSeriesList((prev) =>
        prev.map((s) => {
          if (s.id !== activeSeries.id) return s;
          return {
            ...s,
            userAnswers: {
              ...(s.userAnswers || {}),
              [q.id]: {
                picked: nextPickedLetters[0] || null,
                pickedLetters: nextPickedLetters,
                validated: false,
                isCorrect: false,
                hintUsed: existing?.hintUsed || revealedHints[q.id] || false,
              },
            },
          };
        })
      );
    },
    [activeSeries, revealedHints]
  );

  const toggleStrikeOption = useCallback((questionId: string, letter: OptionLetter) => {
    setStruckOptions((prev) => ({
      ...prev,
      [questionId]: {
        ...(prev[questionId] || {}),
        [letter]: !prev[questionId]?.[letter],
      },
    }));
  }, []);

  const revealHint = useCallback((questionId: string) => {
    setRevealedHints((prev) => ({ ...prev, [questionId]: !prev[questionId] }));
  }, []);

  const validateQuestion = useCallback(
    (q: QuizQuestion): { valid: boolean; isCorrect: boolean } => {
      if (!activeSeries) return { valid: false, isCorrect: false };
      const existing = activeSeries.userAnswers?.[q.id];
      const pickedLetters = getEffectivePickedLetters(existing);
      if (pickedLetters.length === 0) return { valid: false, isCorrect: false };

      const correctLetters = getEffectiveCorrectLetters(q);
      const multi = isMultiSelectArchetype(q);
      const isCorrect = multi
        ? pickedLetters.length === correctLetters.length &&
          pickedLetters.every((l) => correctLetters.includes(l))
        : pickedLetters[0] === correctLetters[0];
      const discordanceScore = multi
        ? computeQrmDiscordanceScore(pickedLetters, correctLetters, Boolean(q.r2cUnacceptable)).score
        : isCorrect
        ? 1
        : 0;
      const hintUsed = Boolean(existing?.hintUsed || revealedHints[q.id]);

      const nextAnswerState: UserQuestionAnswerState = {
        picked: pickedLetters[0],
        pickedLetters,
        validated: true,
        isCorrect,
        discordanceScore,
        hintUsed,
        errorCause: existing?.errorCause,
      };
      const gamifOutcome = evaluateQcmGamificationOutcome({
        questionId: q.id,
        rewardedQuestionIds: activeSeries.rewardedQuestionIds || [],
        isCorrect,
        discordanceScore,
        examMode,
      });
      const updatedSeriesForCloud: QuizSeriesSession = {
        ...activeSeries,
        rewardedQuestionIds: gamifOutcome.nextRewardedIds,
        userAnswers: {
          ...(activeSeries.userAnswers || {}),
          [q.id]: nextAnswerState,
        },
      };
      setSeriesList((prev) =>
        prev.map((s) =>
          s.id === activeSeries.id
            ? {
                ...s,
                rewardedQuestionIds: gamifOutcome.nextRewardedIds,
                userAnswers: {
                  ...(s.userAnswers || {}),
                  [q.id]: nextAnswerState,
                },
              }
            : s
        )
      );

      if (gamifOutcome.shouldReward) {
        recordStudyAction({
          type: "qcm_answer",
          correct: gamifOutcome.effectiveCorrect,
          label: gamifOutcome.partialCredit
            ? "QRM partiel validé"
            : isCorrect
            ? "Item QCM maîtrisé"
            : "Item QCM relu",
          subjectKey: activeSeries.folderName || activeSeries.courseRootTitle,
        });
      }

      // FSRS-6 : met à jour la carte d'origine via originFingerprint (sortie immédiate sur réussite, maintien sur échec)
      const fp = q.originFingerprint || computeQuestionFingerprint(activeSeries.courseRootTitle, q.stem);
      const existsInFsrs = fsrsQueue.some((c) => c.fingerprint === fp);
      if (!isCorrect || hintUsed || existsInFsrs) {
        const res = recordQcmFsrs6Outcome({
          seriesId: activeSeries.id,
          courseTitle: activeSeries.courseRootTitle,
          question: q,
          isCorrect,
          hintUsed,
          originFingerprint: q.originFingerprint,
          existingQueue: fsrsQueue,
        });
        setFsrsQueue(res.allCards);
        void syncFsrsCardToCloud(res.card);
      }

      void persistSeriesToCloud(updatedSeriesForCloud);
      return { valid: true, isCorrect };
    },
    [activeSeries, examMode, fsrsQueue, persistSeriesToCloud, revealedHints, syncFsrsCardToCloud]
  );

  const retryQuestion = useCallback(
    (q: QuizQuestion) => {
      if (!activeSeries) return;
      setSeriesList((prev) =>
        prev.map((s) => {
          if (s.id !== activeSeries.id) return s;
          const nextAnswers = { ...(s.userAnswers || {}) };
          delete nextAnswers[q.id];
          return { ...s, userAnswers: nextAnswers };
        })
      );
      setStruckOptions((prev) => {
        const next = { ...prev };
        delete next[q.id];
        return next;
      });
    },
    [activeSeries]
  );

  // Met à jour la cause cognitive SANS relancer scheduleQcmFsrs6 (zéro double-lapse !)
  const logErrorCause = useCallback(
    (q: QuizQuestion, cause: CognitiveErrorCause) => {
      if (!activeSeries) return;
      setSeriesList((prev) =>
        prev.map((s) => {
          if (s.id !== activeSeries.id) return s;
          const prevAns = s.userAnswers?.[q.id];
          if (!prevAns) return s;
          return {
            ...s,
            userAnswers: {
              ...(s.userAnswers || {}),
              [q.id]: { ...prevAns, errorCause: cause },
            },
          };
        })
      );
      const fp = q.originFingerprint || computeQuestionFingerprint(activeSeries.courseRootTitle, q.stem);
      const updated = updateQcmFsrs6ErrorCauseMetadata({
        fingerprint: fp,
        errorCause: cause,
        existingQueue: fsrsQueue,
      });
      setFsrsQueue(updated);
      const card = updated.find((c) => c.fingerprint === fp);
      if (card) void syncFsrsCardToCloud(card);
    },
    [activeSeries, fsrsQueue, syncFsrsCardToCloud]
  );

  const finishActiveSeries = useCallback(() => {
    if (!activeSeries) return;
    const now = Date.now();
    let workingFsrs = fsrsQueue;
    const cardsToSync: QcmFsrs6Card[] = [];
    const nextAnswers: Record<string, UserQuestionAnswerState> = {
      ...(activeSeries.userAnswers || {}),
    };
    const isFsrsSession = Boolean(
      activeSeries.isFsrsReviewSession ||
        activeSeries.courseRootTitle === "Révisions ciblées du jour"
    );

    for (const q of activeSeries.questions) {
      const a = nextAnswers[q.id];
      if (a?.validated) continue;

      const pickedLetters = getEffectivePickedLetters(a);
      const fp =
        q.originFingerprint ||
        computeQuestionFingerprint(activeSeries.courseRootTitle, q.stem);
      const existingCard = workingFsrs.find((c) => c.fingerprint === fp);

      if (pickedLetters.length > 0) {
        // Question sélectionnée mais pas encore validée (fréquent en Mode Examen ou clic direct sur Terminer)
        const correctLetters = getEffectiveCorrectLetters(q);
        const multi = isMultiSelectArchetype(q);
        const isCorrect = multi
          ? pickedLetters.length === correctLetters.length &&
            pickedLetters.every((l) => correctLetters.includes(l))
          : pickedLetters[0] === correctLetters[0];
        const discordanceScore = multi
          ? computeQrmDiscordanceScore(
              pickedLetters,
              correctLetters,
              Boolean(q.r2cUnacceptable)
            ).score
          : isCorrect
          ? 1
          : 0;
        const hintUsed = Boolean(a?.hintUsed || revealedHints[q.id]);

        nextAnswers[q.id] = {
          ...(a || {}),
          picked: pickedLetters[0],
          pickedLetters,
          validated: true,
          isCorrect,
          discordanceScore,
          hintUsed,
        };

        if (!isCorrect || hintUsed || Boolean(existingCard)) {
          const res = recordQcmFsrs6Outcome({
            seriesId: activeSeries.id,
            courseTitle: activeSeries.courseRootTitle,
            question: q,
            isCorrect,
            hintUsed,
            originFingerprint: q.originFingerprint,
            existingQueue: workingFsrs,
            now,
          });
          workingFsrs = res.allCards;
          cardsToSync.push(res.card);
        }
      } else {
        // Question laissée sans réponse au clic sur « Terminer la série » :
        // Ex. l'étudiant trouve 1/20 et termine -> les 19 restantes sont enregistrées comme non maîtrisées
        // et ajoutées en file FSRS-6 (dueAt = now) sans double-lapse si déjà dues dans une session FSRS !
        nextAnswers[q.id] = {
          picked: null,
          pickedLetters: [],
          validated: true,
          isCorrect: false,
          discordanceScore: 0,
          skippedOnFinish: true,
        };

        const alreadyDueInFsrs = Boolean(existingCard && Number(existingCard.dueAt) <= now);
        if (!alreadyDueInFsrs && (!isFsrsSession || !existingCard)) {
          const res = recordQcmFsrs6Outcome({
            seriesId: activeSeries.id,
            courseTitle: activeSeries.courseRootTitle,
            question: q,
            isCorrect: false,
            originFingerprint: q.originFingerprint,
            existingQueue: workingFsrs,
            now,
          });
          workingFsrs = res.allCards;
          cardsToSync.push(res.card);
        }
      }
    }

    if (cardsToSync.length > 0) {
      setFsrsQueue(workingFsrs);
      // Un seul upsert batch au lieu de 20–45 requêtes HTTP simultanées
      void syncFsrsCardsBatchToCloud(cardsToSync);
    }

    const totalQ = Math.max(1, activeSeries.questions.length);
    const earnedPoints = activeSeries.questions.reduce((acc, q) => {
      const a = nextAnswers[q.id];
      if (!a) return acc;
      if (typeof a.discordanceScore === "number") return acc + a.discordanceScore;
      return acc + (a.isCorrect ? 1 : 0);
    }, 0);
    const scorePercent = Math.round((earnedPoints / totalQ) * 100);
    const wasExamMode = examMode;
    const shouldAwardSeries = !activeSeries.seriesRewarded;
    const allQuestionIds = Array.from(
      new Set([...(activeSeries.rewardedQuestionIds || []), ...activeSeries.questions.map((q) => q.id)])
    );

    const finishedSeries: QuizSeriesSession = {
      ...activeSeries,
      userAnswers: nextAnswers,
      rewardedQuestionIds: allQuestionIds,
      seriesRewarded: true,
    };
    setSeriesList((prev) =>
      prev.map((s) =>
        s.id === activeSeries.id
          ? {
              ...s,
              userAnswers: nextAnswers,
              rewardedQuestionIds: allQuestionIds,
              seriesRewarded: true,
            }
          : s
      )
    );
    setActiveSeriesId("");
    setDebriefSeriesId(finishedSeries.id);
    setExamMode(false);
    setExamEndAt(null);
    setExamSecondsLeft(null);
    setShowDebrief(true);
    if (wasExamMode) {
      setExamSilentMode(null);
    }
    if (shouldAwardSeries) {
      recordStudyAction({
        type: "qcm_session_complete",
        scorePercent,
        questionCount: activeSeries.questions.length,
        label: activeSeries.displayTitle || activeSeries.courseRootTitle,
        subjectKey: activeSeries.folderName || activeSeries.courseRootTitle,
        notifyMilestone: true,
      });
    }
    void persistSeriesToCloud(finishedSeries);
    return finishedSeries;
  }, [activeSeries, examMode, fsrsQueue, persistSeriesToCloud, revealedHints, syncFsrsCardsBatchToCloud]);

  // Stable countdown interval (never recreates every second — computes from wall-clock examEndAt!)
  useEffect(() => {
    if (!examMode || !examEndAt) return;
    const tick = () => {
      const remaining = Math.max(0, Math.round((examEndAt - Date.now()) / 1000));
      setExamSecondsLeft(remaining);
      if (remaining === 0) {
        notify.warning("Temps imparti écoulé : correction automatique de votre épreuve.");
        finishActiveSeries();
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [examMode, examEndAt, finishActiveSeries]);

  const startFsrsReviewSession = useCallback((): QuizSeriesSession | null => {
    const due = getDueFsrs6QcmCards(fsrsQueue);
    if (due.length === 0) {
      notify.info("Aucune question à réviser aujourd'hui.");
      return null;
    }
    const questions: QuizQuestion[] = due.slice(0, 20).map((card, i) => ({
      ...card.questionSnapshot,
      id: `fsrs_${card.fingerprint}_${Date.now()}_${i}`,
      index: i + 1,
      originFingerprint: card.fingerprint,
    }));
    const existingReview = seriesListRef.current.find(
      (s) => s.courseRootTitle === "Révisions ciblées du jour"
    );
    const reviewId =
      existingReview && isValidUuid(existingReview.id) ? existingReview.id : createUuid();
    const reviewSeries: QuizSeriesSession = {
      id: reviewId,
      courseRootTitle: "Révisions ciblées du jour",
      seriesNumber: existingReview ? existingReview.seriesNumber + 1 : 1,
      displayTitle: `Révisions du jour (${questions.length} QCM)`,
      createdAt: formatMinuteTimestamp(),
      archetypes: Array.from(new Set(questions.map((q) => q.archetype))),
      cognitiveTier: "discernement",
      questions,
      userAnswers: {},
      isFsrsReviewSession: true,
    };
    setSeriesList((prev) => [
      reviewSeries,
      ...prev.filter((s) => s.id !== reviewId && s.id !== "fsrs_daily_review"),
    ]);
    openSeriesInPassation(reviewSeries, false);
    return reviewSeries;
  }, [fsrsQueue, openSeriesInPassation]);

  const startMissedOnlyReview = useCallback(
    (source: QuizSeriesSession): QuizSeriesSession | null => {
      // Inclut autant les erreurs que les questions laissées sans réponse lors de la clôture (1/20 -> 19 restantes !)
      const missed = source.questions.filter((q) => {
        const a = source.userAnswers?.[q.id];
        return !a?.validated || !a.isCorrect;
      });
      if (missed.length === 0) return null;
      const reviewSeries: QuizSeriesSession = {
        id: createUuid(),
        courseRootTitle: source.courseRootTitle,
        seriesNumber: source.seriesNumber,
        displayTitle: `À reprendre (${missed.length} QCM)`,
        createdAt: formatMinuteTimestamp(),
        archetypes: Array.from(new Set(missed.map((q) => q.archetype))),
        cognitiveTier: source.cognitiveTier,
        questions: missed.map((q, idx) => {
          const initialVignette = q.clinicalCase
            ? resolveCaseInitialVignette(source.questions, q)
            : undefined;
          return {
            ...q,
            index: idx + 1,
            clinicalCase: q.clinicalCase
              ? {
                  ...q.clinicalCase,
                  initialVignette: q.clinicalCase.initialVignette || initialVignette,
                }
              : q.clinicalCase,
            originFingerprint:
              q.originFingerprint || computeQuestionFingerprint(source.courseRootTitle, q.stem),
          };
        }),
        userAnswers: {},
        isFsrsReviewSession: Boolean(source.isFsrsReviewSession),
        folderName: source.folderName,
      };
      setSeriesList((prev) => [reviewSeries, ...prev]);
      openSeriesInPassation(reviewSeries, false);
      return reviewSeries;
    },
    [openSeriesInPassation]
  );

  const dismissDebrief = useCallback(() => {
    setShowDebrief(false);
    setDebriefSeriesId(null);
  }, []);

  const reopenDebriefForCorrection = useCallback(() => {
    if (debriefSeriesId) {
      setActiveSeriesId(debriefSeriesId);
    }
    setDebriefSeriesId(null);
    setShowDebrief(false);
  }, [debriefSeriesId]);

  return {
    seriesList,
    seriesListRef,
    setSeriesList,
    activeSeries,
    activeSeriesId,
    setActiveSeriesId,
    debriefSeries,
    debriefSeriesId,
    dismissDebrief,
    reopenDebriefForCorrection,
    examMode,
    setExamMode,
    examEndAt,
    setExamEndAt,
    examSecondsLeft,
    setExamSecondsLeft,
    focusedQuestionIndex,
    setFocusedQuestionIndex,
    struckOptions,
    revealedHints,
    passationLayout,
    setPassationLayout,
    showDebrief,
    setShowDebrief,
    resetNonce,
    customFolders,
    addCustomFolder,
    moveSeriesToFolder,
    renameFolder,
    deleteFolderWithUndo,
    deleteMultipleSeriesWithUndo,
    isHydratingCloud,
    fsrsQueue,
    dueFsrsCards,
    persistSeriesToCloud,
    openSeriesInPassation,
    resetSeriesAnswers,
    deleteSeriesWithUndo,
    pickOption,
    toggleStrikeOption,
    revealHint,
    validateQuestion,
    retryQuestion,
    logErrorCause,
    finishActiveSeries,
    startFsrsReviewSession,
    startMissedOnlyReview,
  };
}
