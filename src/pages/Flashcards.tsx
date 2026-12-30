// src/pages/Flashcards.tsx
// Coquille modulaire Flashcards v6 — Organisation 100 % par Angle Pédagogique -> Leçon -> Track,
// génération infinie inédite par track avec réinjection des erreurs, FSRS-6 + IndexedDB/Supabase.

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Plus,
  Download,
  GitBranch,
  Layers,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ExpandableSearch } from "@/components/ui/ExpandableSearch";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { getSavedStudentProfile } from "@/lib/studentProfile";
import { exportFlashcardsToPDF } from "@/utils/pdfExport";
import {
  consumeActiveCourseShortcut,
  loadFullLibraryCourseContent,
  loadLibraryCoursesForFlashcards,
  subscribeLibraryCoursesUpdated,
  type LibraryCourseItem,
} from "@/lib/flashcards/libraryAdapter";
import { isItemTombstoned } from "@/lib/syncEngine";
import { generationTracker } from "@/contexts/GenerationTrackerContext";
import {
  executeQuickTrackGeneration,
  inferSingleTrackFromCards,
  loadLastActiveTrack,
  saveLastActiveTrack,
} from "@/lib/flashcards/quickTrackGenerate";

import {
  deleteFlashcardsByIds,
  deleteFlashcardsByLesson,
  loadLocalFlashcards,
  setLessonExamDeadline,
  subscribeFlashcardsUpdated,
  syncFlashcardsWithCloud,
  upsertFlashcards,
} from "@/lib/flashcards/store";
import {
  buildStudySession,
  computeScopeStats,
  recordSession,
  type StudySessionMode,
} from "@/lib/flashcards/sessionBuilder";
import type { RemFlashcardV3 } from "@/lib/flashcards/types";

import { mapCardsForPdfExport } from "@/components/flashcards/CardRenderers";
import {
  StudySessionPlayer,
  type SessionSummaryResult,
} from "@/components/flashcards/StudySessionPlayer";
import { SessionSummaryCard } from "@/components/flashcards/SessionSummaryCard";
import { FlashcardsReviewCockpit } from "@/components/flashcards/FlashcardsReviewCockpit";
import { CardReviewGate, type ReviewGateMeta } from "@/components/flashcards/CardReviewGate";
import {
  ANGLE_META,
  LessonPackLibrary,
  resolveAngleBucket,
  type AngleBucket,
  type LastActiveTrackInfo,
} from "@/components/flashcards/LessonPackLibrary";
import {
  QuickGenerateVolumeModal,
  type QuickGenerateTargetContext,
} from "@/components/flashcards/QuickGenerateVolumeModal";
import { FlashcardStudio } from "@/components/flashcards/FlashcardStudio";
import { CourseViewerWorkspace } from "@/components/viewer/CourseViewerWorkspace";
import { useOptionalCourseViewer } from "@/contexts/CourseViewerContext";

export type {
  CalibratedFlashcard,
  CourseFlashcard,
  FlashcardOriginMode,
  QcmPropositionItem,
} from "@/lib/flashcards/types";

const BROWSER_PAGE_SIZE = 30;

export default function Flashcards() {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const pdfViewer = useOptionalCourseViewer();

  const [cards, setCards] = useState<RemFlashcardV3[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"review" | "tree" | "create">("review");

  const [courses, setCourses] = useState<LibraryCourseItem[]>([]);
  const [preselectedCourseId, setPreselectedCourseId] = useState<string | undefined>(
    () => searchParams.get("courseId") || undefined
  );
  const [preselectedAngle, setPreselectedAngle] = useState<AngleBucket | undefined>(undefined);
  const shortcutCourseRef = useRef<LibraryCourseItem | null>(null);

  // Filtres du cockpit Réviser : Leçon + Angle pédagogique (zéro Nœud)
  const [lessonFilter, setLessonFilter] = useState<string>("all");
  const [angleFilter, setAngleFilter] = useState<AngleBucket | "ALL">("ALL");
  const [studyMode, setStudyMode] = useState<StudySessionMode>("srs");
  const [sessionSize, setSessionSize] = useState<number>(20);
  const [searchQuery, setSearchQuery] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(BROWSER_PAGE_SIZE);

  // Suivi du dernier track actif + modal de génération inédite infinie
  const [lastActiveTrack, setLastActiveTrack] = useState<LastActiveTrackInfo | null>(
    loadLastActiveTrack
  );
  const [quickGenTarget, setQuickGenTarget] = useState<QuickGenerateTargetContext | null>(null);
  const [isQuickGenerating, setIsQuickGenerating] = useState(false);

  // Session active, Bilan & Review Gate
  const [activeSession, setActiveSession] = useState<{
    ids: string[];
    mode: StudySessionMode;
    scopeKey: string;
    track: LastActiveTrackInfo | null;
  } | null>(null);
  const [sessionSummary, setSessionSummary] = useState<{
    summary: SessionSummaryResult;
    track: LastActiveTrackInfo | null;
  } | null>(null);
  const [pendingGate, setPendingGate] = useState<{
    cards: RemFlashcardV3[];
    meta: ReviewGateMeta;
  } | null>(null);

  const retention = useMemo(() => {
    const profile = getSavedStudentProfile();
    return Math.min(0.97, Math.max(0.7, (profile.targetRetention || 90) / 100));
  }, []);

  const persistActiveTrack = useCallback((next: LastActiveTrackInfo | null) => {
    setLastActiveTrack(next);
    saveLastActiveTrack(next);
  }, []);

  // 1. Hydratation instantanée IndexedDB + convergence Cloud en arrière-plan
  useEffect(() => {
    let active = true;
    const hydrate = async () => {
      try {
        const local = await loadLocalFlashcards();
        if (active) {
          setCards(local);
          setLoading(false);
        }
        const synced = await syncFlashcardsWithCloud();
        if (active) setCards(synced);
      } catch {
        if (active) setLoading(false);
      }
    };
    void hydrate();

    const unsub = subscribeFlashcardsUpdated(() => {
      loadLocalFlashcards()
        .then((list) => {
          if (active) setCards(list);
        })
        .catch(() => {});
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  // 2. Bibliothèque interne (IndexedDB intégral + Supabase) avec sync temps réel
  useEffect(() => {
    let active = true;
    const refreshLibrary = () => {
      loadLibraryCoursesForFlashcards()
        .then((list) => {
          if (!active) return;
          const pinned = shortcutCourseRef.current;
          if (
            pinned &&
            !isItemTombstoned("course", pinned.id, pinned.title) &&
            !list.some((c) => c.id === pinned.id)
          ) {
            setCourses([pinned, ...list]);
          } else {
            setCourses(list);
          }
        })
        .catch(() => {});
    };
    refreshLibrary();
    const unsubLibrary = subscribeLibraryCoursesUpdated(refreshLibrary);
    return () => {
      active = false;
      unsubLibrary();
    };
  }, []);

  // 3. Réception des paramètres URL (?courseId=...&action=create) depuis /library
  useEffect(() => {
    const paramCourseId = searchParams.get("courseId");
    const paramAction = searchParams.get("action");
    if (!paramCourseId) return;

    const { course, rejectedByTombstone } = consumeActiveCourseShortcut(paramCourseId);
    if (course) {
      shortcutCourseRef.current = course;
      setCourses((prev) => (prev.some((c) => c.id === course.id) ? prev : [course, ...prev]));
    }

    setPreselectedCourseId(rejectedByTombstone ? undefined : paramCourseId);
    if (paramAction === "create") {
      setActiveSession(null);
      setSessionSummary(null);
      setActiveTab("create");
    }

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("courseId");
    nextParams.delete("action");
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams]);

  const cardsById = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);

  const distinctLessons = useMemo(
    () =>
      Array.from(new Set(cards.map((c) => c.lessonTitle))).sort((a, b) =>
        a.localeCompare(b, "fr")
      ),
    [cards]
  );

  const lessonScopedCards = useMemo(
    () => (lessonFilter === "all" ? cards : cards.filter((c) => c.lessonTitle === lessonFilter)),
    [cards, lessonFilter]
  );

  const angleCountsForLesson = useMemo(() => {
    const counts: Record<AngleBucket, number> = {
      relevance: 0,
      objectives: 0,
      annales: 0,
      qcm_error: 0,
      manual: 0,
    };
    for (const c of lessonScopedCards) {
      counts[resolveAngleBucket(c.originMode)]++;
    }
    return counts;
  }, [lessonScopedCards]);

  const scopedCards = useMemo(
    () =>
      angleFilter === "ALL"
        ? lessonScopedCards
        : lessonScopedCards.filter((c) => resolveAngleBucket(c.originMode) === angleFilter),
    [lessonScopedCards, angleFilter]
  );

  const activeScopeKey = `${lessonFilter}::${angleFilter}`;

  const filteredBrowserCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return scopedCards;
    return scopedCards.filter(
      (c) =>
        c.content.front.toLowerCase().includes(q) ||
        c.content.backSummary.toLowerCase().includes(q) ||
        c.lessonTitle.toLowerCase().includes(q) ||
        c.anchor.remPath.some((p) => p.toLowerCase().includes(q))
    );
  }, [scopedCards, searchQuery]);

  useEffect(() => {
    setVisibleLimit(BROWSER_PAGE_SIZE);
  }, [lessonFilter, angleFilter, searchQuery]);

  const scopeStats = useMemo(() => computeScopeStats(scopedCards), [scopedCards]);

  // ── Actions CRUD & Session ────────────────────────────────────────────────
  const handleUpdateCard = useCallback(
    async (updated: RemFlashcardV3) => {
      setCards(await upsertFlashcards([updated], cards));
    },
    [cards]
  );

  const handleCreateMicroCard = useCallback(
    async (micro: RemFlashcardV3) => {
      setCards(await upsertFlashcards([micro], cards));
      toast({
        title: "Micro-carte créée",
        description: "Cet élément a été isolé dans une carte atomique ciblée.",
      });
    },
    [cards, toast]
  );

  const handleDeleteCard = useCallback(
    async (card: RemFlashcardV3) => {
      setCards(await deleteFlashcardsByIds([card.id], cards));
    },
    [cards]
  );

  const handleDeleteLesson = useCallback(
    async (lessonTitle: string) => {
      setCards(await deleteFlashcardsByLesson(lessonTitle, cards));
      if (lastActiveTrack?.lessonTitle === lessonTitle) {
        persistActiveTrack(null);
      }
      toast({
        title: "Leçon supprimée",
        description: lessonTitle,
      });
    },
    [cards, lastActiveTrack, persistActiveTrack, toast]
  );

  const handleDeleteLessonAngle = useCallback(
    async (lessonTitle: string, angle: AngleBucket) => {
      const targetIds = cards
        .filter((c) => c.lessonTitle === lessonTitle && resolveAngleBucket(c.originMode) === angle)
        .map((c) => c.id);
      if (targetIds.length === 0) return;
      setCards(await deleteFlashcardsByIds(targetIds, cards));
      if (lastActiveTrack?.lessonTitle === lessonTitle && lastActiveTrack.angle === angle) {
        persistActiveTrack(null);
      }
      toast({
        title: "Série supprimée",
        description: `${lessonTitle} · ${ANGLE_META[angle].label}`,
      });
    },
    [cards, lastActiveTrack, persistActiveTrack, toast]
  );

  const handleSetExamDeadline = useCallback(
    async (lessonTitle: string, ts: number | null) => {
      setCards(await setLessonExamDeadline(lessonTitle, ts, cards));
      toast({
        title: ts ? "Date d'examen appliquée" : "Date d'examen retirée",
        description: ts
          ? `Les intervalles FSRS-6 de « ${lessonTitle} » seront plafonnés avant l'épreuve.`
          : lessonTitle,
      });
    },
    [cards, toast]
  );

  const startSessionWithCards = useCallback(
    (
      pool: RemFlashcardV3[],
      scopeKey: string,
      mode: StudySessionMode,
      explicitTrack?: LastActiveTrackInfo | null
    ) => {
      const ids = buildStudySession(pool, { size: sessionSize, scopeKey, mode });
      if (ids.length === 0) {
        toast({
          title: "Aucune carte disponible",
          description: "Ajoutez ou générez des cartes avant de lancer une session.",
        });
        return;
      }
      const resolvedTrack =
        explicitTrack !== undefined ? explicitTrack : inferSingleTrackFromCards(pool);
      if (resolvedTrack) persistActiveTrack(resolvedTrack);
      recordSession(scopeKey, ids);
      setSessionSummary(null);
      setActiveSession({ ids, mode, scopeKey, track: resolvedTrack });
    },
    [sessionSize, persistActiveTrack, toast]
  );

  const handleStartTrackSession = useCallback(
    (cardsToStudy: RemFlashcardV3[], meta: LastActiveTrackInfo) => {
      startSessionWithCards(
        cardsToStudy,
        `${meta.lessonTitle}::${meta.angle}::${meta.trackKey}`,
        "srs",
        meta
      );
    },
    [startSessionWithCards]
  );

  const handleConfirmReviewGate = useCallback(
    async (selected: RemFlashcardV3[], startImmediately: boolean) => {
      setCards(await upsertFlashcards(selected, cards));
      setPendingGate(null);
      setPreselectedCourseId(undefined);
      shortcutCourseRef.current = null;
      const inferredTrack = inferSingleTrackFromCards(selected);
      if (inferredTrack) persistActiveTrack(inferredTrack);
      toast({
        title: `${selected.length} carte${selected.length > 1 ? "s" : ""} ajoutée${selected.length > 1 ? "s" : ""}`,
        description: "Synchronisées dans votre banque FSRS-6.",
      });
      if (startImmediately) {
        setActiveTab("review");
        setActiveSession({
          ids: selected.map((c) => c.id),
          mode: "srs",
          scopeKey: inferredTrack
            ? `${inferredTrack.lessonTitle}::${inferredTrack.angle}::${inferredTrack.trackKey}`
            : "fresh-batch",
          track: inferredTrack,
        });
      } else {
        setActiveTab("tree");
      }
    },
    [cards, persistActiveTrack, toast]
  );

  const handleSaveDirectCards = useCallback(
    async (incoming: RemFlashcardV3[]) => {
      setCards(await upsertFlashcards(incoming, cards));
      toast({
        title: "Carte enregistrée",
        description: "Disponible immédiatement pour vos révisions FSRS-6.",
      });
    },
    [cards, toast]
  );

  const handleExportPdf = useCallback((exportCards: RemFlashcardV3[], title: string) => {
    if (exportCards.length === 0) return;
    void exportFlashcardsToPDF(mapCardsForPdfExport(exportCards), title);
  }, []);

  const handleOpenCoursePdf = useCallback(
    (card: RemFlashcardV3) => {
      if (!pdfViewer) return;
      void pdfViewer.openCourseAt({
        documentId: card.courseId || "",
        page: card.anchor.sourceRef?.page ?? card.anchor.sourcePage ?? 1,
        quote: card.anchor.sourceRef?.quote || card.anchor.sourceQuote || undefined,
        title: card.lessonTitle,
      });
    },
    [pdfViewer]
  );

  // Génération inédite infinie depuis AngleTrackExplorer ou le Bilan de fin de session
  const quickGenRunnerRef = useRef<
    ((target: QuickGenerateTargetContext, count: number, includeFailed: boolean) => Promise<void>) | null
  >(null);

  const runQuickTrackGeneration = useCallback(
    async (
      targetSnapshot: QuickGenerateTargetContext,
      count: number,
      includeFailedCards: boolean
    ): Promise<void> => {
      if (isQuickGenerating) return;
      setIsQuickGenerating(true);
      // Ferme immédiatement le modal sans interrompre : le Jiaolong Ouroboros prend le relais en arrière-plan
      setQuickGenTarget(null);

      const abortController = new AbortController();
      const jobId = generationTracker.startJob({
        id: `flashcards-quick-${crypto.randomUUID()}`,
        kind: "flashcards",
        title: `${targetSnapshot.lessonTitle} · ${targetSnapshot.targetTitle}`,
        stepLabel: `Génération de ${count} flashcards inédites…`,
        pct: 18,
        targetCount: count,
        targetRoute: "/flashcards",
        onCancel: () => abortController.abort(),
        onRetry: () => {
          void quickGenRunnerRef.current?.(targetSnapshot, count, includeFailedCards);
        },
      });

      try {
        const result = await executeQuickTrackGeneration({
          target: targetSnapshot,
          count,
          includeFailedCards,
          courses,
          allCards: cards,
          signal: abortController.signal,
        });

        if (abortController.signal.aborted) {
          generationTracker.dismissJob(jobId);
          return;
        }

        setCards(result.updatedAllCards);
        persistActiveTrack(result.nextTrack);
        generationTracker.completeJob(jobId, {
          stepLabel: `${result.newCards.length} nouvelles flashcards prêtes`,
          readyCount: result.newCards.length,
          targetCount: count,
        });

        setSessionSummary(null);
        setActiveSession({
          ids: result.sessionIds,
          mode: "srs",
          scopeKey: `${targetSnapshot.lessonTitle}::${targetSnapshot.angle}::${targetSnapshot.trackKey}`,
          track: result.nextTrack,
        });

        toast({
          title: `${result.newCards.length} nouvelles flashcards prêtes`,
          description:
            result.reinjected.length > 0
              ? `+ ${result.reinjected.length} carte(s) à revoir réinjectée(s) dans votre session.`
              : `Track : ${targetSnapshot.targetTitle}`,
        });
      } catch (err) {
        const isAbort = abortController.signal.aborted;
        const msg = isAbort
          ? "Génération annulée."
          : err instanceof Error
          ? err.message
          : "Erreur serveur.";
        if (isAbort) {
          generationTracker.dismissJob(jobId);
        } else {
          generationTracker.failJob(jobId, msg);
          toast({ title: "Génération impossible", description: msg, variant: "destructive" });
        }
      } finally {
        setIsQuickGenerating(false);
      }
    },
    [isQuickGenerating, courses, cards, persistActiveTrack, toast]
  );
  quickGenRunnerRef.current = runQuickTrackGeneration;

  const handleConfirmQuickGenerate = useCallback(
    async (count: number, includeFailedCards: boolean) => {
      if (!quickGenTarget || isQuickGenerating) return;
      await runQuickTrackGeneration(quickGenTarget, count, includeFailedCards);
    },
    [quickGenTarget, isQuickGenerating, runQuickTrackGeneration]
  );

  // ── Rendu conditionnel : Session active / Review Gate / Bilan ─────────────
  if (activeSession) {
    return (
      <CourseViewerWorkspace>
        <StudySessionPlayer
          initialIds={activeSession.ids}
          mode={activeSession.mode}
          cardsById={cardsById}
          retention={retention}
          onUpdateCard={handleUpdateCard}
          onCreateMicroCard={handleCreateMicroCard}
          onDeleteCard={handleDeleteCard}
          onExit={() => setActiveSession(null)}
          onFinish={(summary) => {
            const finishedTrack = activeSession.track
              ? {
                  ...activeSession.track,
                  failedCardIds: summary.failedCardIds,
                  updatedAt: Date.now(),
                }
              : null;
            if (finishedTrack) persistActiveTrack(finishedTrack);
            setActiveSession(null);
            setSessionSummary({ summary, track: finishedTrack });
          }}
        />
      </CourseViewerWorkspace>
    );
  }

  if (pendingGate) {
    return (
      <CardReviewGate
        cards={pendingGate.cards}
        meta={pendingGate.meta}
        onConfirm={handleConfirmReviewGate}
        onCancel={() => setPendingGate(null)}
      />
    );
  }

  if (sessionSummary) {
    const { summary, track } = sessionSummary;
    const existingTrackCount = track
      ? cards.filter(
          (c) =>
            c.lessonTitle === track.lessonTitle &&
            resolveAngleBucket(c.originMode) === track.angle &&
            (c.anchor.trackKey === track.trackKey || c.anchor.sectionId === track.trackKey)
        ).length
      : 0;

    return (
      <>
        <SessionSummaryCard
          summary={summary}
          track={track}
          existingTrackCount={existingTrackCount}
          onBack={() => setSessionSummary(null)}
          onReplay={() => startSessionWithCards(scopedCards, activeScopeKey, summary.mode)}
          onOpenQuickGenerate={(target) => setQuickGenTarget(target)}
        />
        <QuickGenerateVolumeModal
          target={quickGenTarget}
          isGenerating={isQuickGenerating}
          onConfirm={handleConfirmQuickGenerate}
          onClose={() => setQuickGenTarget(null)}
        />
      </>
    );
  }

  return (
    <CourseViewerWorkspace>
      <div className="mx-auto max-w-5xl space-y-6 px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-20">
        {/* Barre supérieure sobre : onglets centrés + outils contextuels */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
          <div
            role="tablist"
            aria-label="Sections Flashcards"
            className="grid w-full grid-cols-3 items-center rounded-xl border border-border bg-secondary/60 p-1 sm:inline-flex sm:w-auto"
          >
            {[
              { id: "review" as const, label: "Réviser", icon: Layers, count: scopeStats.due },
              {
                id: "tree" as const,
                label: "Leçons",
                icon: GitBranch,
                count: distinctLessons.length,
              },
              { id: "create" as const, label: "Créer", icon: Plus, count: 0 },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => {
                    if (tab.id !== "create") {
                      setPreselectedCourseId(undefined);
                      setPreselectedAngle(undefined);
                      shortcutCourseRef.current = null;
                    }
                    setActiveTab(tab.id);
                  }}
                  className={cn(
                    "inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 sm:px-3.5 py-1.5 text-xs font-medium transition-colors",
                    activeTab === tab.id
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                  {tab.count > 0 && (
                    <span className="rounded-md bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary tabular-nums">
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            {(activeTab === "review" || activeTab === "tree") && cards.length > 0 && (
              <>
                <ExpandableSearch
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder={activeTab === "tree" ? "Filtrer vos leçons…" : "Filtrer vos cartes…"}
                  ariaLabel="Rechercher dans vos flashcards"
                />
                {activeTab === "review" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      handleExportPdf(
                        filteredBrowserCards,
                        lessonFilter === "all" ? "Banque Flashcards" : lessonFilter
                      )
                    }
                    disabled={filteredBrowserCards.length === 0}
                    className="h-9 rounded-xl text-xs gap-1.5"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">PDF</span>
                  </Button>
                )}
              </>
            )}
          </div>
        </header>

        {/* ONGLET 1 : RÉVISER */}
        {activeTab === "review" && (
          <FlashcardsReviewCockpit
            loading={loading}
            totalCardsCount={cards.length}
            distinctLessons={distinctLessons}
            lessonFilter={lessonFilter}
            onLessonFilterChange={setLessonFilter}
            angleFilter={angleFilter}
            onAngleFilterChange={setAngleFilter}
            lessonScopedCount={lessonScopedCards.length}
            angleCountsForLesson={angleCountsForLesson}
            studyMode={studyMode}
            onStudyModeChange={setStudyMode}
            sessionSize={sessionSize}
            onSessionSizeChange={setSessionSize}
            scopeStats={scopeStats}
            scopedCardsCount={scopedCards.length}
            filteredBrowserCards={filteredBrowserCards}
            visibleLimit={visibleLimit}
            pageSize={BROWSER_PAGE_SIZE}
            onLoadMore={() => setVisibleLimit((v) => v + BROWSER_PAGE_SIZE)}
            onStartSession={() => startSessionWithCards(scopedCards, activeScopeKey, studyMode)}
            onGoToCreate={() => setActiveTab("create")}
            onDeleteCard={(card) => void handleDeleteCard(card)}
            onOpenCoursePdf={pdfViewer ? handleOpenCoursePdf : undefined}
          />
        )}

        {/* ONGLET 2 : LEÇONS (Pack Leçon -> Onglets d'Angles -> Tracks + Génération infinie) */}
        {activeTab === "tree" && (
          <LessonPackLibrary
            cards={cards}
            searchQuery={searchQuery}
            lastActiveTrack={lastActiveTrack}
            onStartSessionForCards={handleStartTrackSession}
            onOpenQuickGenerate={(target) => setQuickGenTarget(target)}
            onCreateAngleForLesson={(courseId, _lessonTitle, angle) => {
              setPreselectedCourseId(courseId);
              setPreselectedAngle(angle);
              setActiveTab("create");
            }}
            onDeleteLesson={(lessonTitle) => void handleDeleteLesson(lessonTitle)}
            onDeleteLessonAngle={(lessonTitle, angle) =>
              void handleDeleteLessonAngle(lessonTitle, angle)
            }
            onDeleteCard={(card) => void handleDeleteCard(card)}
            onSetExamDeadline={(lessonTitle, ts) => void handleSetExamDeadline(lessonTitle, ts)}
            onExportLessonPdf={(lessonTitle, lessonCards) =>
              handleExportPdf(lessonCards, lessonTitle)
            }
          />
        )}

        {/* ONGLET 3 : CRÉER */}
        {activeTab === "create" && (
          <FlashcardStudio
            courses={courses}
            allCards={cards}
            defaultCourseId={
              preselectedCourseId ||
              (lessonFilter !== "all"
                ? courses.find((c) => c.title.toLowerCase() === lessonFilter.toLowerCase())?.id
                : undefined)
            }
            defaultAngle={preselectedAngle}
            onCourseChange={() => {
              setPreselectedCourseId(undefined);
              setPreselectedAngle(undefined);
              shortcutCourseRef.current = null;
            }}
            loadCourseContent={loadFullLibraryCourseContent}
            onStageReviewCards={(staged, meta) => setPendingGate({ cards: staged, meta })}
            onSaveDirectCards={handleSaveDirectCards}
          />
        )}
      </div>

      <QuickGenerateVolumeModal
        target={quickGenTarget}
        isGenerating={isQuickGenerating}
        onConfirm={handleConfirmQuickGenerate}
        onClose={() => setQuickGenTarget(null)}
      />
    </CourseViewerWorkspace>
  );
}
