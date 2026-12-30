import React, { useEffect, useMemo, useRef, useState } from "react";
import { FileText, Search, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { loadDeckSourceFile } from "@/lib/smart-flashcards/sourceFileStore";
import type { SmartDeck } from "@/lib/smart-flashcards/types";

interface CourseSourceSidebarProps {
  deck: SmartDeck;
  activeSectionId?: string | null;
  activeSectionTitle?: string | null;
  activePageNumber?: number | null;
  activeExcerpt?: string | null;
  onClose: () => void;
}

export const CourseSourceSidebar: React.FC<CourseSourceSidebarProps> = ({
  deck,
  activeSectionId,
  activeSectionTitle,
  activePageNumber,
  activeExcerpt,
  onClose,
}) => {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfFileName, setPdfFileName] = useState<string | null>(null);
  const [tab, setTab] = useState<"pdf" | "verbatim">("verbatim");
  const [searchQuery, setSearchQuery] = useState("");
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  const activeSection = useMemo(() => {
    if (!deck.sections?.length) return null;
    return (
      deck.sections.find((s) => s.id === activeSectionId) ||
      deck.sections.find((s) => s.title === activeSectionTitle) ||
      deck.sections[0]
    );
  }, [deck.sections, activeSectionId, activeSectionTitle]);

  const targetPage = activePageNumber ?? activeSection?.pageStart ?? 1;

  // Charge le PDF original depuis IndexedDB (isolé par userId)
  useEffect(() => {
    let objectUrl: string | null = null;
    let mounted = true;

    (async () => {
      try {
        const sessionRes = await supabase.auth.getSession();
        const userId = sessionRes?.data?.session?.user?.id;
        if (!userId) return;

        const record = await loadDeckSourceFile(userId, deck.id);
        if (!mounted || !record) return;

        const isPdf =
          record.mimeType === "application/pdf" ||
          record.fileName.toLowerCase().endsWith(".pdf");

        if (isPdf) {
          objectUrl = URL.createObjectURL(record.blob);
          setPdfUrl(objectUrl);
          setPdfFileName(record.fileName);
          setTab("pdf");
        }
      } catch {
        // Repli silencieux sur l'onglet texte source
      }
    })();

    return () => {
      mounted = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [deck.id]);

  // Défile automatiquement vers la section active en vue texte verbatim
  useEffect(() => {
    if (tab !== "verbatim" || !activeSection?.id) return;
    const node = sectionRefs.current[activeSection.id];
    if (node && typeof node.scrollIntoView === "function") {
      node.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [tab, activeSection?.id]);

  // Surlignage léger lors d'une recherche ou via l'épingle source (Source Pin) de la carte active
  const renderHighlighted = (text: string, isCurrentSection: boolean) => {
    const q = searchQuery.trim();
    if (q.length >= 2) {
      const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const parts = text.split(new RegExp(`(${escaped})`, "gi"));
      return parts.map((part, idx) =>
        part.toLowerCase() === q.toLowerCase() ? (
          <mark key={idx} className="bg-primary/20 text-foreground rounded px-0.5">
            {part}
          </mark>
        ) : (
          part
        )
      );
    }

    const pinNeedle = isCurrentSection ? (activeExcerpt || "").trim().slice(0, 90) : "";
    if (pinNeedle.length >= 18) {
      const idx = text.toLowerCase().indexOf(pinNeedle.toLowerCase());
      if (idx !== -1) {
        const end = Math.min(text.length, idx + (activeExcerpt || "").trim().length);
        return (
          <>
            {text.slice(0, idx)}
            <mark className="bg-primary/20 text-foreground rounded px-0.5">
              {text.slice(idx, end)}
            </mark>
            {text.slice(end)}
          </>
        );
      }
    }

    return text;
  };

  return (
    <aside
      aria-label="Cours original du professeur"
      className="fixed inset-0 sm:inset-y-0 sm:left-auto sm:right-0 z-40 w-full sm:w-[440px] lg:w-[500px] bg-card sm:border-l border-border shadow-2xl flex flex-col animate-in slide-in-from-right duration-200"
    >
      {/* En-tête minimaliste */}
      <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-foreground truncate">
              {pdfFileName || deck.title}
            </p>
            {activeSection && (
              <p className="text-[11px] text-muted-foreground truncate tabular-nums">
                {activeSection.title}
                {activePageNumber ?? activeSection.pageStart
                  ? ` · p. ${activePageNumber ?? activeSection.pageStart}`
                  : ""}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {pdfUrl && (
            <div
              role="group"
              aria-label="Affichage du cours source"
              className="inline-flex rounded-lg border border-border bg-secondary/60 p-0.5"
            >
              <button
                type="button"
                aria-pressed={tab === "pdf"}
                onClick={() => setTab("pdf")}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  tab === "pdf"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                PDF original
              </button>
              <button
                type="button"
                aria-pressed={tab === "verbatim"}
                onClick={() => setTab("verbatim")}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  tab === "verbatim"
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Texte source
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le cours"
            className="flex min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:p-1.5 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Corps : PDF natif du navigateur OU texte verbatim exact du professeur */}
      {tab === "pdf" && pdfUrl ? (
        <div className="flex-1 bg-background">
          <iframe
            key={`${pdfUrl}#page=${targetPage}`}
            src={`${pdfUrl}#page=${targetPage}&view=FitH`}
            title="Cours original PDF"
            className="w-full h-full border-0"
          />
        </div>
      ) : (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="px-4 py-2.5 border-b border-border/70 flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
            <input
              id="smart-source-sidebar-search"
              name="sourceSearch"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Rechercher dans le cours original"
              placeholder="Rechercher dans le cours original…"
              className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Effacer la recherche"
                className="text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 space-y-4">
            {(deck.sections || []).length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-8">
                Texte source non disponible pour ce paquet.
              </p>
            ) : (
              deck.sections.map((sec) => {
                const isCurrent = activeSection?.id === sec.id;
                return (
                  <section
                    key={sec.id}
                    ref={(el) => {
                      sectionRefs.current[sec.id] = el;
                    }}
                    className={`rounded-xl border p-3.5 space-y-2 transition-colors ${
                      isCurrent
                        ? "border-primary/50 bg-primary/5"
                        : "border-border/70 bg-background/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-semibold text-foreground">{sec.title}</h4>
                      {sec.pageStart && (
                        <span className="text-[10px] font-mono text-muted-foreground shrink-0 tabular-nums">
                          p. {sec.pageStart}
                          {sec.pageEnd && sec.pageEnd !== sec.pageStart ? `–${sec.pageEnd}` : ""}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-foreground/85 leading-relaxed whitespace-pre-wrap font-sans">
                      {renderHighlighted(sec.content, isCurrent)}
                    </p>
                  </section>
                );
              })
            )}
          </div>
        </div>
      )}
    </aside>
  );
};
