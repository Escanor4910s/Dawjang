// src/hooks/useSmartSession.ts
// Orchestrateur complet Smart Flashcards v2 :
// - Paquet maître unique par leçon + Track Hybride (2 passes)
// - FSRS-6 + Plafond Date d'examen J-X + Mode Sprint 48h
// - Undo exact Ctrl+Z (append-only snapshot)
// - Mastery Loop + Anti-répétition perpétuelle + Extension à chaud (4/8/12/16)
// - Épingle source (Source Pin) pour le lecteur latéral du cours original

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { recordStudyAction } from "@/hooks/useGamification";
import { generationTracker } from "@/contexts/GenerationTrackerContext";
import {
  countDueCards,
  createInitialProgress,
  isConvictionError,
  mapOutcomeToFsrsRating,
} from "@/lib/smart-flashcards/fsrsAdapter";
import {
  disperseSiblingSteps,
  scheduleSmartReviewWithExamCap,
  type ReviewUndoSnapshot,
} from "@/lib/smart-flashcards/fsrsExamAndLeech";
import {
  normalizeLessonKey,
  type SmartChapterSessionRecord,
  type SmartDeckSection,
} from "@/lib/smart-flashcards/courseOutline";
import {
  buildPerpetualNoveltyPlan,
  type CognitiveAngleId,
} from "@/lib/smart-flashcards/noveltyEngine";
import {
  computeChapterCoverageState,
  inferUnitIdForCard,
  resolveNextContinueTarget,
  selectTargetUnitsForNextSession,
  type ChapterCoverageUnit,
} from "@/lib/smart-flashcards/chapterCoverageEngine";
import type { SmartChapterGenerationPayload } from "@/components/smart-flashcards/SmartChapterConfigModal";
import {
  buildHybridLessonTrack,
  resolveCardSourcePin,
  type CardSourcePin,
} from "@/lib/smart-flashcards/lessonTrackEngine";
import {
  deleteDeckSourceFile,
  saveDeckSourceFile,
} from "@/lib/smart-flashcards/sourceFileStore";
import {
  buildMasteryRemediationStep,
  buildSessionQueue,
  insertRemediationStepWithSpacing,
} from "@/lib/smart-flashcards/sessionEngine";
import {
  appendReviewLog,
  deleteCardAndRememberExclusion,
  deleteSmartDeck,
  generateUuid,
  loadChapterSessionsForDecks,
  loadUserSmartDecks,
  mergeSectionCardsIntoDeck,
  persistCardProgress,
  persistChapterSessionRecord,
  persistDeckSessionStats,
  saveSmartDeck,
  submitCardReport,
  updateCardInline,
} from "@/lib/smart-flashcards/smartStorage";
import {
  generateSmartDeckFromCourse,
  SmartGenerationError,
} from "@/lib/smart-flashcards/smartAiGenerator";
import { ensureCloudCourseAndConvert } from "@/lib/pdf/courseUploadPipeline";
import { isCourseUuid } from "@/lib/pdf/courseSourceRef";
import {
  fetchUserRemSummaries,
  type SavedRemSummaryItem,
} from "@/lib/smart-flashcards/remSummaryBridge";
import {
  DEFAULT_SMART_CONFIG,
  type FsrsRating,
  type SmartCard,
  type SmartCardEditablePatch,
  type SmartConfidenceLevel,
  type SmartDeck,
  type SmartEvalState,
  type SmartFlashcardConfig,
  type SmartQuotaInfo,
  type SmartReviewLogEntry,
  type SmartSessionLog,
  type SmartSessionStep,
  type SmartSourceType,
} from "@/lib/smart-flashcards/types";

export type SmartViewMode = "builder" | "library" | "deck_detail" | "arena" | "summary";

const EXAM_DATES_STORAGE_KEY = "dawjang_smart_exam_dates_v1";

const COVERAGE_SWEEP_DIRECTIVE =
  "PHASE COUVERTURE EXHAUSTIVE : transforme intégralement les zones [[UNIT_ID:...]] fournies en Smart Flashcards sans revenir sur les zones déjà traitées.";

function ensureCardsTaggedWithUnits(
  cards: SmartCard[],
  targetUnits: ChapterCoverageUnit[]
): SmartCard[] {
  if (targetUnits.length === 0) return cards;
  const validIds = new Set(targetUnits.map((u) => u.id));
  return cards.map((card, idx) => {
    const existing = Array.from(
      new Set((card.sourceUnitIds || []).filter((id) => validIds.has(id)))
    );
    if (existing.length > 0) {
      return { ...card, sourceUnitIds: existing };
    }
    const fallbackUnit =
      inferUnitIdForCard(card, targetUnits) ||
      targetUnits[idx % targetUnits.length]?.id;
    return {
      ...card,
      sourceUnitIds: fallbackUnit ? [fallbackUnit] : [],
    };
  });
}

function loadExamDatesMap(): Record<string, number> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(EXAM_DATES_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function saveExamDatesMap(map: Record<string, number>): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(EXAM_DATES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota
  }
}

// Synthétiseur audio partagé (zéro fuite d'AudioContext)
let sharedAudioCtx: AudioContext | null = null;
export function playSmartSound(
  type: "correct" | "partial" | "lose_move" | "incorrect" | "click",
  enabled: boolean
): void {
  if (!enabled || typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
      sharedAudioCtx = new AudioCtx();
    }
    const ctx = sharedAudioCtx;
    if (ctx.state === "suspended") void ctx.resume();

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    const now = ctx.currentTime;

    if (type === "correct") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.2);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.28);
    } else if (type === "partial" || type === "lose_move") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.setValueAtTime(310, now + 0.12);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.22);
    } else if (type === "incorrect") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(210, now);
      osc.frequency.linearRampToValueAtTime(150, now + 0.24);
      gain.gain.setValueAtTime(0.055, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.28);
    } else {
      osc.type = "sine";
      osc.frequency.setValueAtTime(560, now);
      gain.gain.setValueAtTime(0.025, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.start(now);
      osc.stop(now + 0.045);
    }
  } catch {
    // ignore autoplay policy
  }
}

export interface GenerateDeckRequest {
  title: string;
  content: string;
  count?: number;
  objectives?: string[];
  sourceType: SmartSourceType;
  sourceCourseId?: string | null;
  sourceSummaryId?: string | null;
  originalFile?: File | null;
  sourceFile?: File | null;
}

export function useSmartSession() {
  const [viewMode, setViewMode] = useState<SmartViewMode>("builder");
  const [decks, setDecks] = useState<SmartDeck[]>([]);
  const decksRef = useRef<SmartDeck[]>(decks);
  decksRef.current = decks;
  const [isLoadingDecks, setIsLoadingDecks] = useState<boolean>(true);
  const [remSummaries, setRemSummaries] = useState<SavedRemSummaryItem[]>([]);
  const [activeDeckId, setActiveDeckId] = useState<string | null>(null);
  const [ephemeralDemoDeck, setEphemeralDemoDeck] = useState<SmartDeck | null>(null);
  const [config, setConfig] = useState<SmartFlashcardConfig>(DEFAULT_SMART_CONFIG);
  const [quotaInfo, setQuotaInfo] = useState<SmartQuotaInfo | null>(null);

  // Exam Date J-X & Sprint 48h
  const [examDatesByDeckId, setExamDatesByDeckId] = useState<Record<string, number>>(
    () => loadExamDatesMap()
  );
  const [cramMode48h, setCramMode48h] = useState<boolean>(false);

  // Génération IA & Track par section
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generatingSectionId, setGeneratingSectionId] = useState<string | null>(null);
  const [isExpandingSession, setIsExpandingSession] = useState<boolean>(false);
  const [expandingDelta, setExpandingDelta] = useState<number>(0);
  const [generationError, setGenerationError] = useState<SmartGenerationError | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Arène & pile Undo Ctrl+Z
  const [activeSectionFilterId, setActiveSectionFilterId] = useState<string | null>(null);
  const [sessionQueue, setSessionQueue] = useState<SmartSessionStep[]>([]);
  const [stepIdx, setStepIdx] = useState<number>(0);
  const [sessionLogs, setSessionLogs] = useState<SmartSessionLog[]>([]);
  const [movesLeft, setMovesLeft] = useState<number>(DEFAULT_SMART_CONFIG.maxMovesPerCard);
  const [movesUsed, setMovesUsed] = useState<number>(0);
  const [evalState, setEvalState] = useState<SmartEvalState>("idle");
  const [attemptFeedback, setAttemptFeedback] = useState<string | null>(null);
  const [hintRevealed, setHintRevealed] = useState<boolean>(false);
  const [showDeepDive, setShowDeepDive] = useState<boolean>(false);
  const [cardConfidence, setCardConfidence] = useState<SmartConfidenceLevel | null>(null);
  const [lastOutcomeConvictionError, setLastOutcomeConvictionError] = useState<boolean>(false);
  const [transientConfidenceNotice, setTransientConfidenceNotice] = useState<string | null>(null);
  const cardShownAtRef = useRef<number>(Date.now());
  const pendingReviewLogRef = useRef<SmartReviewLogEntry | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [undoStack, setUndoStack] = useState<ReviewUndoSnapshot[]>([]);

  const flushPendingReviewLog = useCallback(() => {
    const pending = pendingReviewLogRef.current;
    if (!pending) return;
    pendingReviewLogRef.current = null;
    void appendReviewLog(pending);
  }, []);

  useEffect(() => {
    return () => {
      flushPendingReviewLog();
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, [flushPendingReviewLog]);

  // Historique infini des sessions par Grand Chapitre (clé = deckId)
  const [chapterSessionsByDeck, setChapterSessionsByDeck] = useState<
    Record<string, SmartChapterSessionRecord[]>
  >({});
  const [activeChapterSessionMeta, setActiveChapterSessionMeta] = useState<{
    chapterId: string;
    sessionNumber: number;
    angleId: CognitiveAngleId;
    requestedCount: number;
    cardIds: string[];
  } | null>(null);

  // Chargement initial isolé par utilisateur
  useEffect(() => {
    let mounted = true;
    Promise.all([loadUserSmartDecks(), fetchUserRemSummaries(30)]).then(
      async ([loadedDecks, loadedSummaries]) => {
        if (!mounted) return;
        setDecks(loadedDecks);
        setRemSummaries(loadedSummaries);
        if (loadedDecks.length > 0) {
          setActiveDeckId(loadedDecks[0].id);
          const loadedChapterSessions = await loadChapterSessionsForDecks(
            loadedDecks.map((d) => d.id)
          );
          if (mounted) {
            setChapterSessionsByDeck(loadedChapterSessions);
          }
        }
        if (mounted) {
          setIsLoadingDecks(false);
        }
      }
    );
    return () => {
      mounted = false;
    };
  }, []);

  const activeDeck = useMemo(
    () =>
      ephemeralDemoDeck && ephemeralDemoDeck.id === activeDeckId
        ? ephemeralDemoDeck
        : decks.find((d) => d.id === activeDeckId) || decks[0] || null,
    [ephemeralDemoDeck, decks, activeDeckId]
  );

  const activeDeckChapterSessions = useMemo(
    () => (activeDeck ? chapterSessionsByDeck[activeDeck.id] || [] : []),
    [activeDeck, chapterSessionsByDeck]
  );

  const activeExamDateMs = useMemo(
    () => (activeDeck ? examDatesByDeckId[activeDeck.id] ?? null : null),
    [activeDeck, examDatesByDeckId]
  );

  const currentStep = sessionQueue[stepIdx] ?? null;

  // Source Pin 0 crédit : localise la page + extrait exact du prof pour la carte courante
  const currentSourcePin: CardSourcePin | null = useMemo(() => {
    if (!activeDeck || !currentStep) return null;
    const section =
      activeDeck.sections?.find((s) => s.id === currentStep.card.sectionId) ||
      activeDeck.sections?.find((s) => s.title === currentStep.card.courseSection);
    return resolveCardSourcePin(
      currentStep.card.keywords,
      currentStep.card.answer,
      section
    );
  }, [activeDeck, currentStep]);

  const setExamDateForDeck = useCallback((deckId: string, examDateMs: number | null) => {
    setExamDatesByDeckId((prev) => {
      const next = { ...prev };
      if (examDateMs === null) delete next[deckId];
      else next[deckId] = examDateMs;
      saveExamDatesMap(next);
      return next;
    });
  }, []);

  const resetCardTurn = useCallback(
    (maxMoves = config.maxMovesPerCard) => {
      setMovesLeft(maxMoves);
      setMovesUsed(0);
      setEvalState("idle");
      setAttemptFeedback(null);
      setHintRevealed(false);
      setShowDeepDive(false);
      setCardConfidence(null);
      setLastOutcomeConvictionError(false);
      cardShownAtRef.current = Date.now();
    },
    [config.maxMovesPerCard]
  );

  // Démarrer un chapitre exemple éphémère (0 -> 1, jamais persisté ni utilisé en fallback IA)
  const startDemoSession = useCallback(
    (demoDeck: SmartDeck) => {
      const taggedDemo: SmartDeck = { ...demoDeck, isEphemeralDemo: true };
      const demoConfig: SmartFlashcardConfig = {
        ...config,
        cardsPerCycle: Math.max(4, taggedDemo.cards.length),
      };
      const queue = buildSessionQueue(taggedDemo, demoConfig);
      if (queue.length === 0) return;

      flushPendingReviewLog();
      setTransientConfidenceNotice(null);
      setActiveChapterSessionMeta(null);
      setEphemeralDemoDeck(taggedDemo);
      setActiveDeckId(taggedDemo.id);
      setActiveSectionFilterId(taggedDemo.sections[0]?.id ?? null);
      setSessionQueue(queue);
      setStepIdx(0);
      setSessionLogs([]);
      setUndoStack([]);
      resetCardTurn(demoConfig.maxMovesPerCard);
      setViewMode("arena");
    },
    [config, flushPendingReviewLog, resetCardTurn]
  );

  // Ouvrir le paquet maître d'une leçon (vue Track vertical)
  const openDeckDetail = useCallback(
    (deck: SmartDeck) => {
      flushPendingReviewLog();
      setTransientConfidenceNotice(null);
      setEphemeralDemoDeck(null);
      setActiveDeckId(deck.id);
      setActiveSectionFilterId(null);
      setViewMode("deck_detail");
    },
    [flushPendingReviewLog]
  );

  // Démarrer une session (tout le paquet avec dispersion anti-indice, ou une section précise, ou une remédiation)
  const startSession = useCallback(
    (
      deck: SmartDeck,
      options?: {
        customConfig?: SmartFlashcardConfig;
        onlyCardIds?: string[];
        sectionId?: string | null;
        cramMode?: boolean;
      }
    ) => {
      const effectiveCfg = options?.customConfig ?? config;
      const sectionId = options?.sectionId ?? null;

      let targetCardIds = options?.onlyCardIds;
      if (!targetCardIds && sectionId) {
        targetCardIds = deck.cards
          .filter((c) => c.sectionId === sectionId)
          .map((c) => c.id);
      }

      let queue = buildSessionQueue(deck, effectiveCfg, {
        onlyCardIds: targetCardIds,
      });

      // Dispersion des cartes sœurs lorsque la session couvre plusieurs sections (hors ordre chronologique strict)
      if (!sectionId && effectiveCfg.sortBy !== "chronological_course") {
        queue = disperseSiblingSteps(queue);
      }

      if (queue.length === 0) return;

      if (options?.cramMode !== undefined) {
        setCramMode48h(options.cramMode);
      }
      flushPendingReviewLog();
      setTransientConfidenceNotice(null);
      if (!deck.isEphemeralDemo) {
        setEphemeralDemoDeck(null);
      }
      setActiveDeckId(deck.id);
      setActiveSectionFilterId(sectionId);
      setSessionQueue(queue);
      setStepIdx(0);
      setSessionLogs([]);
      setUndoStack([]);
      resetCardTurn(effectiveCfg.maxMovesPerCard);
      setViewMode("arena");
    },
    [config, resetCardTurn]
  );

  const studyWholeDeck = useCallback(
    (deck: SmartDeck, options?: { customConfig?: SmartFlashcardConfig; cramMode?: boolean }) => {
      setActiveChapterSessionMeta(null);
      startSession(deck, {
        customConfig: options?.customConfig,
        sectionId: null,
        cramMode: options?.cramMode,
      });
    },
    [startSession]
  );

  const studyDeckSection = useCallback(
    (deck: SmartDeck, sectionId: string) => {
      setActiveChapterSessionMeta(null);
      startSession(deck, { sectionId });
    },
    [startSession]
  );

  const replayChapterSession = useCallback(
    (deck: SmartDeck, rec: SmartChapterSessionRecord) => {
      const existingCardIdSet = new Set(deck.cards.map((c) => c.id));
      const validIds = rec.cardIds.filter((id) => existingCardIdSet.has(id));
      setActiveChapterSessionMeta(null);
      if (validIds.length > 0) {
        startSession(deck, {
          sectionId: rec.chapterId,
          onlyCardIds: validIds,
          customConfig: {
            ...config,
            cardsPerCycle: Math.max(config.cardsPerCycle, validIds.length),
          },
        });
      } else {
        startSession(deck, { sectionId: rec.chapterId });
      }
    },
    [config, startSession]
  );

  // Génération d'une session inédite #N sur un Grand Chapitre
  // Synchronise les réglages Smart choisis dans la modale et exécute le Renouveau Perpétuel en silence
  const generateChapterSession = useCallback(
    async (
      params: { chapter: SmartDeckSection } & SmartChapterGenerationPayload
    ) => {
      if (!activeDeck) return;
      const {
        chapter,
        count,
        enabledModalities,
        engineMode,
        maxMovesPerCard,
        masteryLoop,
      } = params;

      // 1. Applique et mémorise immédiatement les réglages choisis dans la modale Smart
      const sessionConfig: SmartFlashcardConfig = {
        ...config,
        cardsPerCycle: count,
        enabledModalities,
        engineMode,
        maxMovesPerCard,
        masteryLoop,
      };
      setConfig(sessionConfig);

      // 2. Renouveau perpétuel + balayage exhaustif des unités atomiques en arrière-plan
      const chapterCards = activeDeck.cards.filter((c) => c.sectionId === chapter.id);
      const doneSessions = activeDeckChapterSessions.filter(
        (s) => s.chapterId === chapter.id
      ).length;

      const noveltyPlan = buildPerpetualNoveltyPlan({
        chapter,
        existingChapterCards: chapterCards,
        deckExcludedPrompts: activeDeck.excludedPrompts || [],
        progressMap: activeDeck.progress,
        completedSessionsCount: doneSessions,
      });

      const coverageState = computeChapterCoverageState(chapter, chapterCards);
      const coveragePlan = selectTargetUnitsForNextSession({
        coverage: coverageState,
        chapterCards,
        progressMap: activeDeck.progress,
        requestedCount: count,
      });
      const scopedContent =
        coveragePlan.scopedContentForAi.trim().length >= 30
          ? coveragePlan.scopedContentForAi
          : chapter.content;
      const targetUnitIds = coveragePlan.targetUnits.map((u) => u.id);

      setGeneratingSectionId(chapter.id);
      setGenerationError(null);
      const controller = new AbortController();
      const jobId = `smart-chap-${chapter.id}-${Date.now()}`;

      generationTracker.startJob({
        id: jobId,
        kind: "smart_flashcards",
        title: `${chapter.title} · Session #${noveltyPlan.sessionNumber}`,
        stepLabel: `Génération de ${count} Smart Flashcards…`,
        pct: 22,
        targetCount: count,
        targetRoute: "/smart-flashcards",
        onCancel: () => controller.abort(),
        onRetry: () => {
          void generateChapterSession(params);
        },
      });

      try {
        const res = await generateSmartDeckFromCourse({
          courseId: activeDeck.sourceCourseId || undefined,
          title: activeDeck.title,
          content: scopedContent,
          sectionTitle: chapter.title,
          targetUnitIds,
          noveltyDirective:
            coveragePlan.mode === "coverage_sweep"
              ? COVERAGE_SWEEP_DIRECTIVE
              : noveltyPlan.noveltyPromptDirective,
          enabledModalities,
          count,
          previousQuestions: noveltyPlan.excludedPrompts,
          targetDifficulty:
            coveragePlan.mode === "coverage_sweep"
              ? 2
              : noveltyPlan.angle.targetDifficulty,
          signal: controller.signal,
          onProgress: (ev) => {
            generationTracker.updateJob(jobId, {
              readyCount: ev.readyCount,
              targetCount: ev.targetCount,
              pct: ev.pct,
              stepLabel: ev.stepLabel,
            });
          },
        });

        if (controller.signal.aborted) {
          generationTracker.dismissJob(jobId);
          return;
        }

        if (res.quota) setQuotaInfo(res.quota);

        const taggedCards = ensureCardsTaggedWithUnits(
          res.cards,
          coveragePlan.targetUnits
        );

        generationTracker.updateJob(jobId, {
          stepLabel: "Intégration dans le paquet et calibration FSRS-6…",
          pct: 84,
          readyCount: taggedCards.length,
        });

        const latestActiveDeck = decksRef.current.find((d) => d.id === activeDeck.id);
        if (!latestActiveDeck) {
          generationTracker.dismissJob(jobId);
          return;
        }
        const mergedDeck = await mergeSectionCardsIntoDeck({
          existingDeck: latestActiveDeck,
          sectionId: chapter.id,
          newCards: taggedCards,
        });

        setDecks((prev) => prev.map((d) => (d.id === mergedDeck.id ? mergedDeck : d)));
        const newCardIds = mergedDeck.cards
          .slice(latestActiveDeck.cards.length)
          .map((c) => c.id);

        setActiveChapterSessionMeta({
          chapterId: chapter.id,
          sessionNumber: noveltyPlan.sessionNumber,
          angleId: noveltyPlan.angle.id,
          requestedCount: count,
          cardIds: newCardIds,
        });

        generationTracker.completeJob(jobId, {
          title: `${chapter.title} · #${noveltyPlan.sessionNumber}`,
          stepLabel: `${newCardIds.length} Smart Flashcards prêtes`,
          readyCount: newCardIds.length,
          targetCount: count,
          targetRoute: "/smart-flashcards",
        });

        // 3. Démarre la session avec exactement les formats, coups et moteur choisis dans la modale
        if (newCardIds.length > 0) {
          startSession(mergedDeck, {
            sectionId: chapter.id,
            onlyCardIds: newCardIds,
            customConfig: sessionConfig,
          });
        }
      } catch (err: unknown) {
        if (controller.signal.aborted) {
          generationTracker.dismissJob(jobId);
          return;
        }
        const typedErr =
          err instanceof SmartGenerationError
            ? err
            : new SmartGenerationError(
                err instanceof Error ? err.message : "Erreur de génération.",
                "NETWORK_ERROR"
              );
        setGenerationError(typedErr);
        generationTracker.failJob(jobId, typedErr.message);
        throw typedErr;
      } finally {
        setGeneratingSectionId(null);
      }
    },
    [activeDeck, activeDeckChapterSessions, config, startSession]
  );

  // Génération ciblée sur UNE section -> fusionnée dans le MÊME paquet maître
  const generateCardsForSection = useCallback(
    async (
      deck: SmartDeck,
      section: SmartDeckSection,
      requestedCount: number,
      autoLaunch = true
    ): Promise<SmartCard[]> => {
      setGeneratingSectionId(section.id);
      setGenerationError(null);

      const controller = new AbortController();
      const jobId = `smart-sec-${Date.now()}`;
      generationTracker.startJob({
        id: jobId,
        kind: "smart_flashcards",
        title: `${deck.title} · ${section.title}`,
        stepLabel: `Génération de ${requestedCount} cartes inédites…`,
        pct: 25,
        targetCount: requestedCount,
        targetRoute: "/smart-flashcards",
        onCancel: () => controller.abort(),
        onRetry: () => {
          void generateCardsForSection(deck, section, requestedCount, autoLaunch);
        },
      });

      try {
        const chapterCards = deck.cards.filter((c) => c.sectionId === section.id);
        const coverageState = computeChapterCoverageState(section, chapterCards);
        const coveragePlan = selectTargetUnitsForNextSession({
          coverage: coverageState,
          chapterCards,
          progressMap: deck.progress,
          requestedCount,
        });
        const scopedContent =
          coveragePlan.scopedContentForAi.trim().length >= 30
            ? coveragePlan.scopedContentForAi
            : section.content;
        const targetUnitIds = coveragePlan.targetUnits.map((u) => u.id);

        const excluded = Array.from(
          new Set([
            ...(deck.excludedPrompts || []),
            ...deck.cards.map((c) => c.prompt.trim()),
          ])
        );

        const res = await generateSmartDeckFromCourse({
          courseId: deck.sourceCourseId || undefined,
          title: deck.title,
          content: scopedContent,
          sectionTitle: section.title,
          targetUnitIds,
          noveltyDirective:
            coveragePlan.mode === "coverage_sweep"
              ? COVERAGE_SWEEP_DIRECTIVE
              : undefined,
          enabledModalities: config.enabledModalities,
          count: requestedCount,
          previousQuestions: excluded,
          targetDifficulty: 2,
          signal: controller.signal,
          onProgress: (ev) => {
            generationTracker.updateJob(jobId, {
              readyCount: ev.readyCount,
              targetCount: ev.targetCount,
              pct: ev.pct,
              stepLabel: ev.stepLabel,
            });
          },
        });

        if (controller.signal.aborted) {
          generationTracker.dismissJob(jobId);
          return [];
        }

        if (res.quota) setQuotaInfo(res.quota);

        const taggedCards = ensureCardsTaggedWithUnits(
          res.cards,
          coveragePlan.targetUnits
        );

        const latestDeck = decksRef.current.find((d) => d.id === deck.id);
        if (!latestDeck) {
          generationTracker.dismissJob(jobId);
          return [];
        }
        const mergedDeck = await mergeSectionCardsIntoDeck({
          existingDeck: latestDeck,
          sectionId: section.id,
          newCards: taggedCards,
        });

        setDecks((prev) =>
          prev.map((d) => (d.id === mergedDeck.id ? mergedDeck : d))
        );

        const addedCards = mergedDeck.cards.slice(latestDeck.cards.length);
        generationTracker.completeJob(jobId, {
          title: section.title,
          stepLabel: `${addedCards.length} cartes ajoutées au paquet`,
          readyCount: addedCards.length,
          targetCount: requestedCount,
          targetRoute: "/smart-flashcards",
        });

        if (autoLaunch && addedCards.length > 0) {
          startSession(mergedDeck, {
            sectionId: section.id,
            onlyCardIds: addedCards.map((c) => c.id),
            customConfig: {
              ...config,
              cardsPerCycle: Math.max(config.cardsPerCycle, addedCards.length),
            },
          });
        }
        return addedCards;
      } catch (err: unknown) {
        if (controller.signal.aborted) {
          generationTracker.dismissJob(jobId);
          return [];
        }
        const typedErr =
          err instanceof SmartGenerationError
            ? err
            : new SmartGenerationError(
                err instanceof Error ? err.message : "Erreur de génération de section.",
                "NETWORK_ERROR"
              );
        setGenerationError(typedErr);
        generationTracker.failJob(jobId, typedErr.message);
        throw typedErr;
      } finally {
        setGeneratingSectionId(null);
      }
    },
    [config, startSession]
  );

  // Création ou réutilisation du Paquet Maître unique d'une leçon (Track Hybride 2 passes)
  const generateAndStartDeck = useCallback(
    async (req: GenerateDeckRequest): Promise<SmartDeck | null> => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const attachedFile = req.originalFile ?? req.sourceFile ?? null;
      const requestedCount = Math.max(1, Math.min(24, Math.floor(req.count ?? config.cardsPerCycle)));
      if (req.count && req.count !== config.cardsPerCycle) {
        setConfig((prev) => ({ ...prev, cardsPerCycle: requestedCount }));
      }
      const jobId = `smart-fc-${Date.now()}`;
      setIsGenerating(true);
      setGenerationError(null);

      generationTracker.startJob({
        id: jobId,
        kind: "smart_flashcards",
        title: req.title,
        stepLabel: "Découpage du plan de la leçon…",
        pct: 15,
        targetCount: requestedCount,
        targetRoute: "/smart-flashcards",
        onCancel: () => controller.abort(),
        onRetry: () => {
          void generateAndStartDeck(req);
        },
      });

      try {
        const lessonKey = normalizeLessonKey({
          sourceCourseId: req.sourceCourseId,
          sourceSummaryId: req.sourceSummaryId,
          title: req.title,
        });

        // 1. Vérifie si un paquet maître existe déjà pour cette leçon (zéro doublon !)
        const existingDeck = decks.find((d) => d.lessonKey === lessonKey);
        const sections =
          existingDeck?.sections && existingDeck.sections.length > 0
            ? existingDeck.sections
            : await buildHybridLessonTrack(req.content, req.title);

        // Cible la 1re section non encore générée (ou la section 1)
        const targetSection =
          sections.find(
            (s) => !existingDeck || !existingDeck.cards.some((c) => c.sectionId === s.id)
          ) || sections[0];

        generationTracker.updateJob(jobId, {
          stepLabel: `Génération de ${requestedCount} cartes sur « ${targetSection.title} »…`,
          pct: 42,
        });

        const excluded = existingDeck
          ? Array.from(
              new Set([
                ...(existingDeck.excludedPrompts || []),
                ...existingDeck.cards.map((c) => c.prompt.trim()),
              ])
            )
          : [];

        let resolvedCourseId = req.sourceCourseId ?? null;
        if (!isCourseUuid(resolvedCourseId) && attachedFile) {
          const createdCloudId = await ensureCloudCourseAndConvert({
            title: req.title,
            content: req.content,
            file: attachedFile,
          });
          if (createdCloudId) resolvedCourseId = createdCloudId;
        }

        const existingSectionCards = existingDeck
          ? existingDeck.cards.filter((c) => c.sectionId === targetSection.id)
          : [];
        const coverageState = computeChapterCoverageState(
          targetSection,
          existingSectionCards
        );
        const coveragePlan = selectTargetUnitsForNextSession({
          coverage: coverageState,
          chapterCards: existingSectionCards,
          progressMap: existingDeck?.progress || {},
          requestedCount,
        });
        const scopedContent =
          coveragePlan.scopedContentForAi.trim().length >= 30
            ? coveragePlan.scopedContentForAi
            : targetSection.content;
        const targetUnitIds = coveragePlan.targetUnits.map((u) => u.id);

        const result = await generateSmartDeckFromCourse({
          courseId: resolvedCourseId || undefined,
          title: req.title,
          content: scopedContent,
          sectionTitle: targetSection.title,
          targetUnitIds,
          noveltyDirective:
            coveragePlan.mode === "coverage_sweep"
              ? COVERAGE_SWEEP_DIRECTIVE
              : undefined,
          enabledModalities: config.enabledModalities,
          count: requestedCount,
          objectives: req.objectives,
          previousQuestions: excluded,
          targetDifficulty: 2,
          signal: controller.signal,
          onProgress: (ev) => {
            generationTracker.updateJob(jobId, {
              readyCount: ev.readyCount,
              targetCount: ev.targetCount,
              pct: ev.pct,
              stepLabel: ev.stepLabel,
            });
          },
        });

        if (result.quota) setQuotaInfo(result.quota);

        const unitTaggedCards = ensureCardsTaggedWithUnits(
          result.cards,
          coveragePlan.targetUnits
        );

        const now = Date.now();
        const latestExistingDeck = existingDeck
          ? decksRef.current.find((d) => d.id === existingDeck.id) ?? existingDeck
          : undefined;
        let savedDeck: SmartDeck;

        if (latestExistingDeck) {
          savedDeck = await mergeSectionCardsIntoDeck({
            existingDeck: {
              ...latestExistingDeck,
              sections,
            },
            sectionId: targetSection.id,
            newCards: unitTaggedCards,
          });
        } else {
          const deckId = generateUuid();
          const taggedCards: SmartCard[] = unitTaggedCards.map((c, idx) => ({
            ...c,
            deckId,
            sectionId: targetSection.id,
            courseSection: targetSection.title,
            position: idx,
          }));

          const initializedSections: SmartDeckSection[] = sections.map((sec) =>
            sec.id === targetSection.id
              ? { ...sec, status: "generated", generatedCount: taggedCards.length }
              : sec
          );

          const draftDeck: SmartDeck = {
            id: deckId,
            lessonKey,
            title: req.title.trim() || "Paquet Smart",
            subjectTag: result.detectedSubject,
            sourceType: req.sourceType,
            sourceCourseId: resolvedCourseId,
            sourceSummaryId: req.sourceSummaryId ?? null,
            sections: initializedSections,
            excludedPrompts: taggedCards.map((c) => c.prompt.trim()),
            sourceFileMeta: attachedFile
              ? {
                  fileName: attachedFile.name,
                  mimeType: attachedFile.type || "application/octet-stream",
                  isPdf:
                    attachedFile.type === "application/pdf" ||
                    attachedFile.name.toLowerCase().endsWith(".pdf"),
                }
              : null,
            sessionsCompleted: 0,
            averageMastery: 0,
            lastStudiedAt: now,
            createdAt: now,
            updatedAt: now,
            cards: taggedCards,
            progress: {},
          };

          savedDeck = await saveSmartDeck(draftDeck);
        }

        // Sauvegarde du PDF / fichier original dans IndexedDB pour le panneau latéral natif
        if (attachedFile) {
          const { data } = await supabase.auth.getSession();
          const uid = data.session?.user?.id;
          if (uid) {
            await saveDeckSourceFile(uid, savedDeck.id, attachedFile);
          }
        }

        setDecks((prev) => [savedDeck, ...prev.filter((d) => d.id !== savedDeck.id)]);

        const freshlyAddedIds = latestExistingDeck
          ? savedDeck.cards.slice(latestExistingDeck.cards.length).map((c) => c.id)
          : savedDeck.cards.map((c) => c.id);

        const doneForTarget = (chapterSessionsByDeck[savedDeck.id] || []).filter(
          (s) => s.chapterId === targetSection.id
        ).length;
        setActiveChapterSessionMeta({
          chapterId: targetSection.id,
          sessionNumber: doneForTarget + 1,
          angleId: "fundamentals",
          requestedCount,
          cardIds: freshlyAddedIds,
        });

        generationTracker.completeJob(jobId, {
          title: savedDeck.title,
          stepLabel: `${freshlyAddedIds.length} cartes prêtes · ${targetSection.title}`,
          readyCount: freshlyAddedIds.length,
          targetCount: requestedCount,
          targetRoute: "/smart-flashcards",
        });

        startSession(savedDeck, {
          sectionId: targetSection.id,
          onlyCardIds: freshlyAddedIds,
          customConfig: {
            ...config,
            cardsPerCycle: Math.max(requestedCount, freshlyAddedIds.length),
          },
        });
        return savedDeck;
      } catch (err: unknown) {
        if (controller.signal.aborted) {
          generationTracker.dismissJob(jobId);
          return null;
        }
        const typedErr =
          err instanceof SmartGenerationError
            ? err
            : new SmartGenerationError(
                err instanceof Error ? err.message : "Erreur de génération.",
                "NETWORK_ERROR"
              );
        setGenerationError(typedErr);
        generationTracker.failJob(jobId, typedErr.message);
        throw typedErr;
      } finally {
        setIsGenerating(false);
        abortControllerRef.current = null;
      }
    },
    [decks, chapterSessionsByDeck, config.cardsPerCycle, config.enabledModalities, startSession]
  );

  // Application À CHAUD des paramètres (avant et pendant la session : 4/8/12/16, modalités, ordre, moteur)
  const applyConfigLive = useCallback(
    async (nextConfig: SmartFlashcardConfig) => {
      setConfig(nextConfig);
      if (viewMode !== "arena" || !activeDeck) return;

      if (evalState === "idle") {
        setMovesLeft(Math.max(1, nextConfig.maxMovesPerCard - movesUsed));
      }

      const prefixEnd = evalState === "idle" ? stepIdx : stepIdx + 1;
      const answeredPrefix = sessionQueue.slice(0, prefixEnd);
      const pendingRemediationSteps = sessionQueue
        .slice(prefixEnd)
        .filter((s) => s.isRemediationPass);
      const answeredBaseCount = answeredPrefix.filter((s) => !s.isRemediationPass).length;
      const answeredCardIds = new Set(answeredPrefix.map((s) => s.card.id));

      const scopedCards = activeSectionFilterId
        ? activeDeck.cards.filter((c) => c.sectionId === activeSectionFilterId)
        : activeDeck.cards;

      const remainingTarget = Math.max(0, nextConfig.cardsPerCycle - answeredBaseCount);
      const candidateRemaining = scopedCards.filter((c) => !answeredCardIds.has(c.id));

      let rebuiltTail =
        remainingTarget > 0 && candidateRemaining.length > 0
          ? buildSessionQueue(
              { ...activeDeck, cards: candidateRemaining },
              { ...nextConfig, cardsPerCycle: remainingTarget }
            )
          : [];
      if (!activeSectionFilterId && nextConfig.sortBy !== "chronological_course") {
        rebuiltTail = disperseSiblingSteps(rebuiltTail);
      }

      let nextQueue = [...answeredPrefix, ...rebuiltTail];
      for (const remStep of pendingRemediationSteps) {
        nextQueue = insertRemediationStepWithSpacing(nextQueue, stepIdx, remStep);
      }
      setSessionQueue(nextQueue);
      if (nextQueue.length > 0 && stepIdx >= nextQueue.length) {
        setStepIdx(nextQueue.length - 1);
      }

      // Jamais d'expansion IA ni de sauvegarde en base sur un chapitre exemple éphémère
      if (activeDeck.isEphemeralDemo) return;

      // Si l'utilisateur augmente le nombre (ex. 8 -> 12) et qu'il manque des cartes de base -> génération en direct du delta
      const baseCountInNextQueue = nextQueue.filter((s) => !s.isRemediationPass).length;
      const deficit = nextConfig.cardsPerCycle - baseCountInNextQueue;
      if (deficit > 0) {
        const targetSection =
          activeDeck.sections?.find((s) => s.id === activeSectionFilterId) ||
          activeDeck.sections?.find((s) => s.id === currentStep?.card.sectionId) ||
          activeDeck.sections?.[0];

        if (!targetSection) return;

        setIsExpandingSession(true);
        setExpandingDelta(deficit);
        try {
          const addedCards = await generateCardsForSection(
            activeDeck,
            targetSection,
            deficit,
            false
          );
          if (addedCards.length > 0) {
            setActiveChapterSessionMeta((prev) => {
              if (!prev || prev.chapterId !== targetSection.id) return prev;
              const nextCardIds = Array.from(
                new Set([...prev.cardIds, ...addedCards.map((c) => c.id)])
              );
              return {
                ...prev,
                requestedCount: Math.max(prev.requestedCount, nextConfig.cardsPerCycle),
                cardIds: nextCardIds,
              };
            });
            const extraSteps = buildSessionQueue(
              { ...activeDeck, cards: addedCards },
              { ...nextConfig, cardsPerCycle: addedCards.length }
            );
            setSessionQueue((prev) => [...prev, ...extraSteps]);
          }
        } finally {
          setIsExpandingSession(false);
          setExpandingDelta(0);
        }
      }
    },
    [
      viewMode,
      activeDeck,
      evalState,
      movesUsed,
      sessionQueue,
      stepIdx,
      activeSectionFilterId,
      currentStep,
      generateCardsForSection,
    ]
  );

  // Révélation d'un Smart Hint (H)
  const revealHint = useCallback(() => {
    if (evalState !== "idle" || hintRevealed) return;
    playSmartSound("click", config.soundEffects);
    setHintRevealed(true);
  }, [evalState, hintRevealed, config.soundEffects]);

  // Validation FSRS-6 (avec Exam Cap + Cram 48h + Snapshot Undo + Mastery Loop)
  const commitCardOutcome = useCallback(
    (
      finalStatus: "correct" | "partial" | "incorrect",
      movesTaken: number,
      explicitRating?: FsrsRating
    ): SmartSessionLog | null => {
      if (!activeDeck || !currentStep) return null;

      const card = currentStep.card;
      const now = Date.now();
      const priorProg = activeDeck.progress[card.id] ?? null;
      const baseProg =
        priorProg ?? createInitialProgress(card.id, activeDeck.id, card.difficulty, now);

      const activeConfidence: SmartConfidenceLevel | null = config.confidenceMode
        ? cardConfidence
        : null;
      const convictionError = isConvictionError(finalStatus, activeConfidence);
      const responseTimeMs = Math.max(0, now - cardShownAtRef.current);

      const rating = mapOutcomeToFsrsRating({
        status: finalStatus,
        movesUsed: movesTaken,
        hintUsed: hintRevealed,
        wasRemediation: currentStep.isRemediationPass,
        explicitRating,
        confidence: activeConfidence,
      });

      const { nextProgress, scheduledDays, dueAt } = scheduleSmartReviewWithExamCap(
        baseProg,
        rating,
        {
          examDateMs: activeExamDateMs,
          cramMode48h,
          desiredRetention: config.desiredRetention,
          convictionError,
        },
        now
      );

      const usedModalities = nextProgress.usedModalities.includes(currentStep.modality)
        ? nextProgress.usedModalities
        : [...nextProgress.usedModalities, currentStep.modality];

      const nextTier: 1 | 2 | 3 = cramMode48h
        ? baseProg.currentTier
        : finalStatus === "correct" && !currentStep.isRemediationPass && activeConfidence !== "guess"
        ? (Math.min(3, baseProg.currentTier + 1) as 1 | 2 | 3)
        : finalStatus === "incorrect"
        ? (Math.max(1, baseProg.currentTier - 1) as 1 | 2 | 3)
        : baseProg.currentTier;

      const enrichedProgress = {
        ...nextProgress,
        usedModalities,
        lastModality: currentStep.modality,
        currentTier: nextTier,
        timesCorrect: baseProg.timesCorrect + (finalStatus === "correct" ? 1 : 0),
        timesFailed: baseProg.timesFailed + (finalStatus === "incorrect" ? 1 : 0),
      };

      setLastOutcomeConvictionError(convictionError);

      if (activeDeck.isEphemeralDemo) {
        setEphemeralDemoDeck((prev) =>
          prev
            ? {
                ...prev,
                lastStudiedAt: now,
                progress: { ...prev.progress, [card.id]: enrichedProgress },
              }
            : prev
        );
      } else {
        setDecks((prev) =>
          prev.map((d) =>
            d.id === activeDeck.id
              ? {
                  ...d,
                  lastStudiedAt: now,
                  progress: { ...d.progress, [card.id]: enrichedProgress },
                }
              : d
          )
        );
      }
      if (!cramMode48h && !activeDeck.isEphemeralDemo) {
        void persistCardProgress(activeDeck.id, enrichedProgress);
        // Vide le journal de la carte précédente avant d'armer celui-ci (évite les lignes fantômes en cas de Ctrl+Z)
        flushPendingReviewLog();
        pendingReviewLogRef.current = {
          id: generateUuid(),
          cardId: card.id,
          deckId: activeDeck.id,
          rating,
          outcomeStatus: finalStatus,
          modality: currentStep.modality,
          confidence: activeConfidence,
          convictionError,
          responseTimeMs,
          hintUsed: hintRevealed,
          wasRemediation: currentStep.isRemediationPass,
          stabilityBefore: baseProg.stability,
          stabilityAfter: enrichedProgress.stability,
          scheduledDays,
          reviewedAt: now,
        };
      }

      if (!activeDeck.isEphemeralDemo) {
        recordStudyAction({
          type: "smart_flashcard_mastered",
          correct: finalStatus !== "incorrect",
          subjectKey: activeDeck.title,
        });
      }

      const logEntry: SmartSessionLog = {
        cardId: card.id,
        courseSection: card.courseSection,
        prompt: currentStep.effectivePrompt,
        modality: currentStep.modality,
        status: finalStatus,
        movesUsed: movesTaken,
        hintUsed: hintRevealed,
        wasRemediation: currentStep.isRemediationPass,
        confidence: activeConfidence,
        convictionError,
        responseTimeMs,
        nextDueAt: dueAt,
        scheduledDays,
      };

      setSessionLogs((prev) => [...prev, logEntry]);

      // Mastery Loop : calculé de manière synchrone pour capturer exactement addedRemediationStepKey dans le snapshot Undo
      const remediation =
        finalStatus === "incorrect" && config.masteryLoop
          ? buildMasteryRemediationStep({
              failedStep: currentStep,
              progress: enrichedProgress,
              config,
              currentQueueLength: sessionQueue.length,
            })
          : null;

      if (remediation) {
        setSessionQueue((prevQueue) =>
          insertRemediationStepWithSpacing(prevQueue, stepIdx, remediation)
        );
      }

      setUndoStack((prev) => [
        ...prev.slice(-19),
        {
          stepIdx,
          cardId: card.id,
          deckId: activeDeck.id,
          previousProgress: priorProg,
          addedRemediationStepKey: remediation?.stepKey ?? null,
          timestamp: now,
        },
      ]);

      return logEntry;
    },
    [
      activeDeck,
      currentStep,
      hintRevealed,
      cardConfidence,
      activeExamDateMs,
      cramMode48h,
      config,
      sessionQueue.length,
      stepIdx,
      flushPendingReviewLog,
    ]
  );

  // Annulation exacte Ctrl+Z (restaure l'état FSRS-6 + annule le journal en attente + retire une éventuelle réinjection Mastery Loop)
  const undoLastReview = useCallback((): boolean => {
    const last = undoStack[undoStack.length - 1];
    if (!last || !activeDeck || last.deckId !== activeDeck.id) return false;

    if (
      pendingReviewLogRef.current &&
      pendingReviewLogRef.current.cardId === last.cardId &&
      pendingReviewLogRef.current.reviewedAt === last.timestamp
    ) {
      pendingReviewLogRef.current = null;
    }

    playSmartSound("click", config.soundEffects);
    setUndoStack((prev) => prev.slice(0, -1));

    // Restaure la progression FSRS-6 exacte en mémoire & en base
    if (activeDeck.isEphemeralDemo) {
      setEphemeralDemoDeck((prev) => {
        if (!prev || prev.id !== last.deckId) return prev;
        const nextProgress = { ...prev.progress };
        if (last.previousProgress) nextProgress[last.cardId] = last.previousProgress;
        else delete nextProgress[last.cardId];
        return { ...prev, progress: nextProgress };
      });
    } else {
      setDecks((prev) =>
        prev.map((d) => {
          if (d.id !== last.deckId) return d;
          const nextProgress = { ...d.progress };
          if (last.previousProgress) {
            nextProgress[last.cardId] = last.previousProgress;
          } else {
            delete nextProgress[last.cardId];
          }
          return { ...d, progress: nextProgress };
        })
      );

      if (last.previousProgress && !cramMode48h) {
        void persistCardProgress(last.deckId, last.previousProgress);
      }
    }

    // Retire la carte de remédiation éventuellement ajoutée en fin de file
    if (last.addedRemediationStepKey) {
      setSessionQueue((prev) =>
        prev.filter((s) => s.stepKey !== last.addedRemediationStepKey)
      );
    }

    // Retire la dernière entrée de log et revient exactement sur la carte annulée
    setSessionLogs((prev) => prev.slice(0, -1));
    setStepIdx(last.stepIdx);
    resetCardTurn();
    return true;
  }, [undoStack, activeDeck, config.soundEffects, cramMode48h, resetCardTurn]);

  const registerWrongMove = useCallback(
    (feedbackHint: string, immediateFail = false) => {
      if (evalState !== "idle") return;
      const usedNow = movesUsed + 1;
      const remaining = immediateFail ? 0 : Math.max(0, movesLeft - 1);
      setMovesUsed(usedNow);
      setMovesLeft(remaining);

      if (remaining > 0) {
        playSmartSound("lose_move", config.soundEffects);
        setAttemptFeedback(
          `${feedbackHint} — ${remaining} essai${remaining > 1 ? "s" : ""} restant${remaining > 1 ? "s" : ""}.`
        );
      } else {
        playSmartSound("incorrect", config.soundEffects);
        setAttemptFeedback(null);
        setEvalState("incorrect");
        commitCardOutcome("incorrect", usedNow);
      }
    },
    [evalState, movesUsed, movesLeft, config.soundEffects, commitCardOutcome]
  );

  const registerSuccessMove = useCallback(
    (isPartial = false, explicitRating?: FsrsRating) => {
      if (evalState !== "idle") return;
      const usedNow = movesUsed + 1;
      setMovesUsed(usedNow);
      setAttemptFeedback(null);

      const finalStatus: "correct" | "partial" =
        isPartial || movesUsed > 0 || hintRevealed ? "partial" : "correct";
      setEvalState(finalStatus);
      playSmartSound(finalStatus, config.soundEffects);
      commitCardOutcome(finalStatus, usedNow, explicitRating);
    },
    [evalState, movesUsed, hintRevealed, config.soundEffects, commitCardOutcome]
  );

  const computeUniqueCardStats = useCallback((logs: SmartSessionLog[]) => {
    const firstAttemptByCard = new Map<string, SmartSessionLog>();
    const latestByCard = new Map<string, SmartSessionLog>();

    for (const log of logs) {
      if (!firstAttemptByCard.has(log.cardId)) firstAttemptByCard.set(log.cardId, log);
      latestByCard.set(log.cardId, log);
    }

    const totalUnique = firstAttemptByCard.size;
    let firstTryCorrect = 0;
    let partial = 0;
    let weak = 0;
    const convictionWeakIds: string[] = [];
    const regularWeakIds: string[] = [];

    for (const [cardId, firstLog] of firstAttemptByCard.entries()) {
      if (firstLog.status === "correct") firstTryCorrect += 1;
      else if (firstLog.status === "partial") {
        partial += 1;
        regularWeakIds.push(cardId);
      } else {
        weak += 1;
        if (firstLog.convictionError) convictionWeakIds.push(cardId);
        else regularWeakIds.push(cardId);
      }
    }
    const weakCardIds = [...convictionWeakIds, ...regularWeakIds];

    const masteryPct =
      totalUnique > 0
        ? Math.round(((firstTryCorrect + partial * 0.5) / totalUnique) * 100)
        : 0;

    return {
      totalUnique,
      firstTryCorrect,
      partial,
      weak,
      masteryPct,
      weakCardIds,
      resolvedInLoopCount: Array.from(latestByCard.values()).filter(
        (l) => l.wasRemediation && l.status !== "incorrect"
      ).length,
      convictionErrorsCount: logs.filter((l) => Boolean(l.convictionError)).length,
    };
  }, []);

  const finalizeSessionSummary = useCallback(
    (logsToScore: SmartSessionLog[]) => {
      flushPendingReviewLog();
      setTransientConfidenceNotice(null);
      if (!activeDeck || activeDeck.isEphemeralDemo) {
        setViewMode("summary");
        return;
      }
      const stats = computeUniqueCardStats(logsToScore);
      const nextSessions = activeDeck.sessionsCompleted + 1;

      setDecks((prev) =>
        prev.map((d) =>
          d.id === activeDeck.id
            ? {
                ...d,
                sessionsCompleted: nextSessions,
                averageMastery: stats.masteryPct,
                lastStudiedAt: Date.now(),
              }
            : d
        )
      );
      if (!cramMode48h) {
        void persistDeckSessionStats(activeDeck.id, nextSessions, stats.masteryPct);
      }

      if (activeChapterSessionMeta) {
        const newRecord: SmartChapterSessionRecord = {
          id: generateUuid(),
          chapterId: activeChapterSessionMeta.chapterId,
          sessionNumber: activeChapterSessionMeta.sessionNumber,
          angleId: activeChapterSessionMeta.angleId,
          cardIds: activeChapterSessionMeta.cardIds,
          requestedCount: activeChapterSessionMeta.requestedCount,
          scorePct: stats.masteryPct,
          firstTryCount: stats.firstTryCorrect,
          partialCount: stats.partial,
          weakCount: stats.weak,
          completedAt: Date.now(),
        };
        setChapterSessionsByDeck((prev) => ({
          ...prev,
          [activeDeck.id]: [newRecord, ...(prev[activeDeck.id] || [])],
        }));
        void persistChapterSessionRecord(activeDeck.id, newRecord);
        setActiveChapterSessionMeta(null);
      }

      setViewMode("summary");
    },
    [activeDeck, activeChapterSessionMeta, computeUniqueCardStats, cramMode48h, flushPendingReviewLog]
  );

  const submitDirectFsrsRating = useCallback(
    (rating: FsrsRating) => {
      if (!activeDeck || !currentStep) return;
      const status: "correct" | "partial" | "incorrect" =
        rating === 1 ? "incorrect" : rating === 2 ? "partial" : "correct";
      playSmartSound(status === "incorrect" ? "incorrect" : "correct", config.soundEffects);
      const entry = commitCardOutcome(status, 1, rating);

      if (config.confidenceMode && entry) {
        const notice = entry.convictionError
          ? cramMode48h
            ? "Erreur de conviction sur la carte précédente (Sprint 48h : FSRS inchangé)."
            : "Erreur de conviction sur la carte précédente — reprogrammée plus tôt."
          : status === "correct" && entry.confidence === "guess"
          ? "Réussite au hasard sur la carte précédente — notée Difficile en FSRS-6."
          : null;
        if (notice) {
          setTransientConfidenceNotice(notice);
          if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
          noticeTimerRef.current = setTimeout(() => setTransientConfidenceNotice(null), 3500);
        }
      }

      if (
        stepIdx + 1 < sessionQueue.length ||
        (status === "incorrect" && config.masteryLoop && currentStep.attemptPass < 3)
      ) {
        setStepIdx((i) => i + 1);
        resetCardTurn();
      } else {
        const finalLogs = entry ? [...sessionLogs, entry] : sessionLogs;
        finalizeSessionSummary(finalLogs);
      }
    },
    [
      activeDeck,
      currentStep,
      config,
      cramMode48h,
      stepIdx,
      sessionQueue.length,
      sessionLogs,
      commitCardOutcome,
      resetCardTurn,
      finalizeSessionSummary,
    ]
  );

  const goToNextStep = useCallback(() => {
    flushPendingReviewLog();
    playSmartSound("click", config.soundEffects);
    if (stepIdx + 1 < sessionQueue.length) {
      setStepIdx((i) => i + 1);
      resetCardTurn();
    } else {
      finalizeSessionSummary(sessionLogs);
    }
  }, [
    flushPendingReviewLog,
    config.soundEffects,
    stepIdx,
    sessionQueue.length,
    resetCardTurn,
    finalizeSessionSummary,
    sessionLogs,
  ]);

  // Édition inline style RemNote
  const editCurrentCard = useCallback(
    async (patch: SmartCardEditablePatch): Promise<boolean> => {
      if (!activeDeck || !currentStep || activeDeck.isEphemeralDemo) return false;
      const updated = await updateCardInline(activeDeck.id, currentStep.card.id, patch);
      if (!updated) return false;

      setDecks((prev) =>
        prev.map((d) =>
          d.id === activeDeck.id
            ? { ...d, cards: d.cards.map((c) => (c.id === updated.id ? updated : c)) }
            : d
        )
      );
      setSessionQueue((prev) =>
        prev.map((step) =>
          step.card.id === updated.id
            ? {
                ...step,
                card: updated,
                effectivePrompt:
                  patch.prompt !== undefined ? updated.prompt : step.effectivePrompt,
              }
            : step
        )
      );
      return true;
    },
    [activeDeck, currentStep]
  );

  // Suppression d'une carte avec mémorisation anti-répétition
  const removeCardFromActiveDeck = useCallback(
    async (cardId: string) => {
      if (!activeDeck || activeDeck.isEphemeralDemo) return;
      const updated = await deleteCardAndRememberExclusion(activeDeck, cardId);
      setDecks((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      setSessionQueue((prev) => prev.filter((s) => s.card.id !== cardId));
    },
    [activeDeck]
  );

  const reportCurrentCard = useCallback(
    async (reason: string): Promise<boolean> => {
      if (!activeDeck || !currentStep || activeDeck.isEphemeralDemo) return false;
      return submitCardReport({
        deckId: activeDeck.id,
        card: currentStep.card,
        modality: currentStep.modality,
        reason,
      });
    },
    [activeDeck, currentStep]
  );

  const removeDeck = useCallback(
    async (deckId: string) => {
      const { data } = await supabase.auth.getSession();
      const uid = data.session?.user?.id;
      if (uid) void deleteDeckSourceFile(uid, deckId);

      const remaining = await deleteSmartDeck(deckId);
      setDecks(remaining);
      setChapterSessionsByDeck((prev) => {
        if (!prev[deckId]) return prev;
        const next = { ...prev };
        delete next[deckId];
        return next;
      });
      setExamDateForDeck(deckId, null);
      if (activeDeckId === deckId) {
        setActiveDeckId(remaining[0]?.id ?? null);
        if (viewMode === "arena" || viewMode === "summary" || viewMode === "deck_detail") {
          setViewMode(remaining.length > 0 ? "library" : "builder");
        }
      }
    },
    [activeDeckId, viewMode, setExamDateForDeck]
  );

  const sessionStats = useMemo(
    () => computeUniqueCardStats(sessionLogs),
    [sessionLogs, computeUniqueCardStats]
  );

  const dueCountByDeckId = useMemo(() => {
    const map: Record<string, number> = {};
    const now = Date.now();
    for (const d of decks) {
      map[d.id] = countDueCards(
        d.cards.map((c) => c.id),
        d.progress,
        now
      );
    }
    return map;
  }, [decks]);

  // Reprise 1-clic (C4) : lance directement les prochains blocs non couverts avec la config mémorisée (sans modale)
  const continueDeckDirectly = useCallback(
    async (deck: SmartDeck, isFreePlan = false) => {
      const target = resolveNextContinueTarget(deck);
      if (target.kind === "generate_chapter") {
        const rawCount = config.cardsPerCycle;
        const count: 4 | 8 | 12 =
          rawCount === 4 ? 4 : rawCount >= 12 && !isFreePlan ? 12 : 8;
        try {
          await generateChapterSession({
            chapter: target.chapter,
            count,
            enabledModalities: config.enabledModalities,
            engineMode: config.engineMode,
            maxMovesPerCard: config.maxMovesPerCard,
            masteryLoop: config.masteryLoop,
          });
        } catch {
          // L'erreur est déjà stockée dans generationError et notifiée via generationTracker.failJob
        }
      } else {
        studyWholeDeck(deck, { cramMode: cramMode48h });
      }
    },
    [config, cramMode48h, generateChapterSession, studyWholeDeck]
  );

  const exitDemoSession = useCallback(() => {
    setEphemeralDemoDeck(null);
    setActiveDeckId(decksRef.current[0]?.id ?? null);
    setViewMode(decksRef.current.length > 0 ? "library" : "builder");
  }, []);

  return {
    // Navigation & données
    viewMode,
    setViewMode,
    decks,
    isLoadingDecks,
    activeDeck,
    setActiveDeckId,
    openDeckDetail,
    startDemoSession,
    exitDemoSession,
    continueDeckDirectly,
    remSummaries,
    dueCountByDeckId,
    quotaInfo,

    // Examen J-X & Sprint 48h
    activeExamDateMs,
    setExamDateForDeck,
    cramMode48h,
    setCramMode48h,

    // Configuration dynamique à chaud
    config,
    applyConfigLive,
    isExpandingSession,
    expandingDelta,

    // Génération IA & Track par Grands Chapitres
    isGenerating,
    generatingSectionId,
    generationError,
    clearGenerationError: () => setGenerationError(null),
    generateAndStartDeck,
    generateCardsForSection,
    generateChapterSession,
    activeDeckChapterSessions,
    replayChapterSession,

    // Arène, Undo Ctrl+Z & Source Pin
    sessionQueue,
    stepIdx,
    currentStep,
    currentSourcePin,
    movesLeft,
    movesUsed,
    evalState,
    attemptFeedback,
    hintRevealed,
    showDeepDive,
    setShowDeepDive,
    cardConfidence,
    setCardConfidence,
    lastOutcomeConvictionError,
    transientConfidenceNotice,
    canUndo: undoStack.length > 0,
    undoLastReview,
    revealHint,
    registerWrongMove,
    registerSuccessMove,
    submitDirectFsrsRating,
    goToNextStep,

    // Actions session & paquet
    startSession,
    studyWholeDeck,
    studyDeckSection,
    editCurrentCard,
    removeCardFromActiveDeck,
    reportCurrentCard,
    removeDeck,

    // Bilan
    sessionLogs,
    sessionStats,
  };
}
