// src/components/viewer/DocxCourseRenderer.tsx
// Rendu Word (.docx) 100 % gratuit côté client (docx-preview) + surlignage DOM synchronisé.
// Rendu isolé hors DOM puis commité uniquement si non annulé (protection StrictMode / changements rapides).

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { renderAsync } from "docx-preview";
import { highlightQuotesInDom } from "@/lib/viewer/domTextHighlighter";

export interface DocxCourseRendererProps {
  fileBytes: ArrayBuffer;
  containerWidth: number;
  zoom: number;
  activePage: number;
  highlightQueries: string[];
  onPageCountResolved?: (count: number) => void;
}

export const DocxCourseRenderer: React.FC<DocxCourseRendererProps> = ({
  fileBytes,
  containerWidth,
  zoom,
  activePage,
  highlightQueries,
  onPageCountResolved,
}) => {
  const styleHostRef = useRef<HTMLDivElement>(null);
  const bodyHostRef = useRef<HTMLDivElement>(null);
  const onPageCountRef = useRef(onPageCountResolved);
  onPageCountRef.current = onPageCountResolved;
  const lastScrolledPageRef = useRef<number | null>(null);
  const hasMatchedHighlightRef = useRef(false);

  const [rendered, setRendered] = useState(false);
  const [naturalSize, setNaturalSize] = useState({ width: 794, height: 1123 });
  const [error, setError] = useState<string | null>(null);

  const queriesKey = highlightQueries.join("\u001f");

  useEffect(() => {
    const bodyEl = bodyHostRef.current;
    const styleEl = styleHostRef.current;
    if (!bodyEl || !styleEl) return;

    let cancelled = false;
    setRendered(false);
    setError(null);
    lastScrolledPageRef.current = null;
    hasMatchedHighlightRef.current = false;
    bodyEl.innerHTML = "";
    styleEl.innerHTML = "";

    // Conteneurs détachés : empêche un renderAsync annulé d'écraser un document plus récent
    const detachedBody = document.createElement("div");
    const detachedStyle = document.createElement("div");

    (async () => {
      try {
        await renderAsync(fileBytes.slice(0), detachedBody, detachedStyle, {
          className: "dawjang-docx",
          inWrapper: true,
          ignoreWidth: false,
          ignoreHeight: false,
          ignoreFonts: false,
          breakPages: true,
          ignoreLastRenderedPageBreak: false,
          renderHeaders: true,
          renderFooters: true,
          renderFootnotes: true,
        });

        if (cancelled) return;
        styleEl.replaceChildren(...Array.from(detachedStyle.childNodes));
        bodyEl.replaceChildren(...Array.from(detachedBody.childNodes));

        const sections = bodyEl.querySelectorAll("section.dawjang-docx");
        onPageCountRef.current?.(Math.max(1, sections.length));
        setRendered(true);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Impossible d'afficher ce document Word.",
          );
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [fileBytes]);

  useLayoutEffect(() => {
    const bodyEl = bodyHostRef.current;
    if (!rendered || !bodyEl) return;

    const measure = () => {
      const firstPage = bodyEl.querySelector<HTMLElement>("section.dawjang-docx");
      const w = firstPage?.offsetWidth || bodyEl.scrollWidth || 794;
      const h = bodyEl.scrollHeight || 1123;
      setNaturalSize({ width: Math.max(320, w), height: Math.max(320, h) });
    };

    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(bodyEl);
    return () => ro.disconnect();
  }, [rendered]);

  // Effet 1 : Surlignage découplé du changement de page (ne fait pas rebondir les clics p.2/p.3)
  useEffect(() => {
    const bodyEl = bodyHostRef.current;
    if (!rendered || !bodyEl) return;

    const matched = highlightQuotesInDom(bodyEl, highlightQueries, { scrollToFirst: true });
    hasMatchedHighlightRef.current = matched > 0;
    lastScrolledPageRef.current = activePage;

    if (matched === 0 && activePage >= 1) {
      const sections = bodyEl.querySelectorAll<HTMLElement>("section.dawjang-docx");
      const idx = Math.min(activePage - 1, Math.max(0, sections.length - 1));
      sections[idx]?.scrollIntoView?.({ behavior: "smooth", block: "start" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rendered, queriesKey]);

  // Effet 2 : Navigation explicite par page (barre multi-diapos p.1, p.2, p.3...)
  useEffect(() => {
    const bodyEl = bodyHostRef.current;
    if (!rendered || !bodyEl || activePage < 1) return;
    if (lastScrolledPageRef.current === activePage) return;
    lastScrolledPageRef.current = activePage;

    const sections = bodyEl.querySelectorAll<HTMLElement>("section.dawjang-docx");
    if (sections.length === 0) return;
    const idx = Math.min(activePage - 1, sections.length - 1);
    const targetSection = sections[idx];
    const sectionMark = targetSection?.querySelector<HTMLElement>(
      "mark[data-course-quote-highlight]",
    );
    if (sectionMark && typeof sectionMark.scrollIntoView === "function") {
      sectionMark.scrollIntoView({ behavior: "smooth", block: "center" });
    } else {
      targetSection?.scrollIntoView?.({ behavior: "smooth", block: "start" });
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

  const targetWidth = Math.max(220, containerWidth) * zoom;
  const scale = targetWidth / naturalSize.width;
  const scaledHeight = Math.ceil(naturalSize.height * scale);

  return (
    <div
      data-course-docx-renderer="true"
      style={{ width: Math.round(targetWidth), height: scaledHeight }}
      className="relative mx-auto overflow-hidden"
    >
      <div ref={styleHostRef} />
      <style>{`
        .dawjang-docx-host .dawjang-docx-wrapper {
          background: transparent !important;
          padding: 0 !important;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 16px;
        }
        .dawjang-docx-host section.dawjang-docx {
          background: #ffffff !important;
          color: #111827 !important;
          box-shadow: 0 2px 12px rgba(15, 23, 42, 0.12) !important;
          border-radius: 8px;
          margin-bottom: 0 !important;
        }
      `}</style>
      <div
        ref={bodyHostRef}
        style={{
          width: naturalSize.width,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
        }}
        className="dawjang-docx-host"
      />
    </div>
  );
};
