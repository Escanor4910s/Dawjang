// src/contexts/CourseViewerContext.tsx
// État global découplé du lecteur PDF fidèle : ouverture ciblée, suivi passif, cache métadonnées,
// annulation propre des courses réseau, timeout rapide `pending`, relance sécurisée et purge auth.

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ActiveCourseSource } from "@/components/viewer/CoursePdfSidebar";
import {
  MULTI_SLIDE_HIGHLIGHT_EVENT,
  type MultiSlideHighlightPayload,
} from "@/lib/courseSlideHighlighter";

export type ConversionStatus = "pending" | "processing" | "ready" | "failed";

export interface DocumentViewerMeta {
  id: string;
  title: string;
  hasOriginalFile: boolean;
  viewerPdfPath: string | null;
  conversionStatus: ConversionStatus;
  conversionError?: string | null;
  pageCount?: number | null;
}

export interface CourseViewerRef {
  documentId: string;
  page?: number;
  quote?: string;
  title?: string;
  viewerPdfPath?: string;
  multiSlideHighlight?: MultiSlideHighlightPayload | null;
}

export interface CourseViewerAdapter {
  resolveDocumentMeta: (documentId: string, titleHint?: string) => Promise<DocumentViewerMeta | null>;
  getSignedUrl: (viewerPdfPath: string) => Promise<string>;
  triggerConversion: (documentId: string) => Promise<void>;
  attachOriginalFile?: (
    documentId: string | null,
    title: string,
    file: File,
  ) => Promise<DocumentViewerMeta | null>;
}

interface CourseViewerContextValue {
  isOpen: boolean;
  followActiveItem: boolean;
  activeSource: ActiveCourseSource | null;
  activeMeta: DocumentViewerMeta | null;
  isResolving: boolean;
  isRetrying: boolean;
  isAttaching: boolean;
  canAttachOriginal: boolean;
  pollTimedOut: boolean;
  getSignedUrl: (viewerPdfPath: string) => Promise<string>;
  openCourseAt: (ref: CourseViewerRef) => Promise<void>;
  syncActiveItem: (ref: CourseViewerRef | null) => void;
  jumpToPage: (page: number) => void;
  clearMultiSlideHighlight: () => void;
  toggleViewer: () => void;
  closeViewer: () => void;
  resetViewer: () => void;
  toggleFollow: () => void;
  retryConversion: () => Promise<void>;
  attachOriginalFile: (file: File) => Promise<void>;
  invalidateDocumentMeta: (documentId: string) => void;
}

function getRefCacheKey(ref: Pick<CourseViewerRef, "documentId" | "title">): string {
  const id = ref.documentId?.trim() || "";
  if (id) return id;
  const title = ref.title?.trim().toLowerCase() || "";
  return title ? `title:${title}` : "";
}

const FOLLOW_STORAGE_KEY = "course_viewer_follow_v1";
const POLL_INTERVAL_MS = 2000;
const MAX_PENDING_POLL_ATTEMPTS = 2;
const MAX_POLL_ATTEMPTS = 25;

const CourseViewerContext = createContext<CourseViewerContextValue | null>(null);

interface CourseViewerProviderProps {
  adapter: CourseViewerAdapter;
  children: React.ReactNode;
}

export const CourseViewerProvider: React.FC<CourseViewerProviderProps> = ({
  adapter,
  children,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [followActiveItem, setFollowActiveItem] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(FOLLOW_STORAGE_KEY);
      return saved === null ? true : saved === "true";
    } catch {
      return true;
    }
  });

  const [activeSource, setActiveSource] = useState<ActiveCourseSource | null>(null);
  const [activeMeta, setActiveMeta] = useState<DocumentViewerMeta | null>(null);
  const [isResolving, setIsResolving] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);
  const [isAttaching, setIsAttaching] = useState(false);
  const [pollTimedOut, setPollTimedOut] = useState(false);

  const metaCacheRef = useRef<Map<string, DocumentViewerMeta>>(new Map());
  const lastKnownRef = useRef<CourseViewerRef | null>(null);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  const followActiveItemRef = useRef(followActiveItem);
  followActiveItemRef.current = followActiveItem;
  const requestIdRef = useRef(0);
  const pollTimerRef = useRef<number | null>(null);

  const clearPoll = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearPoll, [clearPoll]);

  const invalidateDocumentMeta = useCallback((documentId: string) => {
    metaCacheRef.current.delete(documentId);
  }, []);

  const loadAndApplyRef = useCallback(
    async (ref: CourseViewerRef, attempt = 0): Promise<void> => {
      clearPoll();
      const currentReqId = ++requestIdRef.current;
      const targetPage = Math.max(1, ref.page ?? 1);
      const cacheKey = getRefCacheKey(ref);
      if (attempt === 0) setPollTimedOut(false);

      if (ref.viewerPdfPath) {
        const readyMeta: DocumentViewerMeta = {
          id: ref.documentId || cacheKey,
          title: ref.title ?? "Support de cours",
          hasOriginalFile: true,
          viewerPdfPath: ref.viewerPdfPath,
          conversionStatus: "ready",
        };
        if (cacheKey) metaCacheRef.current.set(cacheKey, readyMeta);
        setActiveMeta(readyMeta);
        setActiveSource({
          documentId: readyMeta.id,
          viewerPdfPath: ref.viewerPdfPath,
          title: readyMeta.title,
          page: targetPage,
          quote: ref.quote,
          multiSlideHighlight: ref.multiSlideHighlight ?? null,
        });
        setIsResolving(false);
        return;
      }

      const cached = cacheKey ? metaCacheRef.current.get(cacheKey) : undefined;
      if (cached?.conversionStatus === "ready" && cached.viewerPdfPath) {
        setActiveMeta(cached);
        setActiveSource({
          documentId: cached.id,
          viewerPdfPath: cached.viewerPdfPath,
          title: ref.title ?? cached.title,
          page: targetPage,
          quote: ref.quote,
          multiSlideHighlight: ref.multiSlideHighlight ?? null,
        });
        setIsResolving(false);
        return;
      }

      setIsResolving(true);
      try {
        const meta = await adapter.resolveDocumentMeta(ref.documentId, ref.title);
        if (currentReqId !== requestIdRef.current || !isOpenRef.current) return;

        if (!meta) {
          setActiveMeta({
            id: ref.documentId,
            title: ref.title ?? "Document introuvable",
            hasOriginalFile: false,
            viewerPdfPath: null,
            conversionStatus: "failed",
            conversionError: "Le support original n'est pas encore archivé pour ce cours.",
          });
          setActiveSource(null);
          return;
        }

        if (cacheKey) metaCacheRef.current.set(cacheKey, meta);
        if (meta.id && meta.id !== cacheKey) {
          metaCacheRef.current.set(meta.id, meta);
        }
        setActiveMeta(meta);

        if (meta.conversionStatus === "ready" && meta.viewerPdfPath) {
          setActiveSource({
            documentId: meta.id,
            viewerPdfPath: meta.viewerPdfPath,
            title: ref.title ?? meta.title,
            page: targetPage,
            quote: ref.quote,
            multiSlideHighlight: ref.multiSlideHighlight ?? null,
          });
          return;
        }

        const maxAttemptsForStatus =
          meta.conversionStatus === "pending" ? MAX_PENDING_POLL_ATTEMPTS : MAX_POLL_ATTEMPTS;

        if (
          (meta.conversionStatus === "pending" || meta.conversionStatus === "processing") &&
          attempt < maxAttemptsForStatus
        ) {
          setActiveSource(null);
          pollTimerRef.current = window.setTimeout(() => {
            if (!isOpenRef.current || currentReqId !== requestIdRef.current) return;
            if (cacheKey) metaCacheRef.current.delete(cacheKey);
            if (meta.id) metaCacheRef.current.delete(meta.id);
            void loadAndApplyRef(ref, attempt + 1);
          }, POLL_INTERVAL_MS);
        } else {
          setActiveSource(null);
          if (meta.conversionStatus === "pending" || meta.conversionStatus === "processing") {
            setPollTimedOut(true);
          }
        }
      } catch (err) {
        if (currentReqId !== requestIdRef.current || !isOpenRef.current) return;
        setActiveMeta({
          id: ref.documentId,
          title: ref.title ?? "Erreur de chargement",
          hasOriginalFile: false,
          viewerPdfPath: null,
          conversionStatus: "failed",
          conversionError:
            err instanceof Error ? err.message : "Impossible de récupérer le support original.",
        });
        setActiveSource(null);
      } finally {
        if (currentReqId === requestIdRef.current) {
          setIsResolving(false);
        }
      }
    },
    [adapter, clearPoll],
  );

  const openCourseAt = useCallback(
    async (ref: CourseViewerRef) => {
      lastKnownRef.current = ref;
      isOpenRef.current = true;
      setIsOpen(true);
      await loadAndApplyRef(ref, 0);
    },
    [loadAndApplyRef],
  );

  const jumpToPage = useCallback((page: number) => {
    const safePage = Math.max(1, Math.trunc(page));
    setActiveSource((prev) => (prev ? { ...prev, page: safePage } : prev));
    if (lastKnownRef.current) {
      lastKnownRef.current = { ...lastKnownRef.current, page: safePage };
    }
  }, []);

  const clearMultiSlideHighlight = useCallback(() => {
    setActiveSource((prev) =>
      prev ? { ...prev, multiSlideHighlight: null, quote: undefined } : prev
    );
    if (lastKnownRef.current) {
      lastKnownRef.current = {
        ...lastKnownRef.current,
        multiSlideHighlight: null,
        quote: undefined,
      };
    }
  }, []);

  // Écoute globale des pins multi-diapositives (`dawjang:course-highlight-slides`)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onMultiSlidePin = (event: Event) => {
      const detail = (event as CustomEvent<MultiSlideHighlightPayload>).detail;
      if (!detail || !Array.isArray(detail.pages) || detail.pages.length === 0) {
        return;
      }
      const base = lastKnownRef.current;
      if (!base) return;
      const primaryAnchor = detail.anchors.find(
        (a) => a.page === detail.primaryPage
      );
      void openCourseAt({
        ...base,
        page: detail.primaryPage,
        quote: primaryAnchor?.quote ?? detail.fallbackKeywords[0],
        multiSlideHighlight: detail,
      });
    };
    window.addEventListener(MULTI_SLIDE_HIGHLIGHT_EVENT, onMultiSlidePin);
    return () =>
      window.removeEventListener(MULTI_SLIDE_HIGHLIGHT_EVENT, onMultiSlidePin);
  }, [openCourseAt]);

  const syncActiveItem = useCallback(
    (ref: CourseViewerRef | null) => {
      if (!ref) {
        if (!isOpenRef.current) {
          lastKnownRef.current = null;
        }
        return;
      }
      lastKnownRef.current = ref;
      if (!isOpenRef.current || !followActiveItemRef.current) return;
      void loadAndApplyRef(ref, 0);
    },
    [loadAndApplyRef],
  );

  const closeViewer = useCallback(() => {
    requestIdRef.current += 1;
    clearPoll();
    isOpenRef.current = false;
    setIsOpen(false);
    setIsResolving(false);
  }, [clearPoll]);

  const resetViewer = useCallback(() => {
    requestIdRef.current += 1;
    clearPoll();
    metaCacheRef.current.clear();
    lastKnownRef.current = null;
    isOpenRef.current = false;
    setIsOpen(false);
    setActiveSource(null);
    setActiveMeta(null);
    setIsResolving(false);
    setIsRetrying(false);
    setIsAttaching(false);
    setPollTimedOut(false);
  }, [clearPoll]);

  const toggleViewer = useCallback(() => {
    if (isOpenRef.current) {
      closeViewer();
      return;
    }
    const targetRef = lastKnownRef.current;
    if (!targetRef) return;
    isOpenRef.current = true;
    setIsOpen(true);
    void loadAndApplyRef(targetRef, 0);
  }, [closeViewer, loadAndApplyRef]);

  const toggleFollow = useCallback(() => {
    const next = !followActiveItemRef.current;
    followActiveItemRef.current = next;
    setFollowActiveItem(next);
    try {
      localStorage.setItem(FOLLOW_STORAGE_KEY, String(next));
    } catch {
      // Ignore les restrictions de stockage privé
    }
    if (next && isOpenRef.current && lastKnownRef.current) {
      void loadAndApplyRef(lastKnownRef.current, 0);
    }
  }, [loadAndApplyRef]);

  const retryConversion = useCallback(async () => {
    const docId = activeMeta?.id ?? lastKnownRef.current?.documentId;
    if (!docId || isRetrying) return;

    clearPoll();
    const retryReqId = ++requestIdRef.current;
    setIsRetrying(true);
    setPollTimedOut(false);
    metaCacheRef.current.delete(docId);

    setActiveMeta((prev) =>
      prev
        ? { ...prev, conversionStatus: "processing", conversionError: null }
        : {
            id: docId,
            title: lastKnownRef.current?.title ?? "Support de cours",
            hasOriginalFile: true,
            viewerPdfPath: null,
            conversionStatus: "processing",
          },
    );
    setActiveSource(null);

    try {
      await adapter.triggerConversion(docId);
      if (retryReqId !== requestIdRef.current || !isOpenRef.current) return;
      metaCacheRef.current.delete(docId);

      const prevCacheKey = lastKnownRef.current ? getRefCacheKey(lastKnownRef.current) : "";
      if (prevCacheKey) metaCacheRef.current.delete(prevCacheKey);

      const refToReload: CourseViewerRef = lastKnownRef.current
        ? {
            ...lastKnownRef.current,
            documentId: docId,
            title: lastKnownRef.current.title ?? activeMeta?.title,
            viewerPdfPath: undefined,
          }
        : { documentId: docId, title: activeMeta?.title };
      await loadAndApplyRef(refToReload, 0);
    } catch (err) {
      if (retryReqId !== requestIdRef.current || !isOpenRef.current) return;
      const message =
        err instanceof Error ? err.message : "Impossible de préparer ce document pour le moment.";
      setActiveMeta((prev) => ({
        id: docId,
        title: prev?.title ?? "Support de cours",
        hasOriginalFile: prev?.hasOriginalFile ?? true,
        viewerPdfPath: null,
        conversionStatus: "failed",
        conversionError: message,
      }));
    } finally {
      if (retryReqId === requestIdRef.current) {
        setIsRetrying(false);
      }
    }
  }, [activeMeta?.id, activeMeta?.title, adapter, clearPoll, isRetrying, loadAndApplyRef]);

  const attachOriginalFile = useCallback(
    async (file: File) => {
      if (!adapter.attachOriginalFile || isAttaching) return;

      const targetDocId = activeMeta?.id || lastKnownRef.current?.documentId || null;
      const targetTitle =
        activeMeta?.title ||
        lastKnownRef.current?.title ||
        file.name.replace(/\.[^.]+$/, "").trim() ||
        "Support de cours";

      clearPoll();
      const attachReqId = ++requestIdRef.current;
      setIsAttaching(true);
      setPollTimedOut(false);

      const prevCacheKey = lastKnownRef.current ? getRefCacheKey(lastKnownRef.current) : "";
      if (prevCacheKey) metaCacheRef.current.delete(prevCacheKey);
      if (targetDocId) metaCacheRef.current.delete(targetDocId);

      setActiveMeta({
        id: targetDocId ?? "",
        title: targetTitle,
        hasOriginalFile: true,
        viewerPdfPath: null,
        conversionStatus: "processing",
        conversionError: null,
      });
      setActiveSource(null);

      try {
        const meta = await adapter.attachOriginalFile(targetDocId, targetTitle, file);
        if (attachReqId !== requestIdRef.current || !isOpenRef.current) return;

        if (!meta) {
          setActiveMeta({
            id: targetDocId ?? "",
            title: targetTitle,
            hasOriginalFile: false,
            viewerPdfPath: null,
            conversionStatus: "failed",
            conversionError: "Impossible de préparer ce support pour le moment.",
          });
          return;
        }

        const nextRef: CourseViewerRef = {
          ...(lastKnownRef.current ?? { documentId: meta.id }),
          documentId: meta.id,
          title: lastKnownRef.current?.title ?? meta.title,
          viewerPdfPath: undefined,
        };
        lastKnownRef.current = nextRef;

        if (prevCacheKey) metaCacheRef.current.set(prevCacheKey, meta);
        metaCacheRef.current.set(meta.id, meta);
        setActiveMeta(meta);

        if (meta.conversionStatus === "ready" && meta.viewerPdfPath) {
          setActiveSource({
            documentId: meta.id,
            viewerPdfPath: meta.viewerPdfPath,
            title: nextRef.title ?? meta.title,
            page: Math.max(1, nextRef.page ?? 1),
            quote: nextRef.quote,
            multiSlideHighlight: nextRef.multiSlideHighlight ?? null,
          });
        } else if (meta.conversionStatus === "pending" || meta.conversionStatus === "processing") {
          await loadAndApplyRef(nextRef, 0);
        }
      } catch (err) {
        if (attachReqId !== requestIdRef.current || !isOpenRef.current) return;
        const message =
          err instanceof Error ? err.message : "Impossible d'importer ce fichier pour le moment.";
        setActiveMeta({
          id: targetDocId ?? "",
          title: targetTitle,
          hasOriginalFile: false,
          viewerPdfPath: null,
          conversionStatus: "failed",
          conversionError: message,
        });
      } finally {
        if (attachReqId === requestIdRef.current) {
          setIsAttaching(false);
        }
      }
    },
    [activeMeta?.id, activeMeta?.title, adapter, clearPoll, isAttaching, loadAndApplyRef],
  );

  const canAttachOriginal = Boolean(adapter.attachOriginalFile);

  const value = useMemo<CourseViewerContextValue>(
    () => ({
      isOpen,
      followActiveItem,
      activeSource,
      activeMeta,
      isResolving,
      isRetrying,
      isAttaching,
      canAttachOriginal,
      pollTimedOut,
      getSignedUrl: adapter.getSignedUrl,
      openCourseAt,
      syncActiveItem,
      jumpToPage,
      clearMultiSlideHighlight,
      toggleViewer,
      closeViewer,
      resetViewer,
      toggleFollow,
      retryConversion,
      attachOriginalFile,
      invalidateDocumentMeta,
    }),
    [
      isOpen,
      followActiveItem,
      activeSource,
      activeMeta,
      isResolving,
      isRetrying,
      isAttaching,
      canAttachOriginal,
      pollTimedOut,
      adapter.getSignedUrl,
      openCourseAt,
      syncActiveItem,
      jumpToPage,
      clearMultiSlideHighlight,
      toggleViewer,
      closeViewer,
      resetViewer,
      toggleFollow,
      retryConversion,
      attachOriginalFile,
      invalidateDocumentMeta,
    ],
  );

  return <CourseViewerContext.Provider value={value}>{children}</CourseViewerContext.Provider>;
};

export function useCourseViewer(): CourseViewerContextValue {
  const ctx = useContext(CourseViewerContext);
  if (!ctx) {
    throw new Error("useCourseViewer doit être utilisé à l'intérieur de CourseViewerProvider.");
  }
  return ctx;
}

export function useOptionalCourseViewer(): CourseViewerContextValue | null {
  return useContext(CourseViewerContext);
}

/**
 * Hook passif : déclare la source active de la question, carte ou section affichée à l'écran.
 */
export function useSyncCourseSource(ref: CourseViewerRef | null): void {
  const ctx = useContext(CourseViewerContext);
  const syncActiveItem = ctx?.syncActiveItem;
  const docId = ref?.documentId;
  const page = ref?.page;
  const quote = ref?.quote;
  const title = ref?.title;
  const viewerPdfPath = ref?.viewerPdfPath;
  const hadDocRef = useRef(false);

  useEffect(() => {
    if (!syncActiveItem) return;
    const hasSource = Boolean(docId?.trim() || title?.trim());
    if (!hasSource) {
      if (hadDocRef.current) {
        hadDocRef.current = false;
        syncActiveItem(null);
      }
      return;
    }
    hadDocRef.current = true;
    syncActiveItem({ documentId: docId?.trim() ?? "", page, quote, title, viewerPdfPath });
  }, [docId, page, quote, title, viewerPdfPath, syncActiveItem]);

  useEffect(() => {
    return () => {
      if (hadDocRef.current && syncActiveItem) {
        hadDocRef.current = false;
        syncActiveItem(null);
      }
    };
  }, [syncActiveItem]);
}
