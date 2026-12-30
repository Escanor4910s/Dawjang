// src/components/viewer/CoursePdfSidebar.tsx
// Lecteur PDF natif fidèle au pixel près :
// - Cycle de vie PDF.js sain (zéro autodestruction, AbortController sur fetch, try/catch)
// - Rendu HiDPI double tampon hors écran + libération mémoire GPU Safari iOS sur défilement/démontage
// - Effets séparés (changer le surlignage ne redessine pas le bitmap) + badge scan uniquement si page sans texte

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import {
  FileText,
  Link2,
  Link2Off,
  Loader2,
  Maximize2,
  RefreshCw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  findQuoteMatchesOnPage,
  mergeLineRects,
  type HighlightRect,
} from "@/lib/pdf/textMatcher";
import {
  getHighlightsForCoursePage,
  type MultiSlideHighlightPayload,
} from "@/lib/courseSlideHighlighter";
import {
  deleteCachedPdfBytes,
  getCachedPdfBytes,
  setCachedPdfBytes,
} from "@/lib/pdf/pdfCache";
import { usePinchToZoom } from "@/hooks/usePinchToZoom";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const DocxCourseRenderer = React.lazy(() =>
  import("./DocxCourseRenderer").then((m) => ({ default: m.DocxCourseRenderer })),
);

const PptxCourseRenderer = React.lazy(() =>
  import("./PptxCourseRenderer").then((m) => ({ default: m.PptxCourseRenderer })),
);

export type ViewerDocFormat = "pdf" | "docx" | "pptx" | "image";

export function detectViewerDocFormat(path: string, bytes: ArrayBuffer): ViewerDocFormat {
  const clean = path.replace(/^originals::/, "").split("?")[0].toLowerCase();
  if (clean.endsWith(".docx")) return "docx";
  if (clean.endsWith(".pptx")) return "pptx";
  if (/\.(png|jpe?g|webp)$/.test(clean)) return "image";

  const head = new Uint8Array(bytes.slice(0, 12));
  if (head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46) {
    return "pdf";
  }
  if (
    (head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) ||
    (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) ||
    (head[0] === 0x52 &&
      head[1] === 0x49 &&
      head[2] === 0x46 &&
      head[3] === 0x46 &&
      head[8] === 0x57 &&
      head[9] === 0x45 &&
      head[10] === 0x42 &&
      head[11] === 0x50)
  ) {
    return "image";
  }
  return "pdf";
}

function inferImageMime(path: string): string {
  const clean = path.split("?")[0].toLowerCase();
  if (clean.endsWith(".png")) return "image/png";
  if (clean.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

export interface ActiveCourseSource {
  documentId: string;
  viewerPdfPath: string;
  title: string;
  page: number;
  quote?: string;
  multiSlideHighlight?: MultiSlideHighlightPayload | null;
}

interface CoursePdfSidebarProps {
  source: ActiveCourseSource | null;
  getSignedUrl: (path: string) => Promise<string>;
  followActiveItem: boolean;
  onToggleFollow: () => void;
  onClose: () => void;
  onJumpToPage?: (page: number) => void;
  onClearMultiSlideHighlight?: () => void;
  onReindex?: () => void;
  variant?: "sidebar" | "sheet";
}

export const CoursePdfSidebar: React.FC<CoursePdfSidebarProps> = ({
  source,
  getSignedUrl,
  followActiveItem,
  onToggleFollow,
  onClose,
  onJumpToPage,
  onClearMultiSlideHighlight,
  onReindex,
  variant = "sidebar",
}) => {
  const isSheet = variant === "sheet";
  const [docFormat, setDocFormat] = useState<ViewerDocFormat>("pdf");
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [rawBytes, setRawBytes] = useState<ArrayBuffer | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [containerWidth, setContainerWidth] = useState(isSheet ? 360 : 520);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const zoomContentRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const getSignedUrlRef = useRef(getSignedUrl);
  getSignedUrlRef.current = getSignedUrl;

  usePinchToZoom({
    scrollContainerRef,
    contentRef: zoomContentRef,
    zoom,
    minZoom: 0.6,
    maxZoom: 2.5,
    onCommitZoom: setZoom,
  });

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const horizontalPadding = isSheet ? 16 : 32;
    const ro = new ResizeObserver(([entry]) => {
      const next = Math.floor(entry.contentRect.width - horizontalPadding);
      if (next > 160) setContainerWidth(next);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [isSheet]);

  const viewerPath = source?.viewerPdfPath ?? null;

  // Cycle de vie unique du document (PDF / Word / PowerPoint / Image) : cache IndexedDB puis Storage
  useEffect(() => {
    if (!viewerPath) {
      setDocFormat("pdf");
      setPdfDoc(null);
      setRawBytes(null);
      setNumPages(0);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    let currentTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    const abortController = new AbortController();

    setDocFormat("pdf");
    setPdfDoc(null);
    setRawBytes(null);
    setNumPages(0);
    setError(null);
    setLoading(true);

    (async () => {
      try {
        let bytes = await getCachedPdfBytes(viewerPath);
        if (cancelled) return;

        if (!bytes) {
          const url = await getSignedUrlRef.current(viewerPath);
          if (cancelled) return;
          const res = await fetch(url, { signal: abortController.signal });
          if (!res.ok) throw new Error("Impossible de charger le support original.");
          bytes = await res.arrayBuffer();
          if (cancelled) return;
          await setCachedPdfBytes(viewerPath, bytes.slice(0));
        }

        if (cancelled) return;
        const detected = detectViewerDocFormat(viewerPath, bytes);
        setDocFormat(detected);

        if (detected !== "pdf") {
          setRawBytes(bytes.slice(0));
          if (detected === "image") setNumPages(1);
          return;
        }

        currentTask = pdfjsLib.getDocument({
          data: bytes.slice(0),
          // 0 = pdfjsLib.VerbosityLevel.ERRORS (évite le bruit console `Warning: TT:`)
          verbosity: 0,
        });
        const doc = await currentTask.promise;
        if (cancelled) {
          void currentTask.destroy();
          return;
        }

        setPdfDoc(doc);
        setNumPages(doc.numPages);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Erreur de lecture du document.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      abortController.abort();
      if (currentTask) {
        void currentTask.destroy();
      }
    };
  }, [viewerPath, reloadNonce]);

  // Gestion propre de l'ObjectURL pour le rendu image
  useEffect(() => {
    if (docFormat !== "image" || !rawBytes || !viewerPath) {
      setImageUrl(null);
      return;
    }
    const blob = new Blob([rawBytes], { type: inferImageMime(viewerPath) });
    const objectUrl = URL.createObjectURL(blob);
    setImageUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [docFormat, rawBytes, viewerPath]);

  const domHighlightQueries = useMemo(() => {
    const list: string[] = [];
    if (source?.quote) list.push(source.quote);
    if (source?.multiSlideHighlight) {
      source.multiSlideHighlight.anchors.forEach((a) => {
        if (a.quote) list.push(a.quote);
      });
      if (list.length === 0) {
        list.push(...source.multiSlideHighlight.fallbackKeywords.slice(0, 4));
      }
    }
    return list;
  }, [source?.quote, source?.multiSlideHighlight]);

  const activePage =
    numPages > 0 && source?.page ? Math.min(Math.max(1, source.page), numPages) : 1;

  // Défilement automatique vers la page cible quand la source ou la page pinée change
  useEffect(() => {
    if (!pdfDoc || !source?.page || numPages === 0) return;
    const el = pageRefs.current.get(activePage);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [
    pdfDoc,
    numPages,
    activePage,
    source?.page,
    source?.quote,
    source?.multiSlideHighlight,
  ]);

  if (!source) return null;

  const handleReindexClick = async () => {
    if (!onReindex) return;
    await deleteCachedPdfBytes(source.viewerPdfPath);
    setReloadNonce((n) => n + 1);
    onReindex();
  };

  const showFollowLabel = !isSheet && containerWidth >= 460;
  const showFitButton = !isSheet && containerWidth >= 500;

  return (
    <aside
      aria-label="Support de cours original"
      className={`flex h-full w-full min-w-0 flex-col bg-secondary/35 text-foreground ${
        isSheet ? "" : "border-l border-border"
      }`}
    >
      {/* Barre d'outils minimaliste anti-collision (s'adapte dynamiquement à la largeur de la sidebar) */}
      <header className="group flex h-12 shrink-0 items-center justify-between gap-2 overflow-hidden border-b border-border bg-card px-2.5 sm:px-3">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
          <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span
            className="min-w-0 truncate text-xs font-medium text-foreground"
            title={source.title}
          >
            {source.title}
          </span>
          {numPages > 0 && (
            <span className="shrink-0 whitespace-nowrap rounded-md bg-secondary px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
              {activePage}/{numPages}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={onToggleFollow}
            aria-pressed={followActiveItem}
            aria-label={
              followActiveItem
                ? "Désactiver la synchronisation automatique du cours"
                : "Activer la synchronisation automatique du cours"
            }
            title={followActiveItem ? "Synchronisation active (Suivre)" : "Synchronisation figée"}
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              followActiveItem
                ? "bg-primary/15 text-primary"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            }`}
          >
            {followActiveItem ? (
              <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Link2Off className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            {showFollowLabel && <span>Suivre</span>}
          </button>

          <span className="mx-0.5 h-4 w-px shrink-0 bg-border" aria-hidden="true" />

          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}
            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Zoom arrière"
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setZoom(1)}
            title="Ajuster à la largeur (100 %)"
            className="shrink-0 rounded-md px-1.5 py-1 font-mono text-[11px] tabular-nums text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {Math.round(zoom * 100)}%
          </button>

          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.15).toFixed(2)))}
            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Zoom avant"
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          {showFitButton && (
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="inline-flex rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title="Ajuster la diapositive"
              aria-label="Ajuster à la largeur"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}

          {onReindex && (
            <button
              type="button"
              onClick={() => void handleReindexClick()}
              title="Actualiser l'indexation du cours"
              aria-label="Actualiser l'indexation du cours"
              className="hidden sm:inline-flex rounded-md p-1.5 text-muted-foreground opacity-55 transition-[opacity,background-color,color] duration-150 hover:bg-secondary hover:text-foreground hover:opacity-100 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            title="Fermer (Échap)"
            aria-label="Fermer le support de cours"
            className="ml-0.5 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Barre de navigation multi-diapositives active (amont / cible / aval) */}
      {source.multiSlideHighlight && source.multiSlideHighlight.pages.length > 0 && (
        <div
          data-multi-slide-pin-bar="true"
          className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-secondary/45 px-2.5 py-1.5 sm:px-3"
        >
          <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
            <span
              className="shrink-0 truncate max-w-[140px] text-[11px] font-medium text-foreground"
              title={source.multiSlideHighlight.label}
            >
              {source.multiSlideHighlight.label}
            </span>
            <span className="h-3 w-px shrink-0 bg-border" aria-hidden="true" />
            <div className="flex shrink-0 items-center gap-1">
              {source.multiSlideHighlight.pages.map((p) => {
                const isCurrent = p === activePage;
                const isPrimary = p === source.multiSlideHighlight?.primaryPage;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      if (onJumpToPage) {
                        onJumpToPage(p);
                      } else {
                        const targetEl = pageRefs.current.get(p);
                        targetEl?.scrollIntoView({
                          behavior: "smooth",
                          block: "start",
                        });
                      }
                    }}
                    title={
                      isPrimary
                        ? `Page principale ${p}`
                        : p < (source.multiSlideHighlight?.primaryPage ?? p)
                        ? `Page en amont ${p}`
                        : `Page en aval ${p}`
                    }
                    className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] tabular-nums transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      isCurrent
                        ? "bg-amber-500/25 font-semibold text-amber-900 dark:text-amber-200 ring-1 ring-amber-500/50"
                        : "bg-card text-muted-foreground hover:bg-secondary hover:text-foreground border border-border/70"
                    }`}
                  >
                    p.{p}
                  </button>
                );
              })}
            </div>
          </div>

          {onClearMultiSlideHighlight && (
            <button
              type="button"
              onClick={onClearMultiSlideHighlight}
              title="Effacer le surlignage multi-diapos"
              aria-label="Effacer le surlignage multi-diapos"
              className="shrink-0 rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors cursor-pointer"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* Zone de défilement des pages */}
      <div
        ref={scrollContainerRef}
        className={`flex-1 overflow-auto overscroll-contain touch-pan-x touch-pan-y ${
          isSheet ? "p-2" : "p-4"
        }`}
      >
        {loading && (
          <div className="flex h-40 items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
            <span>Chargement du support original…</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
          >
            {error}
          </div>
        )}

        {(pdfDoc || rawBytes) && (
          <div
            ref={zoomContentRef}
            onDoubleClick={() => setZoom((z) => (z > 1.05 ? 1 : 1.65))}
            className="mx-auto flex w-max min-w-full flex-col items-center gap-4"
          >
            {docFormat === "pdf" &&
              pdfDoc &&
              Array.from({ length: numPages }, (_, i) => i + 1).map((pageNumber) => (
                <div
                  key={pageNumber}
                  ref={(el) => {
                    if (el) pageRefs.current.set(pageNumber, el);
                    else pageRefs.current.delete(pageNumber);
                  }}
                >
                  <PdfPageCanvas
                    pdfDoc={pdfDoc}
                    pageNumber={pageNumber}
                    targetWidth={containerWidth * zoom}
                    maxDpr={isSheet ? 1.5 : 2}
                    isActivePage={pageNumber === activePage}
                    highlightQuote={pageNumber === activePage ? source.quote : undefined}
                    multiSlideHighlight={source.multiSlideHighlight}
                  />
                </div>
              ))}

            {docFormat === "docx" && rawBytes && (
              <Suspense
                fallback={
                  <div className="flex h-40 items-center justify-center gap-2 text-xs text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
                    <span>Mise en page du document Word…</span>
                  </div>
                }
              >
                <DocxCourseRenderer
                  fileBytes={rawBytes}
                  containerWidth={containerWidth}
                  zoom={zoom}
                  activePage={activePage}
                  highlightQueries={domHighlightQueries}
                  onPageCountResolved={setNumPages}
                />
              </Suspense>
            )}

            {docFormat === "pptx" && rawBytes && (
              <Suspense
                fallback={
                  <div className="flex h-40 items-center justify-center gap-2 text-xs text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
                    <span>Mise en page des diapositives PowerPoint…</span>
                  </div>
                }
              >
                <PptxCourseRenderer
                  fileBytes={rawBytes}
                  containerWidth={containerWidth}
                  zoom={zoom}
                  activePage={activePage}
                  highlightQueries={domHighlightQueries}
                  onPageCountResolved={setNumPages}
                />
              </Suspense>
            )}

            {docFormat === "image" && imageUrl && (
              <img
                src={imageUrl}
                alt={source.title}
                style={{ width: Math.round(Math.max(220, containerWidth) * zoom) }}
                className="rounded-lg bg-white shadow-sm ring-1 ring-border"
              />
            )}
          </div>
        )}
      </div>
    </aside>
  );
};

interface PdfPageCanvasProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  targetWidth: number;
  maxDpr?: number;
  isActivePage: boolean;
  highlightQuote?: string;
  multiSlideHighlight?: MultiSlideHighlightPayload | null;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  pdfDoc,
  pageNumber,
  targetWidth,
  maxDpr = 2,
  isActivePage,
  highlightQuote,
  multiSlideHighlight,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [inWindow, setInWindow] = useState(isActivePage);
  const [aspectRatio, setAspectRatio] = useState(0.75);
  const [rects, setRects] = useState<HighlightRect[]>([]);
  const [isScannedPage, setIsScannedPage] = useState(false);

  const displayWidth = Math.round(targetWidth);
  const displayHeight = Math.round(targetWidth * aspectRatio);

  // Fenêtre de rendu paresseux avec libération GPU hors viewport (critique sur Safari iOS)
  useEffect(() => {
    if (isActivePage) {
      setInWindow(true);
      return;
    }
    const el = wrapperRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInWindow(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        setInWindow(entry.isIntersecting);
      },
      { rootMargin: "1200px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [isActivePage]);

  // Libère la mémoire GPU du canvas visible dès que la page sort de la fenêtre ou au démontage
  useEffect(() => {
    const visibleCanvas = canvasRef.current;
    if (!inWindow && visibleCanvas) {
      visibleCanvas.width = 0;
      visibleCanvas.height = 0;
    }
  }, [inWindow]);

  useEffect(() => {
    return () => {
      const visibleCanvas = canvasRef.current;
      if (visibleCanvas) {
        visibleCanvas.width = 0;
        visibleCanvas.height = 0;
      }
    };
  }, []);

  // Effet 1 : Rendu HiDPI sur canvas hors écran (ne se relance pas quand seule la citation change)
  useEffect(() => {
    if (!inWindow) return;
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;
    let offscreen: HTMLCanvasElement | null = null;

    (async () => {
      let page: pdfjsLib.PDFPageProxy | null = null;
      try {
        page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const unscaled = page.getViewport({ scale: 1 });
        const ratio = unscaled.height / unscaled.width;
        setAspectRatio((prev) => (Math.abs(prev - ratio) > 0.001 ? ratio : prev));

        const scale = targetWidth / unscaled.width;
        const viewport = page.getViewport({ scale });
        const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);

        offscreen = document.createElement("canvas");
        offscreen.width = Math.max(1, Math.floor(viewport.width * dpr));
        offscreen.height = Math.max(1, Math.floor(viewport.height * dpr));
        const offCtx = offscreen.getContext("2d");

        if (offCtx) {
          offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          renderTask = page.render({ canvasContext: offCtx, canvas: offscreen, viewport });
          try {
            await renderTask.promise;
          } catch {
            return;
          }
        }

        if (cancelled) return;

        const visibleCanvas = canvasRef.current;
        if (visibleCanvas && offscreen) {
          visibleCanvas.width = offscreen.width;
          visibleCanvas.height = offscreen.height;
          const visCtx = visibleCanvas.getContext("2d");
          visCtx?.drawImage(offscreen, 0, 0);
        }
      } catch {
        // Ignore les erreurs transitoires lors d'une annulation ou destruction de document
      } finally {
        if (offscreen) {
          offscreen.width = 0;
          offscreen.height = 0;
        }
        // Appelle cleanup uniquement après la fin/annulation du renderTask
        if (page) {
          try {
            page.cleanup();
          } catch {
            // ignore
          }
        }
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, targetWidth, maxDpr, inWindow]);

  const pagePinInfo = getHighlightsForCoursePage(multiSlideHighlight, pageNumber);
  const pageQueriesKey = pagePinInfo.isHighlightedPage
    ? pagePinInfo.queries.join("\u001f")
    : highlightQuote || "";

  // Effet 2 : Surlignage en % découplé du rendu bitmap (mono-citation OU multi-diapositives amont/cible/aval)
  useEffect(() => {
    const queries = pagePinInfo.isHighlightedPage
      ? pagePinInfo.queries
      : highlightQuote
      ? [highlightQuote]
      : [];

    if (!inWindow || queries.length === 0) {
      setRects([]);
      setIsScannedPage(false);
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const collected: HighlightRect[] = [];
        let hasText = true;
        for (const q of queries.slice(0, 5)) {
          const result = await findQuoteMatchesOnPage(page, q);
          if (cancelled) return;
          if (!result.pageHasSelectableText) {
            hasText = false;
            break;
          }
          collected.push(...result.rects);
        }
        if (!cancelled) {
          setRects(mergeLineRects(collected));
          setIsScannedPage(!hasText);
        }
      } catch {
        if (!cancelled) {
          setRects([]);
          setIsScannedPage(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNumber, inWindow, pageQueriesKey]);

  const isMultiLinkedPage = pagePinInfo.isHighlightedPage;
  const showScannedTargetHint =
    (isActivePage || isMultiLinkedPage) && Boolean(pageQueriesKey) && isScannedPage;
  const showRelationBadge =
    isMultiLinkedPage &&
    Boolean(multiSlideHighlight && multiSlideHighlight.pages.length > 1);
  const relationLabel =
    pagePinInfo.relation === "primary"
      ? "Diapo cible"
      : pagePinInfo.relation === "upstream"
      ? "Amont"
      : "Aval";

  return (
    <div
      ref={wrapperRef}
      style={{ width: displayWidth, height: displayHeight }}
      className={`relative overflow-hidden rounded-lg bg-white shadow-sm ring-1 transition-shadow ${
        isActivePage
          ? "ring-2 ring-amber-400"
          : isMultiLinkedPage
          ? "ring-2 ring-amber-400/65"
          : "ring-border"
      }`}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />

      {showRelationBadge && !showScannedTargetHint && (
        <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-amber-950/75 px-2 py-0.5 text-[10px] font-medium text-amber-100">
          {relationLabel}
        </span>
      )}

      {showScannedTargetHint && (
        <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-amber-950/80 px-2 py-0.5 text-[10px] font-medium text-amber-100">
          Page ciblée — texte non sélectionnable
        </span>
      )}

      {rects.map((r, i) => (
        <div
          key={i}
          style={{
            left: `${r.left}%`,
            top: `${r.top}%`,
            width: `${r.width}%`,
            height: `${r.height}%`,
          }}
          className="pointer-events-none absolute rounded-sm bg-amber-300/45 mix-blend-multiply ring-1 ring-amber-400/70"
        />
      ))}

      <span className="pointer-events-none absolute bottom-2 right-2 rounded bg-zinc-900/75 px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-white">
        {pageNumber}
      </span>
    </div>
  );
};
