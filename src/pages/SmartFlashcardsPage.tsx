// src/pages/SmartFlashcardsPage.tsx
// Orchestrateur mince Smart Flashcards v2 (FSRS-6 + Track Hybride + Examen J-X + Sprint 48h + Source Pin)

import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Layers, Plus, Settings2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useSmartSession } from "@/hooks/useSmartSession";
import { useUserRole } from "@/hooks/useUserRole";
import { SmartBuilderView } from "@/components/smart-flashcards/SmartBuilderView";
import { SmartLibraryView } from "@/components/smart-flashcards/SmartLibraryView";
import { SmartDeckDetailView } from "@/components/smart-flashcards/SmartDeckDetailView";
import { SmartArenaView } from "@/components/smart-flashcards/SmartArenaView";
import { SmartSummaryView } from "@/components/smart-flashcards/SmartSummaryView";
import { SmartSettingsModal } from "@/components/smart-flashcards/SmartSettingsModal";
import { CourseSourceSidebar } from "@/components/smart-flashcards/CourseSourceSidebar";
import { CourseViewerWorkspace } from "@/components/viewer/CourseViewerWorkspace";
import { useSmartCourseBridge } from "@/hooks/useSmartCourseBridge";
import { createEphemeralSampleChapterDeck } from "@/lib/smart-flashcards/sampleChapterDeck";
import { resolveNextContinueTarget } from "@/lib/smart-flashcards/chapterCoverageEngine";

export const SmartFlashcardsPage: React.FC = () => {
  const { courseId } = useParams<{ courseId?: string }>();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sourceSidebarOpen, setSourceSidebarOpen] = useState(false);
  const [sidebarSectionId, setSidebarSectionId] = useState<string | null>(null);
  const [sidebarPageNumber, setSidebarPageNumber] = useState<number | null>(null);

  const session = useSmartSession();
  const userRole = useUserRole();
  const {
    viewMode,
    setViewMode,
    decks,
    isLoadingDecks,
    activeDeck,
    dueCountByDeckId,
    quotaInfo,
    config,
    currentStep,
    currentSourcePin,
    openDeckDetail,
    startSession,
    studyWholeDeck,
  } = session;

  const { useUnifiedPdfViewer, isCourseViewerOpen, openOrToggleCourse, closeAllViewers } =
    useSmartCourseBridge({
      activeDeck,
      isInArena: viewMode === "arena",
      currentCard: currentStep?.card ?? null,
      currentSourcePin,
      sidebarSectionId,
      localSidebarOpen: sourceSidebarOpen,
      setLocalSidebarOpen: setSourceSidebarOpen,
      setSidebarSectionId,
      setSidebarPageNumber,
    });
  const isFreePlan = quotaInfo
    ? quotaInfo.plan === "gratuit"
    : !userRole.loading && !userRole.isAdmin && userRole.plan === "gratuit";
  const hasCourseSource = Boolean(
    activeDeck &&
      (useUnifiedPdfViewer || activeDeck.sections.length > 0 || activeDeck.sourceFileMeta?.isPdf)
  );

  // Si un courseId est fourni dans l'URL et correspond à un deck existant, ouvre son Track / sa session
  useEffect(() => {
    if (!courseId || isLoadingDecks || decks.length === 0) return;
    const match = decks.find((d) => d.sourceCourseId === courseId || d.id === courseId);
    if (match && viewMode === "builder") {
      if (match.sections.length > 0) openDeckDetail(match);
      else startSession(match);
    }
  }, [courseId, isLoadingDecks, decks, viewMode, openDeckDetail, startSession]);

  // Bascule initiale sur la bibliothèque si l'utilisateur possède déjà des paquets
  useEffect(() => {
    if (!isLoadingDecks && !courseId && decks.length > 0 && viewMode === "builder") {
      setViewMode("library");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoadingDecks]);

  // Mode Arène Flow State : focus absolu sur la carte + Source Pin + Undo Ctrl+Z
  if (viewMode === "arena" && currentStep) {
    return (
      <CourseViewerWorkspace>
        <SmartArenaView
          step={currentStep}
          stepIdx={session.stepIdx}
          totalSteps={session.sessionQueue.length}
          sessionQueue={session.sessionQueue}
          config={config}
          progress={activeDeck?.progress[currentStep.card.id]}
          movesLeft={session.movesLeft}
          evalState={session.evalState}
          attemptFeedback={session.attemptFeedback}
          hintRevealed={session.hintRevealed}
          showDeepDive={session.showDeepDive}
          isSettingsOpen={settingsOpen}
          isExpandingSession={session.isExpandingSession}
          expandingDelta={session.expandingDelta}
          isCourseSidebarOpen={isCourseViewerOpen}
          hasCourseSource={hasCourseSource}
          canUndo={session.canUndo}
          cramMode48h={session.cramMode48h}
          onUndo={session.undoLastReview}
          onToggleCourseSidebar={() =>
            openOrToggleCourse(currentSourcePin?.sectionId ?? currentStep.card.sectionId ?? null)
          }
          onToggleDeepDive={() => session.setShowDeepDive((v) => !v)}
          onRevealHint={session.revealHint}
          onSuccess={session.registerSuccessMove}
          onWrong={session.registerWrongMove}
          onDirectRate={session.submitDirectFsrsRating}
          onNext={session.goToNextStep}
          onEditCard={session.editCurrentCard}
          onReportCard={session.reportCurrentCard}
          onOpenSettings={() => setSettingsOpen(true)}
          onExit={() => {
            closeAllViewers();
            if (activeDeck?.isEphemeralDemo) session.exitDemoSession();
            else setViewMode(activeDeck?.sections.length ? "deck_detail" : decks.length > 0 ? "library" : "builder");
          }}
        />

        {!useUnifiedPdfViewer && sourceSidebarOpen && activeDeck && (
          <CourseSourceSidebar
            deck={activeDeck}
            activeSectionId={
              currentSourcePin?.sectionId ?? currentStep.card.sectionId ?? sidebarSectionId
            }
            activeSectionTitle={currentStep.card.courseSection}
            activePageNumber={currentSourcePin?.pageNumber}
            activeExcerpt={currentSourcePin?.excerpt}
            onClose={() => setSourceSidebarOpen(false)}
          />
        )}

        <SmartSettingsModal
          isOpen={settingsOpen}
          config={config}
          inArena
          isFreePlan={isFreePlan}
          onClose={() => setSettingsOpen(false)}
          onApply={(next) => void session.applyConfigLive(next)}
        />
      </CourseViewerWorkspace>
    );
  }

  return (
    <CourseViewerWorkspace>
    <div className="mx-auto max-w-5xl overflow-x-hidden space-y-6 px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-20">
      {/* Barre supérieure épurée (onglets Paquets / Créer + Paramètres) */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-4">
        <div
          role="tablist"
          aria-label="Navigation Smart Flashcards"
          className="inline-flex items-center rounded-xl border border-border bg-secondary/60 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "library" || viewMode === "deck_detail"}
            onClick={() => {
              closeAllViewers();
              setViewMode("library");
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              viewMode === "library" || viewMode === "deck_detail"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Paquets</span>
            {decks.length > 0 && (
              <span className="rounded-md bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary tabular-nums">
                {decks.length}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "builder"}
            onClick={() => {
              closeAllViewers();
              setViewMode("builder");
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              viewMode === "builder"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Créer</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {activeDeck && viewMode !== "summary" && (
            <Button
              type="button"
              size="sm"
              onClick={() => studyWholeDeck(activeDeck)}
              className="h-9 rounded-xl px-3.5 text-xs font-semibold gap-1.5"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reprendre</span>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => setSettingsOpen(true)}
            aria-label="Paramètres Smart Flashcards"
            className="h-9 w-9 rounded-xl"
          >
            <Settings2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </header>

      {viewMode === "builder" && (
        <SmartBuilderView
          remSummaries={session.remSummaries}
          isGenerating={session.isGenerating}
          generationError={session.generationError}
          quotaInfo={quotaInfo}
          cardsPerCycle={config.cardsPerCycle}
          isFreePlan={isFreePlan}
          hasExistingDecks={decks.length > 0}
          onTrySampleChapter={() => session.startDemoSession(createEphemeralSampleChapterDeck())}
          onChangeCardsPerCycle={(n) => void session.applyConfigLive({ ...config, cardsPerCycle: n })}
          onClearError={session.clearGenerationError}
          onGenerate={session.generateAndStartDeck}
        />
      )}

      {viewMode === "library" && (
        <SmartLibraryView
          decks={decks}
          isLoading={isLoadingDecks}
          dueCountByDeckId={dueCountByDeckId}
          onOpenDeckDetail={openDeckDetail}
          onStartDeck={(deck, spacedMode) =>
            studyWholeDeck(deck, {
              customConfig: spacedMode
                ? { ...config, engineMode: "spaced_repetition", sortBy: "due_first" }
                : config,
            })
          }
          onDeleteDeck={session.removeDeck}
          onGoToBuilder={() => setViewMode("builder")}
        />
      )}

      {viewMode === "deck_detail" && activeDeck && (
        <SmartDeckDetailView
          deck={activeDeck}
          chapterSessions={session.activeDeckChapterSessions}
          dueCount={dueCountByDeckId[activeDeck.id] ?? 0}
          examDateMs={session.activeExamDateMs}
          cramMode48h={session.cramMode48h}
          isFreePlan={isFreePlan}
          generatingSectionId={session.generatingSectionId}
          generationError={session.generationError}
          onClearError={session.clearGenerationError}
          config={config}
          onBack={() => {
            closeAllViewers();
            setViewMode("library");
          }}
          onChangeExamDate={(ts) => session.setExamDateForDeck(activeDeck.id, ts)}
          onToggleCramMode={session.setCramMode48h}
          onOpenSourceSidebar={(secId, pageNum) =>
            openOrToggleCourse(secId ?? null, true, pageNum ?? null)
          }
          onContinueDeck={() => void session.continueDeckDirectly(activeDeck, isFreePlan)}
          onStudyWholeDeck={(opts) => studyWholeDeck(activeDeck, opts)}
          onStudyChapter={(chapterId) => session.studyDeckSection(activeDeck, chapterId)}
          onReplayChapterSession={(rec) => session.replayChapterSession(activeDeck, rec)}
          onStudyLeechesWithCourse={(leechIds) => {
            startSession(activeDeck, { onlyCardIds: leechIds });
            openOrToggleCourse(null, true);
          }}
          onGenerateChapterSession={(params) => session.generateChapterSession(params)}
        />
      )}

      {viewMode === "summary" && (
        <SmartSummaryView
          deck={activeDeck}
          logs={session.sessionLogs}
          stats={session.sessionStats}
          isDemo={Boolean(activeDeck?.isEphemeralDemo)}
          nextChapterTitle={(() => {
            if (!activeDeck || activeDeck.isEphemeralDemo) return null;
            const nextTarget = resolveNextContinueTarget(activeDeck);
            return nextTarget.kind === "generate_chapter" ? nextTarget.chapter.title : null;
          })()}
          onRetryWeakCards={(ids) => activeDeck && startSession(activeDeck, { onlyCardIds: ids })}
          onContinueNext={() => activeDeck && void session.continueDeckDirectly(activeDeck, isFreePlan)}
          onGoToDeck={() =>
            setViewMode(activeDeck && activeDeck.sections.length > 0 ? "deck_detail" : "library")
          }
          onRestartFull={() => activeDeck && studyWholeDeck(activeDeck)}
          onGoToLibrary={() =>
            activeDeck?.isEphemeralDemo
              ? session.exitDemoSession()
              : setViewMode(decks.length > 0 ? "library" : "builder")
          }
        />
      )}

      {!useUnifiedPdfViewer && sourceSidebarOpen && activeDeck && (
        <CourseSourceSidebar
          deck={activeDeck}
          activeSectionId={sidebarSectionId}
          activePageNumber={sidebarPageNumber}
          onClose={() => setSourceSidebarOpen(false)}
        />
      )}

      <SmartSettingsModal
        isOpen={settingsOpen}
        config={config}
        inArena={false}
        isFreePlan={isFreePlan}
        onClose={() => setSettingsOpen(false)}
        onApply={(next) => void session.applyConfigLive(next)}
      />
    </div>
    </CourseViewerWorkspace>
  );
};

export default SmartFlashcardsPage;
