// src/components/viewer/PptxCourseRenderer.tsx
// Rendu PowerPoint (.pptx) 100 % gratuit côté client (pptx-preview, mode liste pleine hauteur)
// + scaling fluide sans re-parsing au zoom + isolation anti-race + surlignage DOM synchronisé.

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { init as initPptxPreview } from "pptx-preview";
import { highlightQuotesInDom } from "@/lib/viewer/domTextHighlighter";

export interface PptxCourseRendererProps {
  fileBytes: ArrayBuffer;
  containerWidth: number;
  zoom: number;
  activePage: number;
  highlightQueries: string[];
  onPageCountResolved?: (count: number) => void;
}

const BASE_SLIDE_WIDTH = 960;
const FALLBACK_DECK_HEIGHT = 540;

// Compte les montages actifs afin d'éviter qu'un nettoyage obsolète ne déclenche
// le bus global `destroy` de `pptx-preview` sur une instance plus récente.
let activePptxMounts = 0;

export const PptxCourseRenderer: React.FC<PptxCourseRendererProps> = ({
  fileBytes,
  containerWidth,
  zoom,
  activePage,
  highlightQueries,
  onPageCountResolved,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const onPageCountRef = useRef(onPageCountResolved);
  onPageCountRef.current = onPageCountResolved;
  const lastScrolledPageRef = useRef<number | null>(null);

  const [rendered, setRendered] = useState(false);
  const [naturalSize, setNaturalSize] = useState({
    width: BASE_SLIDE_WIDTH,
    height: FALLBACK_DECK_HEIGHT,
  });
  const [error, setError] = useState<string | null>(null);

  const queriesKey = highlightQueries.join("\u001f");

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    let cancelled = false;
    let previewer: ReturnType<typeof initPptxPreview> | null = null;
    activePptxMounts += 1;

    setRendered(false);
    setError(null);
    lastScrolledPageRef.current = null;

    // Slot dédié par exécution : empêche les chevauchements DOM sur bascule rapide / StrictMode
    const slot = document.createElement("div");
    el.replaceChildren(slot);

    (async () => {
      try {
        // Ne pas passer `height` en mode `list` : pptx-preview verrouillerait la hauteur du wrapper à une boîte scrollable fixe
        previewer = initPptxPreview(slot, {
          width: BASE_SLIDE_WIDTH,
          mode: "list",
        });
        await previewer.preview(fileBytes.slice(0));
        if (cancelled) {
          slot.remove();
          return;
        }

        const slides = slot.querySelectorAll<HTMLElement>(
          ".pptx-preview-slide-wrapper, section",
        );
        const count = previewer.slideCount || slides.length || 1;
        onPageCountRef.current?.(Math.max(1, count));
        setRendered(true);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Impossible d'afficher cette présentation PowerPoint.",
          );
        }
      }
    })();

    return () => {
      cancelled = true;
      activePptxMounts = Math.max(0, activePptxMounts - 1);
      slot.remove();
      if (activePptxMounts === 0) {
        try {
          previewer?.destroy();
        } catch {
          // Ignore cleanup errors on rapid unmount
        }
      }
    };
  }, [fileBytes]);

  useLayoutEffect(() => {
    const el = hostRef.current;
    if (!rendered || !el) return;

    const measure = () => {
      const firstSlide = el.querySelector<HTMLElement>(
        ".pptx-preview-slide-wrapper, section",
      );
      const w = firstSlide?.offsetWidth || el.scrollWidth || BASE_SLIDE_WIDTH;
      const h = el.scrollHeight || FALLBACK_DECK_HEIGHT;
      setNaturalSize({ width: Math.max(320, w), height: Math.max(180, h) });
    };

    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [rendered]);

  // Effet 1 : Surlignage découplé du changement de page (ne fait pas rebondir p.2/p.3)
  useEffect(() => {
    const el = hostRef.current;
    if (!rendered || !el) return;

    const matched = highlightQuotesInDom(el, highlightQueries, { scrollToFirst: true });
    lastScrolledPageRef.current = activePage;

    if (matched === 0 && activePage >= 1) {
      const slides = el.querySelectorAll<HTMLElement>(
        ".pptx-preview-slide-wrapper, section",
      );
      const idx = Math.min(activePage - 1, Math.max(0, slides.length - 1));
      slides[idx]?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rendered, queriesKey]);

  // Effet 2 : Navigation explicite par diapositive (barre multi-diapos p.1, p.2, p.3...)
  useEffect(() => {
    const el = hostRef.current;
    if (!rendered || !el || activePage < 1) return;
    if (lastScrolledPageRef.current === activePage) return;
    lastScrolledPageRef.current = activePage;

    const slides = el.querySelectorAll<HTMLElement>(
      ".pptx-preview-slide-wrapper, section",
    );
    if (slides.length === 0) return;
    const idx = Math.min(activePage - 1, slides.length - 1);
    const targetSlide = slides[idx];
    const slideMark = targetSlide?.querySelector<HTMLElement>(
      "mark[data-course-quote-highlight]",
    );
    if (slideMark && typeof slideMark.scrollIntoView === "function") {
      slideMark.scrollIntoView({ behavior: "smooth", block: "center" });
    } else {
      targetSlide?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    }
  }, [rendered, activePage]);

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
      >
        {error}
      </div>
    );
  }

  const targetWidth = Math.max(240, containerWidth) * zoom;
  const scale = targetWidth / naturalSize.width;
  const scaledHeight = Math.ceil(naturalSize.height * scale);

  return (
    <div
      data-course-pptx-renderer="true"
      style={{ width: Math.round(targetWidth), height: scaledHeight }}
      className="relative mx-auto overflow-hidden"
    >
      <style>{`
        .dawjang-pptx-host .pptx-preview-wrapper {
          background: transparent !important;
          height: auto !important;
          overflow: visible !important;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 14px;
          padding: 0 !important;
        }
        .dawjang-pptx-host .pptx-preview-slide-wrapper {
          color: #111827;
          border-radius: 8px;
          overflow: hidden;
          box-shadow: 0 2px 12px rgba(15, 23, 42, 0.14);
        }
      `}</style>
      <div
        ref={hostRef}
        style={{
          width: naturalSize.width,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
        }}
        className="dawjang-pptx-host"
      />
    </div>
  );
};
