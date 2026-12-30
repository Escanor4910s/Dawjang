// src/components/viewer/StudySplitLayout.tsx
// Split-Pane redimensionnable desktop stable (ne démonte jamais `children` lors des bascules ouvert/fermé)
// basé sur react-resizable-panels v2.1.9, avec raccourcis clavier V et Échap (capture phase).

import React, { useEffect } from "react";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { CoursePdfSidebar, type ActiveCourseSource } from "./CoursePdfSidebar";

interface StudySplitLayoutProps {
  children: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  source: ActiveCourseSource | null;
  getSignedUrl: (path: string) => Promise<string>;
  followActiveItem: boolean;
  onToggleFollow: () => void;
  onReindex?: () => void;
}

export const StudySplitLayout: React.FC<StudySplitLayoutProps> = ({
  children,
  isOpen,
  onToggle,
  onClose,
  source,
  getSignedUrl,
  followActiveItem,
  onToggleFollow,
  onReindex,
}) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable) {
        return;
      }
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key.toLowerCase() === "v" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        onToggle();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isOpen, onToggle, onClose]);

  const showSidebar = isOpen && Boolean(source);

  return (
    <div className={showSidebar ? "h-[100dvh] w-full overflow-hidden" : "w-full"}>
      <PanelGroup direction="horizontal" className={showSidebar ? "h-full w-full" : "w-full"}>
        <Panel
          id="study-main"
          order={1}
          defaultSize={showSidebar ? 58 : 100}
          minSize={35}
          className={showSidebar ? "h-full overflow-y-auto" : "w-full"}
        >
          {children}
        </Panel>

        {showSidebar && source && (
          <>
            <PanelResizeHandle
              aria-label="Redimensionner le support de cours"
              className="group relative flex w-1.5 cursor-col-resize items-center justify-center bg-transparent transition-colors hover:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="h-10 w-1 rounded-full bg-border transition-colors group-hover:bg-primary" />
            </PanelResizeHandle>

            <Panel id="course-viewer" order={2} defaultSize={42} minSize={25} maxSize={65} className="h-full">
              <CoursePdfSidebar
                source={source}
                getSignedUrl={getSignedUrl}
                followActiveItem={followActiveItem}
                onToggleFollow={onToggleFollow}
                onClose={onClose}
                onReindex={onReindex}
              />
            </Panel>
          </>
        )}
      </PanelGroup>
    </div>
  );
};
