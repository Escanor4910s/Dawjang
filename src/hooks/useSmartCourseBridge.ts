// src/hooks/useSmartCourseBridge.ts
// Pont léger entre SmartFlashcardsPage et CourseViewerContext (fallback sur CourseSourceSidebar local si hors-cloud).

import { useCallback, useMemo } from "react";
import {
  useOptionalCourseViewer,
  useSyncCourseSource,
} from "@/contexts/CourseViewerContext";
import { isCourseUuid } from "@/lib/pdf/courseSourceRef";
import type { SmartCard, SmartDeck } from "@/lib/smart-flashcards/types";
import type { CardSourcePin } from "@/lib/smart-flashcards/lessonTrackEngine";

export function useSmartCourseBridge(params: {
  activeDeck: SmartDeck | null;
  isInArena: boolean;
  currentCard: SmartCard | null;
  currentSourcePin: CardSourcePin | null;
  sidebarSectionId: string | null;
  localSidebarOpen: boolean;
  setLocalSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setSidebarSectionId: React.Dispatch<React.SetStateAction<string | null>>;
  setSidebarPageNumber?: React.Dispatch<React.SetStateAction<number | null>>;
}) {
  const {
    activeDeck,
    isInArena,
    currentCard,
    currentSourcePin,
    sidebarSectionId,
    localSidebarOpen,
    setLocalSidebarOpen,
    setSidebarSectionId,
    setSidebarPageNumber,
  } = params;

  const pdfViewer = useOptionalCourseViewer();
  const cloudCourseId = isCourseUuid(activeDeck?.sourceCourseId)
    ? activeDeck.sourceCourseId
    : null;
  const useUnifiedPdfViewer = Boolean(
    pdfViewer && activeDeck && !activeDeck.isEphemeralDemo
  );
  const resolvedDocId = cloudCourseId ?? activeDeck?.sourceCourseId ?? "";

  const syncedRef = useMemo(() => {
    if (!useUnifiedPdfViewer || !activeDeck) return null;
    const activeCard = isInArena ? currentCard : null;
    const activePin = isInArena ? currentSourcePin : null;
    const secId = activePin?.sectionId ?? activeCard?.sectionId ?? sidebarSectionId;
    const sec = activeDeck.sections.find((s) => s.id === secId);
    return {
      documentId: resolvedDocId,
      page: activeCard?.sourceRef?.page ?? activePin?.pageNumber ?? sec?.pageStart ?? 1,
      quote: activeCard?.sourceRef?.quote ?? activePin?.excerpt ?? undefined,
      title: activeDeck.title,
    };
  }, [
    useUnifiedPdfViewer,
    resolvedDocId,
    activeDeck,
    isInArena,
    currentCard,
    currentSourcePin,
    sidebarSectionId,
  ]);

  useSyncCourseSource(syncedRef);

  const openOrToggleCourse = useCallback(
    (
      sectionId?: string | null,
      forceOpen = false,
      pageNumber?: number | null
    ) => {
      if (useUnifiedPdfViewer && pdfViewer && activeDeck) {
        if (!forceOpen && pdfViewer.isOpen) {
          pdfViewer.closeViewer();
          return;
        }
        const sec = sectionId ? activeDeck.sections.find((s) => s.id === sectionId) : undefined;
        // Quand on clique explicitement un chapitre hors Arène, on vise prioritairement `pageNumber` ou `sec.pageStart`
        const useCardSource =
          isInArena &&
          !pageNumber &&
          (!sectionId || currentCard?.sectionId === sectionId);
        void pdfViewer.openCourseAt({
          documentId: resolvedDocId,
          page:
            pageNumber ??
            (useCardSource
              ? currentCard?.sourceRef?.page ?? currentSourcePin?.pageNumber ?? sec?.pageStart ?? 1
              : sec?.pageStart ?? 1),
          quote: useCardSource
            ? currentCard?.sourceRef?.quote ?? currentSourcePin?.excerpt ?? undefined
            : undefined,
          title: activeDeck.title,
        });
        return;
      }
      setSidebarSectionId(sectionId ?? null);
      setSidebarPageNumber?.(pageNumber ?? null);
      setLocalSidebarOpen((v) => (forceOpen ? true : !v));
    },
    [
      useUnifiedPdfViewer,
      resolvedDocId,
      pdfViewer,
      activeDeck,
      isInArena,
      currentCard,
      currentSourcePin,
      setSidebarSectionId,
      setSidebarPageNumber,
      setLocalSidebarOpen,
    ],
  );

  const closeAllViewers = useCallback(() => {
    setLocalSidebarOpen(false);
    pdfViewer?.closeViewer();
  }, [setLocalSidebarOpen, pdfViewer]);

  return {
    cloudCourseId,
    useUnifiedPdfViewer,
    isCourseViewerOpen: useUnifiedPdfViewer ? Boolean(pdfViewer?.isOpen) : localSidebarOpen,
    openOrToggleCourse,
    closeAllViewers,
  };
}
