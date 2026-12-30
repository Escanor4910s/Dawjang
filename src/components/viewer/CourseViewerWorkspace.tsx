// src/components/viewer/CourseViewerWorkspace.tsx
// Enveloppe unifiée Desktop (PanelGroup unique stable — ne démonte JAMAIS `children`)
// + Mobile (Bottom Sheet 58dvh/92dvh sans démontage) + fermeture propre à la sortie d'écran
// + raccourcis V / Échap en phase capture (évite les doubles fermetures avec l'Arène / QCM / Flashcards).

import React, { useEffect, useRef } from "react";
import { AlertCircle, FileText, Loader2, RefreshCw, Upload, X } from "lucide-react";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { useOptionalCourseViewer } from "@/contexts/CourseViewerContext";
import { useIsMobile } from "@/hooks/useIsMobile";
import { CoursePdfSidebar } from "./CoursePdfSidebar";
import { MobileCourseBottomSheet } from "./MobileCourseBottomSheet";

interface CourseViewerWorkspaceProps {
  children: React.ReactNode;
}

export const CourseViewerWorkspace: React.FC<CourseViewerWorkspaceProps> = ({ children }) => {
  const isMobile = useIsMobile();
  const viewer = useOptionalCourseViewer();
  const closeViewerRef = useRef(viewer?.closeViewer);
  closeViewerRef.current = viewer?.closeViewer;

  // Referme automatiquement la sidebar lors d'un changement de route (démontage de l'écran d'étude)
  useEffect(() => {
    return () => {
      closeViewerRef.current?.();
    };
  }, []);

  // Raccourcis clavier unifiés : Échap en phase capture (prioritaire sur l'écran sous-jacent), V hors saisie/modale
  useEffect(() => {
    if (!viewer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && viewer.isOpen) {
        e.preventDefault();
        e.stopPropagation();
        viewer.closeViewer();
        return;
      }
      if (isMobile) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
        return;
      }
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key.toLowerCase() === "v" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        viewer.toggleViewer();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [viewer, isMobile]);

  if (!viewer) {
    return <>{children}</>;
  }

  const {
    isOpen,
    activeSource,
    activeMeta,
    isResolving,
    isRetrying,
    isAttaching,
    canAttachOriginal,
    pollTimedOut,
    followActiveItem,
    getSignedUrl,
    jumpToPage,
    clearMultiSlideHighlight,
    closeViewer,
    toggleFollow,
    retryConversion,
    attachOriginalFile,
  } = viewer;

  const status = activeMeta?.conversionStatus;
  const hasOriginal = activeMeta?.hasOriginalFile ?? false;
  const isBusy =
    isResolving ||
    isRetrying ||
    isAttaching ||
    ((status === "pending" || status === "processing") && !pollTimedOut);
  const canRetry =
    !isBusy && hasOriginal && (status === "failed" || status === "pending" || pollTimedOut);
  const canAttach = !isBusy && canAttachOriginal && (!hasOriginal || status === "failed");

  const showStatusPanel =
    isOpen && !activeSource && (isResolving || isRetrying || isAttaching || activeMeta !== null);
  const showSidePanel = isOpen && (Boolean(activeSource) || showStatusPanel);

  const sidePanelNode = activeSource ? (
    <CoursePdfSidebar
      variant={isMobile ? "sheet" : "sidebar"}
      source={activeSource}
      getSignedUrl={getSignedUrl}
      followActiveItem={followActiveItem}
      onToggleFollow={toggleFollow}
      onJumpToPage={jumpToPage}
      onClearMultiSlideHighlight={clearMultiSlideHighlight}
      onClose={closeViewer}
      onReindex={hasOriginal ? () => void retryConversion() : undefined}
    />
  ) : (
    <CourseStatusPanel
      title={activeMeta?.title ?? "Support original"}
      isBusy={isBusy}
      isAttaching={isAttaching}
      hasOriginal={hasOriginal}
      status={status}
      errorMessage={activeMeta?.conversionError}
      canRetry={canRetry}
      canAttach={canAttach}
      onRetry={() => void retryConversion()}
      onAttachFile={(file) => void attachOriginalFile(file)}
      onClose={closeViewer}
      isSheet={isMobile}
    />
  );

  // --- MODE MOBILE : session toujours montée en arrière-plan + tiroir glissant ---
  if (isMobile) {
    return (
      <div className="relative min-h-[calc(100dvh-3.5rem)] w-full">
        {children}

        <MobileCourseBottomSheet isOpen={showSidePanel} onClose={closeViewer}>
          {sidePanelNode}
        </MobileCourseBottomSheet>
      </div>
    );
  }

  // --- MODE DESKTOP : UN SEUL arbre PanelGroup stable (zéro démontage de `children` entre fermé/pending/ready) ---
  // Note critique : `react-resizable-panels` force `overflow: hidden` en inline style sur `<Panel>`.
  // Le conteneur interne `[data-study-scroll-pane="true"]` est donc indispensable pour garder un défilement
  // indépendant et fluide de la colonne gauche (QCM, Flashcards, Smart, Résumé, Examen) quand la sidebar est ouverte.
  return (
    <div
      data-course-viewer-workspace="true"
      className={showSidePanel ? "h-[100dvh] max-h-full w-full overflow-hidden" : "w-full"}
    >
      <PanelGroup direction="horizontal" className={showSidePanel ? "h-full w-full" : "w-full"}>
        <Panel
          id="study-main"
          order={1}
          defaultSize={showSidePanel ? 58 : 100}
          minSize={32}
          className={showSidePanel ? "h-full min-w-0" : "w-full"}
        >
          <div
            data-study-scroll-pane="true"
            className={
              showSidePanel
                ? "h-full w-full overflow-y-auto overflow-x-hidden overscroll-contain"
                : "w-full"
            }
          >
            {children}
          </div>
        </Panel>

        {showSidePanel && (
          <>
            <PanelResizeHandle
              aria-label="Redimensionner le support de cours"
              className="group relative flex w-1.5 cursor-col-resize items-center justify-center bg-border/35 transition-colors hover:bg-primary/25 data-[resize-handle-active]:bg-primary/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="h-10 w-1 rounded-full bg-border transition-colors group-hover:bg-primary group-data-[resize-handle-active]:bg-primary" />
            </PanelResizeHandle>

            <Panel
              id="course-viewer"
              order={2}
              defaultSize={42}
              minSize={24}
              maxSize={68}
              className="h-full min-w-0"
            >
              {sidePanelNode}
            </Panel>
          </>
        )}
      </PanelGroup>
    </div>
  );
};

interface CourseStatusPanelProps {
  title: string;
  isBusy: boolean;
  isAttaching: boolean;
  hasOriginal: boolean;
  status?: string;
  errorMessage?: string | null;
  canRetry: boolean;
  canAttach: boolean;
  onRetry: () => void;
  onAttachFile: (file: File) => void;
  onClose: () => void;
  isSheet: boolean;
}

const ACCEPTED_ORIGINAL_FILES = ".pdf,.docx,.pptx,.png,.jpg,.jpeg,.webp";

const CourseStatusPanel: React.FC<CourseStatusPanelProps> = ({
  title,
  isBusy,
  isAttaching,
  hasOriginal,
  status,
  errorMessage,
  canRetry,
  canAttach,
  onRetry,
  onAttachFile,
  onClose,
  isSheet,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <aside
      aria-label="État du support de cours"
      className={`flex h-full flex-col bg-secondary/35 text-foreground ${
        isSheet ? "" : "border-l border-border"
      }`}
    >
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border bg-card px-3">
        <span className="truncate text-xs font-medium text-foreground">{title}</span>
        <button
          type="button"
          onClick={onClose}
          className="rounded-md p-2 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground sm:p-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Fermer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </header>

      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        {isBusy ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin text-primary" aria-hidden="true" />
            <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
              {isAttaching
                ? "Archivage et préparation des diapositives originales…"
                : "Préparation du support original (mise en page identique au professeur)…"}
            </p>
          </>
        ) : !hasOriginal ? (
          <>
            <FileText className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
              Le fichier d&apos;origine n&apos;est pas encore archivé pour cet ancien cours.
              Associe-le une seule fois (PDF, Word ou PowerPoint) pour activer l&apos;affichage
              fidèle partout.
            </p>
          </>
        ) : status === "failed" ? (
          <>
            <AlertCircle className="h-5 w-5 text-destructive" aria-hidden="true" />
            <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
              {errorMessage ?? "La préparation visuelle du document a été interrompue."}
            </p>
          </>
        ) : (
          <>
            <FileText className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">
              Ce cours n&apos;a pas encore été préparé pour l&apos;affichage natif.
            </p>
          </>
        )}

        <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
          {canRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2 text-xs font-medium text-foreground shadow-2xs transition-colors hover:bg-secondary sm:px-3 sm:py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{status === "failed" ? "Réessayer" : "Préparer le support"}</span>
            </button>
          )}

          {canAttach && (
            <>
              <input
                id="course-viewer-attach-file"
                name="courseOriginalFile"
                ref={fileInputRef}
                type="file"
                accept={ACCEPTED_ORIGINAL_FILES}
                className="hidden"
                onChange={(e) => {
                  const picked = e.target.files?.[0];
                  e.target.value = "";
                  if (picked) onAttachFile(picked);
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-medium text-primary-foreground shadow-2xs transition-colors hover:bg-primary/90 sm:px-3 sm:py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {hasOriginal
                    ? "Remplacer le fichier (PDF / DOCX / PPTX)"
                    : "Associer le fichier d'origine"}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </aside>
  );
};
