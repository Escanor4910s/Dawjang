// src/components/synthesis/EditorView.tsx
import React, { useRef, useState, useEffect, useMemo, useCallback } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  Bold,
  BookOpen,
  Italic,
  Eraser,
  Check,
  Printer,
  Copy,
  Download,
  FileDown,
  ChevronLeft,
  SlidersHorizontal,
  ListTree,
  ZoomIn,
  ZoomOut,
  PenLine,
  AlertTriangle,
  CheckCircle2,
  MoreHorizontal,
  RefreshCw,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cleanAndStructureMarkdown } from "@/utils/formatters";
import { DOCTRINE_LABELS } from "@/config/doctrineConfig";
import { DoctrineRenderer } from "@/components/synthesis/DoctrineRenderer";
import { HarvardRenderer } from "@/components/synthesis/HarvardEditor";
import { ArvaRenderer } from "@/components/synthesis/ArvaRenderer";
import {
  ObjectivesRenderer,
  normalizeArgonAndObjectivesMarkdown,
  type HighlightSwatchColor,
} from "@/components/synthesis/ObjectivesRenderer";
import {
  RemDocumentRenderer,
  getRemDocumentHeadings,
  slugifyRemHeading,
  type Mode1DocUpdater,
} from "@/components/synthesis/RemDocumentRenderer";
import {
  compiledDocToMarkdown,
  isRemV2UniversalMarkdown,
  type CompiledSummaryDocument,
  type Mode1ObjectivesDocument,
} from "@/lib/summaryCompilerClient";
import { downloadRemEditorialPdf } from "@/utils/remEditorialPdfExport";
import { RemPdfOptionsModal } from "@/components/pdf/RemPdfOptionsModal";
import {
  useMobileFocusChrome,
  useMobileMorphDock,
} from "@/contexts/MobileChromeContext";
import { triggerHaptic } from "@/lib/mobileMotion";
import { MobileSummaryDrawer } from "@/components/synthesis/MobileSummaryDrawer";
import { updateRemDocumentField } from "@/lib/summaryRichText";
import { sanitizeAndFormatForDawJang } from "@/lib/coPilotSummaryEngine";
import { sanitizeSummaryMarkdown } from "@/lib/summaryScopeAndSanitizer";
import {
  applyHighlightToDomRange,
  insertClinicalCalloutAtSelection,
  serializeInlineElementToMarkdown,
  serializeSummaryDomToMarkdown,
  toggleInlineTagOnDomRange,
} from "@/lib/summaryDomSerializer";
import { useNavigate } from "react-router-dom";
import { ObjectiveExamSummaryView } from "@/components/MedicalSummaryCard";
import { tryParseObjectiveExamData } from "@/lib/objectiveExamEngine";
import { exportArgonSummaryToPDF } from "@/utils/argonPdfExport";
import { notify } from "@/lib/notificationHub";
import { estimateReadingMinutes } from "@/lib/studioLibraryHelpers";
import type { MultiSlideHighlightPayload } from "@/lib/courseSlideHighlighter";
import { cn } from "@/lib/utils";

export interface EditorSummaryItem {
  id: string;
  title: string;
  subject: string;
  updatedAt: string;
  wordCount: number;
  doctrineLabel: string;
  htmlContent: string;
  courseId?: string;
  remDocument?: CompiledSummaryDocument;
}

export interface EditorViewProps {
  summary: EditorSummaryItem;
  onBack: () => void;
  onSave: (
    updatedHtml: string,
    updatedTitle: string,
    options?: { silent?: boolean; remDocument?: CompiledSummaryDocument }
  ) => void;
  onExportPDF: () => void;
  onExportWord: () => void;
  onRecalibrate?: () => void;
  onOpenCourseSource?: (ref?: { page?: number; quote?: string }) => void;
  onOpenSourceAnchors?: (payload: MultiSlideHighlightPayload) => void;
  isCourseViewerOpen?: boolean;
  /** Décalage fluide à gauche quand le panneau cours latéral est ouvert à droite */
  dockedLeft?: boolean;
  isReviewedToday?: boolean;
  onMarkReviewed?: () => void;
}

interface FloatingSelectionToolbarState {
  visible: boolean;
  top: number;
  left: number;
  placement: "above" | "below";
}

const HIGHLIGHT_SWATCHES: Array<{
  color: HighlightSwatchColor;
  label: string;
  dotClass: string;
}> = [
  {
    color: "amber",
    label: "Surligner en ambre",
    dotClass: "bg-amber-300 border-amber-500/60",
  },
  {
    color: "emerald",
    label: "Surligner en émeraude",
    dotClass: "bg-emerald-300 border-emerald-500/60",
  },
  {
    color: "rose",
    label: "Surligner en rose clinique",
    dotClass: "bg-rose-300 border-rose-500/60",
  },
  {
    color: "sky",
    label: "Surligner en bleu ciel",
    dotClass: "bg-sky-300 border-sky-500/60",
  },
];

function purifySummaryMarkdownWithMeta(raw: string): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  // Bypass intégral des anciens sanitizers pour les synthèses compilées en rem-v2-universal
  if (isRemV2UniversalMarkdown(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    const asStructured = cleanAndStructureMarkdown(trimmed);
    if (asStructured !== trimmed) {
      return normalizeArgonAndObjectivesMarkdown(
        sanitizeSummaryMarkdown(sanitizeAndFormatForDawJang(asStructured))
      );
    }
    return trimmed;
  }

  const metaLines = trimmed
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.startsWith("@SYNTHESE_META_"));

  const bodyCleaned = normalizeArgonAndObjectivesMarkdown(
    sanitizeSummaryMarkdown(
      sanitizeAndFormatForDawJang(cleanAndStructureMarkdown(trimmed))
    )
  );

  if (metaLines.length > 0 && !bodyCleaned.includes("@SYNTHESE_META_")) {
    return `${metaLines.join("\n")}\n\n${bodyCleaned}`.trim();
  }
  return bodyCleaned;
}

/** Collecte tous les ancêtres potentiellement scrollables (ex. `[data-study-scroll-pane]` et `<main>`). */
function getScrollableAncestors(startEl: HTMLElement | null): HTMLElement[] {
  const hosts: HTMLElement[] = [];
  let curr: HTMLElement | null = startEl;
  while (curr && curr !== document.body && curr !== document.documentElement) {
    const isMarked =
      curr.matches('[data-study-scroll-pane="true"], main, [data-scroll-container]');
    let hasOverflowScroll = false;
    if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
      const oy = window.getComputedStyle(curr).overflowY;
      hasOverflowScroll = oy === "auto" || oy === "scroll";
    }
    if (isMarked || hasOverflowScroll) {
      hosts.push(curr);
    }
    curr = curr.parentElement;
  }
  return hosts;
}

export const EditorView: React.FC<EditorViewProps> = ({
  summary,
  onBack,
  onSave,
  onExportPDF,
  onExportWord,
  onRecalibrate,
  onOpenCourseSource,
  onOpenSourceAnchors,
  isCourseViewerOpen = false,
  dockedLeft,
  isReviewedToday = false,
  onMarkReviewed,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const navigate = useNavigate();

  const sheetBodyRef = useRef<HTMLDivElement>(null);
  const activeRangeRef = useRef<Range | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSaveRef = useRef<{
    content: string;
    title: string;
    remDocument?: CompiledSummaryDocument;
  } | null>(null);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;

  const normalizedInitialMarkdown = useMemo(
    () => purifySummaryMarkdownWithMeta(summary?.htmlContent || ""),
    [summary?.htmlContent]
  );

  const [title, setTitle] = useState(summary.title);
  const titleRef = useRef(summary.title);
  titleRef.current = title;
  const [markdownSource, setMarkdownSource] = useState(normalizedInitialMarkdown);
  const latestMarkdownRef = useRef(normalizedInitialMarkdown);

  // Source de vérité structurée pour les synthèses rem-v3-dual (préservée même après édition/surlignage !)
  const [localRemDoc, setLocalRemDoc] = useState<CompiledSummaryDocument | undefined>(
    summary.remDocument
  );
  const localRemDocRef = useRef<CompiledSummaryDocument | undefined>(summary.remDocument);
  localRemDocRef.current = localRemDoc;
  const [remRenderKey, setRemRenderKey] = useState(0);

  // Instantané gelé pour les anciennes synthèses Markdown durant l'édition contentEditable
  const [legacyEditSnapshot, setLegacyEditSnapshot] = useState<string | null>(null);

  const [saveState, setSaveState] = useState<"saved" | "saving">("saved");
  const [copied, setCopied] = useState(false);
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const [sheetWidth, setSheetWidth] = useState<"compact" | "standard" | "wide">("standard");
  const [isExportingEditorialPdf, setIsExportingEditorialPdf] = useState(false);
  const [isRemPdfModalOpen, setIsRemPdfModalOpen] = useState(false);
  const effectiveDockedLeft = Boolean(dockedLeft ?? isCourseViewerOpen);

  // Widget flottant à déroulement tapis (fermé par défaut pour libérer 100 % de la lecture)
  const [carpetOpen, setCarpetOpen] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [scrollProgressPct, setScrollProgressPct] = useState(0);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [mobileDrawerTab, setMobileDrawerTab] = useState<"outline" | "options">("outline");
  // Mode Focus mobile : démonte le header global (+50px) et bascule la capsule flottante
  useMobileFocusChrome(true, { hideHeader: true, hideNav: true });

  // Édition directe sur place unifiée (lecture + surlignage + édition WYSIWYG sur la même feuille)
  const [isInlineEditing, setIsInlineEditing] = useState(false);
  const useNativeRemRenderer = Boolean(localRemDoc);

  // Barre flottante contextuelle à la sélection de texte
  const [selectionBar, setSelectionBar] = useState<FloatingSelectionToolbarState>({
    visible: false,
    top: 0,
    left: 0,
    placement: "above",
  });

  const parsedDriveData = useMemo(() => {
    return (
      tryParseObjectiveExamData(summary?.htmlContent || "") ||
      tryParseObjectiveExamData(markdownSource)
    );
  }, [summary?.htmlContent, markdownSource]);

  const activeDoctrineKey = useMemo(() => {
    const label = String(summary?.doctrineLabel || "").toLowerCase();
    if (
      label.includes("drive") ||
      label.includes("stratégie") ||
      label.includes("strategie") ||
      label.includes("pièges") ||
      label.includes("argon") ||
      label.includes("audit") ||
      parsedDriveData !== null
    ) {
      return "drive_objective_strategy";
    }
    if (label.includes("harvard")) return "harvard_method";
    if (label.includes("arva")) return "arva";
    if (
      label.includes("amboss") ||
      label.includes("mondial") ||
      label.includes("first aid")
    ) {
      return "world_number_one";
    }
    return "objectives_verbatim";
  }, [summary.doctrineLabel, parsedDriveData]);

  const [wordCount, setWordCount] = useState(() => {
    const plain = normalizedInitialMarkdown
      .replace(/^@SYNTHESE_META_.*$/gm, " ")
      .replace(/[#*`=[\]>|]/g, " ");
    return Math.max(1, plain.trim().split(/\s+/).filter(Boolean).length);
  });

  // Extraction automatique du plan (natif Rem JSON v3 ou sections ##)
  const sectionHeadings = useMemo(() => {
    if (useNativeRemRenderer && localRemDoc) {
      return getRemDocumentHeadings(localRemDoc);
    }

    const sourceForHeadings = isRemV2UniversalMarkdown(markdownSource)
      ? markdownSource
      : normalizeArgonAndObjectivesMarkdown(markdownSource);
    const matches = Array.from(sourceForHeadings.matchAll(/^##\s+(.+)$/gm));
    const seen = new Set<string>();
    const headings: Array<{ index: number; title: string; anchorId: string }> = [];

    matches.forEach((m) => {
      const rawTitle = String(m?.[1] || "")
        .replace(/==(?:\[(?:amber|emerald|rose|sky)\])?/gi, "")
        .replace(/\*\*/g, "")
        .trim();
      const lower = rawTitle.toLowerCase();
      if (
        lower.includes("synthèse fidèle") ||
        lower.includes("synthèse médicale condensée")
      ) {
        return;
      }

      const cleanTitle = rawTitle.replace(/^\d+\.\s*/, "").trim();
      const dedupKey = cleanTitle
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]/g, "")
        .slice(0, 32);

      if (seen.has(dedupKey) || cleanTitle.length < 3) return;
      seen.add(dedupKey);

      const slug = slugifyRemHeading(rawTitle);

      headings.push({
        index: headings.length + 1,
        title: cleanTitle,
        anchorId: `sec-${slug}`,
      });
    });

    return headings;
  }, [markdownSource, localRemDoc, useNativeRemRenderer]);

  const scrollToSection = (anchorId: string) => {
    const el = document.getElementById(anchorId);
    if (el) {
      el.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "start" });
      setOutlineOpen(false);
    }
  };

  // Progression de lecture au défilement : parcourt tous les ancêtres scrollables (`[data-study-scroll-pane]`, `<main>`) + `window`
  useEffect(() => {
    const hosts = getScrollableAncestors(sheetBodyRef.current);

    const updateScrollProgress = () => {
      const activeHost =
        hosts.find((el) => el.scrollHeight > el.clientHeight + 20) ||
        document.documentElement;
      const scrollTop =
        activeHost === document.documentElement
          ? window.scrollY
          : activeHost.scrollTop;
      const maxScroll = Math.max(
        1,
        activeHost.scrollHeight - activeHost.clientHeight
      );
      const pct = Math.min(
        100,
        Math.max(0, Math.round((scrollTop / maxScroll) * 100))
      );
      setScrollProgressPct(pct);
    };

    updateScrollProgress();
    window.addEventListener("scroll", updateScrollProgress, { passive: true });
    hosts.forEach((h) =>
      h.addEventListener("scroll", updateScrollProgress, { passive: true })
    );
    return () => {
      window.removeEventListener("scroll", updateScrollProgress);
      hosts.forEach((h) => h.removeEventListener("scroll", updateScrollProgress));
    };
  }, [isCourseViewerOpen]);

  // Rechargement uniquement lors du changement d'identifiant de synthèse
  const loadedSummaryIdRef = useRef<string>(summary.id);
  useEffect(() => {
    if (loadedSummaryIdRef.current !== summary.id) {
      loadedSummaryIdRef.current = summary.id;
      const cleaned = purifySummaryMarkdownWithMeta(summary.htmlContent);
      latestMarkdownRef.current = cleaned;
      setMarkdownSource(cleaned);
      setLocalRemDoc(summary.remDocument);
      localRemDocRef.current = summary.remDocument;
      setRemRenderKey((k) => k + 1);
      setLegacyEditSnapshot(null);
      setTitle(summary.title);
      setIsInlineEditing(false);
      const plain = cleaned
        .replace(/^@SYNTHESE_META_.*$/gm, " ")
        .replace(/[#*`=[\]>|]/g, " ");
      setWordCount(Math.max(1, plain.trim().split(/\s+/).filter(Boolean).length));
    }
  }, [summary.id, summary.htmlContent, summary.remDocument, summary.title]);

  const flushPendingSave = useCallback((silent = true) => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingSaveRef.current;
    if (pending) {
      pendingSaveRef.current = null;
      onSaveRef.current(pending.content, pending.title, {
        silent,
        remDocument: pending.remDocument,
      });
      setSaveState("saved");
    }
  }, []);

  useEffect(() => {
    return () => {
      flushPendingSave(true);
    };
  }, [flushPendingSave]);

  const scheduleAutoSave = useCallback(
    (newContent: string, newTitle: string, nextRemDoc?: CompiledSummaryDocument) => {
      setSaveState("saving");
      latestMarkdownRef.current = newContent;
      const plain = newContent
        .replace(/<[^>]*>/g, " ")
        .replace(/^@SYNTHESE_META_.*$/gm, " ")
        .replace(/[#*`=[\]>|]/g, " ");
      setWordCount(Math.max(1, plain.trim().split(/\s+/).filter(Boolean).length));

      pendingSaveRef.current = {
        content: newContent,
        title: newTitle,
        remDocument: nextRemDoc ?? localRemDocRef.current,
      };
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = setTimeout(() => {
        saveTimerRef.current = null;
        const pending = pendingSaveRef.current;
        if (!pending) return;
        pendingSaveRef.current = null;
        onSaveRef.current(
          pending.content,
          pending.title,
          pending.remDocument
            ? { silent: true, remDocument: pending.remDocument }
            : { silent: true }
        );
        setSaveState("saved");
      }, 650);
    },
    []
  );

  const handleTitleChange = (nextTitle: string) => {
    setTitle(nextTitle);
    scheduleAutoSave(latestMarkdownRef.current, nextTitle, localRemDocRef.current);
  };

  // Met à jour un champ précis dans remDocument + projette Markdown + persiste sans jamais dégrader le rendu
  const commitRemFieldUpdate = useCallback(
    (fieldPath: string, nextValue: string) => {
      const currentDoc = localRemDocRef.current;
      if (!currentDoc) return;
      const updatedDoc = updateRemDocumentField(currentDoc, fieldPath, nextValue);
      if (updatedDoc === currentDoc) return;
      localRemDocRef.current = updatedDoc;
      setLocalRemDoc(updatedDoc);
      const projectedMd = compiledDocToMarkdown(updatedDoc);
      latestMarkdownRef.current = projectedMd;
      setMarkdownSource(projectedMd);
      scheduleAutoSave(projectedMd, title, updatedDoc);
    },
    [scheduleAutoSave, title]
  );

  /** Point unique de mise à jour structurelle Mode 1 (updater fonctionnel + annulation ciblée sans perte d'éditions) */
  const handleMode1DocChange = useCallback(
    (
      nextDocOrUpdater: Mode1DocUpdater,
      deletionNotice?: string,
      undoRestore?: (currentDoc: Mode1ObjectivesDocument) => Mode1ObjectivesDocument
    ) => {
      // S'assurer que tout champ [data-rem-field] focalisé committe avant la mutation structurelle
      const activeEl =
        typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;
      if (activeEl && activeEl.hasAttribute("data-rem-field")) {
        activeEl.blur();
      }

      const prevDoc = localRemDocRef.current;
      const nextDoc =
        typeof nextDocOrUpdater === "function"
          ? prevDoc && prevDoc.mode === "objectives_verbatim"
            ? nextDocOrUpdater(prevDoc)
            : null
          : nextDocOrUpdater;
      if (!nextDoc) return;

      const snapshotBefore =
        prevDoc && prevDoc.mode === "objectives_verbatim" ? prevDoc : null;

      localRemDocRef.current = nextDoc;
      setLocalRemDoc(nextDoc);
      const projectedMd = compiledDocToMarkdown(nextDoc);
      latestMarkdownRef.current = projectedMd;
      setMarkdownSource(projectedMd);
      scheduleAutoSave(projectedMd, titleRef.current, nextDoc);

      if (deletionNotice) {
        notify.info(deletionNotice, "Vous pouvez restaurer cet élément immédiatement.", {
          category: "study",
          action: {
            label: "Annuler",
            onClick: () => {
              const latest = localRemDocRef.current;
              if (undoRestore && latest && latest.mode === "objectives_verbatim") {
                handleMode1DocChange(undoRestore(latest));
              } else if (snapshotBefore) {
                handleMode1DocChange(snapshotBefore);
              }
            },
          },
        });
      }
    },
    [scheduleAutoSave]
  );

  // Sérialise proprement un élément `[data-rem-field]` après mutation DOM directe (gras, italique, surlignage)
  const serializeRemFieldElement = (fieldEl: HTMLElement): string => {
    if (fieldEl.getAttribute("data-rem-recall-split") === "true") {
      const qEl = fieldEl.querySelector('[data-rem-recall-part="question"]');
      const aEl = fieldEl.querySelector('[data-rem-recall-part="answer"]');
      const qMd = qEl ? serializeInlineElementToMarkdown(qEl) : "";
      const aMd = aEl ? serializeInlineElementToMarkdown(aEl) : "";
      if (qMd && aMd) return `${qMd} → ${aMd}`;
      return qMd || aMd;
    }
    if (fieldEl.getAttribute("data-rem-split-paragraphs") === "true") {
      const pEls = Array.from(fieldEl.querySelectorAll("p"));
      if (pEls.length > 0) {
        return pEls
          .map((p) => serializeInlineElementToMarkdown(p))
          .filter(Boolean)
          .join(" ");
      }
    }
    return serializeInlineElementToMarkdown(fieldEl);
  };

  // Synchronise le DOM rendu vers Markdown propre (uniquement pour les anciennes fiches non-remDocument)
  const commitLegacyDomMutation = useCallback(
    (reRenderReactTree: boolean) => {
      if (localRemDocRef.current) return;
      const container = sheetBodyRef.current;
      if (!container) return;
      const serialized = serializeSummaryDomToMarkdown(
        container,
        latestMarkdownRef.current
      );
      if (!serialized) return;
      latestMarkdownRef.current = serialized;
      if (reRenderReactTree) {
        setMarkdownSource(serialized);
      }
      scheduleAutoSave(serialized, title, undefined);
    },
    [scheduleAutoSave, title]
  );

  const toggleInlineEditMode = useCallback(() => {
    if (isInlineEditing) {
      if (localRemDocRef.current) {
        // S'assurer que le champ actuellement focalisé committe avant de fermer l'édition
        const activeEl = document.activeElement as HTMLElement | null;
        if (activeEl && activeEl.hasAttribute("data-rem-field")) {
          activeEl.blur();
        }
      } else {
        commitLegacyDomMutation(true);
        setLegacyEditSnapshot(null);
      }
      flushPendingSave(false);
      setIsInlineEditing(false);
    } else {
      if (!localRemDocRef.current) {
        setLegacyEditSnapshot(latestMarkdownRef.current);
      }
      setIsInlineEditing(true);
      requestAnimationFrame(() => {
        const targetEl = (
          localRemDocRef.current
            ? sheetBodyRef.current?.querySelector('[data-rem-editable="true"]')
            : sheetBodyRef.current?.querySelector(".objectives-verbatim-prose")
        ) as HTMLElement | null;
        targetEl?.focus();
      });
    }
  }, [commitLegacyDomMutation, flushPendingSave, isInlineEditing]);

  // Détection de la sélection de texte sur la feuille de lecture unique
  const evaluateTextSelection = useCallback(() => {
    const container = sheetBodyRef.current;
    const sel = window.getSelection();
    if (!container || !sel || sel.isCollapsed || sel.rangeCount === 0) {
      setSelectionBar((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }

    const selectedText = sel.toString().trim();
    if (selectedText.length < 2) {
      setSelectionBar((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }

    const range = sel.getRangeAt(0);
    if (!container.contains(range.commonAncestorContainer)) {
      setSelectionBar((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }

    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;

    activeRangeRef.current = range.cloneRange();
    const toolbarHalfWidth = 175;
    const clampedLeft = Math.min(
      window.innerWidth - toolbarHalfWidth - 12,
      Math.max(toolbarHalfWidth + 12, rect.left + rect.width / 2)
    );
    const placeBelow = rect.top < 76;
    const targetTop = placeBelow ? rect.bottom + 10 : rect.top - 10;

    setSelectionBar({
      visible: true,
      top: targetTop,
      left: clampedLeft,
      placement: placeBelow ? "below" : "above",
    });
  }, []);

  useEffect(() => {
    const onMouseUp = () => {
      window.setTimeout(evaluateTextSelection, 20);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectionBar((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        if (outlineOpen) {
          setOutlineOpen(false);
          return;
        }
        if (carpetOpen) {
          setCarpetOpen(false);
          return;
        }
      }
      if (e.shiftKey || e.key.startsWith("Arrow")) {
        evaluateTextSelection();
      }
    };
    const onScrollDismiss = () => {
      setSelectionBar((prev) => (prev.visible ? { ...prev, visible: false } : prev));
    };

    const hosts = getScrollableAncestors(sheetBodyRef.current);
    document.addEventListener("mouseup", onMouseUp);
    document.addEventListener("keyup", onKeyUp);
    window.addEventListener("scroll", onScrollDismiss, { passive: true });
    hosts.forEach((h) =>
      h.addEventListener("scroll", onScrollDismiss, { passive: true })
    );
    return () => {
      document.removeEventListener("mouseup", onMouseUp);
      document.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("scroll", onScrollDismiss);
      hosts.forEach((h) => h.removeEventListener("scroll", onScrollDismiss));
    };
  }, [carpetOpen, evaluateTextSelection, isCourseViewerOpen, outlineOpen]);

  /**
   * Collecte tous les éléments `[data-rem-field]` touchés par la sélection courante
   * afin d'appliquer et persister gras / italique / surlignage sur 1 ou plusieurs blocs
   * sans jamais perdre `remDocument` ni provoquer d'erreur de réconciliation React.
   */
  const applyFormattingOnSelection = (
    mutateDom: (range: Range, container: HTMLElement) => boolean
  ) => {
    const container = sheetBodyRef.current;
    const range = activeRangeRef.current;
    if (!container || !range) return;

    const currentDoc = localRemDocRef.current;
    if (currentDoc) {
      const allFieldEls = Array.from(
        container.querySelectorAll<HTMLElement>("[data-rem-field]")
      );
      const touchedFields = allFieldEls.filter((el) => {
        try {
          return range.intersectsNode(el);
        } catch {
          return false;
        }
      });

      if (touchedFields.length === 0) {
        const ancestorEl =
          range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
            ? (range.commonAncestorContainer as Element)
            : range.commonAncestorContainer.parentElement;
        const closestField = ancestorEl?.closest<HTMLElement>("[data-rem-field]");
        if (closestField && container.contains(closestField)) {
          touchedFields.push(closestField);
        }
      }

      if (touchedFields.length === 0) {
        window.getSelection()?.removeAllRanges();
        activeRangeRef.current = null;
        setSelectionBar((prev) => ({ ...prev, visible: false }));
        return;
      }

      const applied = mutateDom(range, container);
      if (applied) {
        let nextDoc: CompiledSummaryDocument = currentDoc;
        for (const fieldEl of touchedFields) {
          const path = fieldEl.getAttribute("data-rem-field");
          if (!path) continue;
          const nextFieldMd = serializeRemFieldElement(fieldEl);
          if (nextFieldMd) {
            nextDoc = updateRemDocumentField(nextDoc, path, nextFieldMd);
          }
        }
        localRemDocRef.current = nextDoc;
        setLocalRemDoc(nextDoc);
        const projectedMd = compiledDocToMarkdown(nextDoc);
        latestMarkdownRef.current = projectedMd;
        setMarkdownSource(projectedMd);
        scheduleAutoSave(projectedMd, titleRef.current, nextDoc);
      }
    } else {
      const applied = mutateDom(range, container);
      if (applied) {
        commitLegacyDomMutation(!isInlineEditing);
      }
    }

    window.getSelection()?.removeAllRanges();
    activeRangeRef.current = null;
    setSelectionBar((prev) => ({ ...prev, visible: false }));
  };

  const handleDirectHighlight = (color: HighlightSwatchColor | "clear") => {
    applyFormattingOnSelection((range, container) =>
      applyHighlightToDomRange(range, container, color)
    );
  };

  const handleDirectInlineTag = (tagName: "strong" | "em") => {
    applyFormattingOnSelection((range, container) =>
      toggleInlineTagOnDomRange(range, container, tagName)
    );
  };

  const handleDirectCallout = (kind: "rappel" | "piege" | "regle") => {
    const container = sheetBodyRef.current;
    if (!container) return;

    // Pour les synthèses rem-v3-dual, l'action de surlignage/gras/italique reste prioritaire
    if (localRemDocRef.current) {
      applyFormattingOnSelection((range, host) =>
        applyHighlightToDomRange(
          range,
          host,
          kind === "piege" ? "rose" : kind === "regle" ? "emerald" : "amber"
        )
      );
      return;
    }

    const applied = insertClinicalCalloutAtSelection(
      activeRangeRef.current,
      container,
      kind
    );
    if (applied) {
      commitLegacyDomMutation(!isInlineEditing);
    }
    window.getSelection()?.removeAllRanges();
    activeRangeRef.current = null;
    setSelectionBar((prev) => ({ ...prev, visible: false }));
  };

  const handleCopyPlain = async () => {
    try {
      const cleanCopy = latestMarkdownRef.current
        .replace(/^@SYNTHESE_META_.*$/gm, "")
        .replace(/==(?:\[(?:amber|emerald|rose|sky)\])?([^=]+)==/g, "$1")
        .trim();
      await navigator.clipboard.writeText(cleanCopy);
      setCopied(true);
      notify.success("Copié", "Le texte propre de la synthèse a été copié.", {
        category: "study",
      });
      setTimeout(() => setCopied(false), 1800);
    } catch {
      notify.error("Copie impossible", "Accès au presse-papiers refusé.");
    }
  };

  const flushEditorState = () => {
    if (isInlineEditing) {
      if (localRemDocRef.current) {
        const activeEl = document.activeElement as HTMLElement | null;
        if (activeEl && activeEl.hasAttribute("data-rem-field")) {
          activeEl.blur();
        }
      } else {
        commitLegacyDomMutation(true);
      }
    }
    flushPendingSave(true);
  };

  const handleOpenRemPdfModal = () => {
    flushEditorState();
    setIsRemPdfModalOpen(true);
  };

  const handleExportWord = () => {
    flushEditorState();
    onExportWord();
  };

  const handlePrimaryPdfExport = async (exportOptions?: {
    includePart2?: boolean;
  }) => {
    flushEditorState();

    const activeDoc = localRemDocRef.current;

    // Mode 1 (rem-v3-dual) -> Téléchargement direct PDF vectoriel (@react-pdf/renderer, zéro fenêtre d'impression)
    if (activeDoc && activeDoc.mode === "objectives_verbatim") {
      if (isExportingEditorialPdf) return;
      setIsExportingEditorialPdf(true);
      try {
        const res = await downloadRemEditorialPdf(activeDoc, {
          overrideTitle: title || summary.title,
          ...(typeof exportOptions?.includePart2 === "boolean"
            ? { includePart2: exportOptions.includePart2 }
            : {}),
        });
        notify.success(
          "PDF téléchargé",
          `« ${res.fileName} » a été enregistré.`,
          { category: "study" }
        );
      } catch (err) {
        notify.error(
          "Export PDF impossible",
          err instanceof Error ? err.message : "Réessayez dans un instant."
        );
      } finally {
        setIsExportingEditorialPdf(false);
      }
      return;
    }

    // Chemin Mode 2 & anciennes synthèses : strictement inchangé
    const currentMd = latestMarkdownRef.current;
    const isArgonOrObjectives =
      Boolean(activeDoc) ||
      activeDoctrineKey === "drive_objective_strategy" ||
      activeDoctrineKey === "objectives_verbatim" ||
      currentMd.includes("VOLET 1") ||
      currentMd.includes("VOLET 2") ||
      /Objectif\s*1/i.test(currentMd);

    if (isArgonOrObjectives && !parsedDriveData) {
      exportArgonSummaryToPDF({
        title: title || summary.title,
        content: currentMd,
        remDocument: activeDoc,
        subject: summary.subject,
        summaryType:
          activeDoc?.mode === "drive_objective_strategy" ||
          activeDoctrineKey === "drive_objective_strategy"
            ? "objectives_audit"
            : "objectives_only",
      });
      notify.success("PDF téléchargé", `« ${title || summary.title} » exporté.`, {
        category: "study",
      });
    } else {
      onExportPDF();
    }
  };

  const readingTimeMin = estimateReadingMinutes(wordCount);
  const supportsDirectSheetFormatting = !parsedDriveData;

  const renderDocumentBody = () => {
    if (useNativeRemRenderer && localRemDoc) {
      return (
        <RemDocumentRenderer
          key={remRenderKey}
          document={localRemDoc}
          isInlineEditing={isInlineEditing}
          onFieldCommit={commitRemFieldUpdate}
          onChangeDocument={handleMode1DocChange}
          onOpenSourceRef={onOpenCourseSource ? (ref) => onOpenCourseSource(ref) : undefined}
          onOpenSourceAnchors={onOpenSourceAnchors}
        />
      );
    }
    const mdForRender =
      isInlineEditing && legacyEditSnapshot !== null
        ? legacyEditSnapshot
        : markdownSource;
    if (activeDoctrineKey === "drive_objective_strategy" && parsedDriveData) {
      return (
        <ObjectiveExamSummaryView
          data={parsedDriveData}
          onExportPDF={() => void handlePrimaryPdfExport()}
          onLaunchQCM={(qcmList) => {
            navigate("/qcm", {
              state: { targetedQcm: qcmList, subject: summary.subject },
            });
          }}
        />
      );
    }
    if (
      activeDoctrineKey === "objectives_verbatim" ||
      activeDoctrineKey === "drive_objective_strategy"
    ) {
      return <ObjectivesRenderer markdown={mdForRender} />;
    }
    if (activeDoctrineKey === "harvard_method") {
      return <HarvardRenderer markdown={mdForRender} />;
    }
    if (activeDoctrineKey === "arva") {
      return <ArvaRenderer markdown={mdForRender} />;
    }
    return <DoctrineRenderer markdown={mdForRender} doctrine={activeDoctrineKey} />;
  };

  const handleBackActionRef = useRef(() => {});
  handleBackActionRef.current = () => {
    if (isInlineEditing && !localRemDocRef.current) {
      commitLegacyDomMutation(true);
    }
    flushPendingSave(true);
    onBack();
  };
  const handlePrimaryPdfExportRef = useRef(handlePrimaryPdfExport);
  handlePrimaryPdfExportRef.current = handlePrimaryPdfExport;
  const onOpenCourseSourceRef = useRef(onOpenCourseSource);
  onOpenCourseSourceRef.current = onOpenCourseSource;
  const toggleInlineEditModeRef = useRef(toggleInlineEditMode);
  toggleInlineEditModeRef.current = toggleInlineEditMode;

  const editorMorphDockNode = useMemo(
    () => (
      <>
        <button
          type="button"
          onClick={() => {
            triggerHaptic("light");
            handleBackActionRef.current();
          }}
          aria-label="Retour aux résumés"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[15px] border border-border/80 bg-background text-foreground active:scale-90 transition-transform"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </button>

        {sectionHeadings.length > 1 && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              setMobileDrawerTab("outline");
              setMobileDrawerOpen(true);
            }}
            className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[15px] border border-border/80 bg-background px-3 text-xs font-medium text-foreground active:scale-95 transition-transform"
          >
            <ListTree className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden="true" />
            <span>Plan ({sectionHeadings.length})</span>
          </button>
        )}

        {onOpenCourseSource && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              onOpenCourseSourceRef.current?.();
            }}
            aria-pressed={isCourseViewerOpen}
            aria-label="Voir le cours"
            className={cn(
              "inline-flex h-10 items-center gap-1.5 rounded-[15px] border px-3 text-xs font-semibold active:scale-95 transition-transform",
              isCourseViewerOpen
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border/80 bg-background text-foreground"
            )}
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Cours</span>
          </button>
        )}

        {isInlineEditing ? (
          <button
            type="button"
            onClick={() => {
              triggerHaptic("medium");
              toggleInlineEditModeRef.current();
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-[15px] bg-primary px-3.5 text-xs font-semibold text-primary-foreground active:scale-95 transition-transform"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Terminer</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={isExportingEditorialPdf}
            onClick={() => {
              triggerHaptic("light");
              void handlePrimaryPdfExportRef.current();
            }}
            className="inline-flex h-10 items-center gap-1.5 rounded-[15px] bg-foreground px-3.5 text-xs font-semibold text-background active:scale-95 transition-transform disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>PDF</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            triggerHaptic("light");
            setMobileDrawerTab("options");
            setMobileDrawerOpen(true);
          }}
          aria-label="Outils et options du résumé"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[15px] border border-border/80 bg-background text-foreground active:scale-90 transition-transform"
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>
      </>
    ),
    [
      sectionHeadings.length,
      onOpenCourseSource,
      isCourseViewerOpen,
      isInlineEditing,
      isExportingEditorialPdf,
    ]
  );

  useMobileMorphDock(editorMorphDockNode, scrollProgressPct, true);

  return (
    <div className="relative">
      {/* =====================================================================
          1. WIDGET FLOTTANT À DÉROULEMENT TAPIS (SUIT LE SCROLL SUR 100 % DE LA PAGE)
          Position fixe viewport quand fermé (immunisé contre overflow:hidden de PanelGroup),
          ancré sticky dans la colonne scrollable gauche quand la visionneuse PDF est ouverte.
         ===================================================================== */}
      <div
        className={cn(
          "hidden md:block pointer-events-none z-40 print:hidden",
          isCourseViewerOpen
            ? "fixed top-[74px] right-4 sm:right-6 md:sticky md:top-3 md:right-auto md:h-0 md:max-w-full md:overflow-visible"
            : "fixed top-[74px] md:top-5 right-4 sm:right-6 lg:right-8 max-w-[calc(100vw-2rem)]"
        )}
      >
        <div className="pointer-events-none flex w-full items-start justify-end gap-2">
          <AnimatePresence initial={false}>
            {carpetOpen && (
              <motion.div
                id="summary-floating-carpet"
                data-summary-carpet-panel="true"
                role="region"
                aria-label="Outils et navigation de la synthèse"
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : {
                        opacity: 0,
                        clipPath: "inset(0% 0% 0% 100% round 14px)",
                        x: 16,
                      }
                }
                animate={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : {
                        opacity: 1,
                        clipPath: "inset(0% 0% 0% 0% round 14px)",
                        x: 0,
                      }
                }
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : {
                        opacity: 0,
                        clipPath: "inset(0% 0% 0% 100% round 14px)",
                        x: 12,
                      }
                }
                transition={{
                  duration: prefersReducedMotion ? 0.01 : 0.26,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="pointer-events-auto relative min-w-0 max-w-[860px] rounded-2xl border border-border bg-card/95 px-3.5 py-2.5 shadow-[0_14px_36px_-14px_rgba(24,23,21,0.24)] backdrop-blur-md dark:shadow-[0_18px_42px_-14px_rgba(0,0,0,0.68)]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {/* Pôle gauche du tapis : Retour + Plan + Éditer sur place */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (isInlineEditing && !localRemDocRef.current) {
                          commitLegacyDomMutation(true);
                        }
                        flushPendingSave(true);
                        onBack();
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>Résumés</span>
                    </button>

                    {sectionHeadings.length > 1 && (
                      <button
                        type="button"
                        aria-expanded={outlineOpen}
                        onClick={() => setOutlineOpen((v) => !v)}
                        className={cn(
                          "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer",
                          outlineOpen
                            ? "border-primary/40 bg-primary/10 text-primary"
                            : "border-border/80 bg-background text-foreground hover:bg-muted"
                        )}
                      >
                        <ListTree className="h-3.5 w-3.5" />
                        <span>Plan ({sectionHeadings.length})</span>
                      </button>
                    )}

                    {onOpenCourseSource && (
                      <button
                        type="button"
                        aria-pressed={isCourseViewerOpen}
                        onClick={() => onOpenCourseSource()}
                        className={cn(
                          "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          isCourseViewerOpen
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border/80 bg-background text-foreground hover:bg-muted"
                        )}
                        title="Ouvrir le support de cours original (V)"
                      >
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Voir le cours</span>
                      </button>
                    )}

                    {supportsDirectSheetFormatting && (
                      <button
                        type="button"
                        aria-pressed={isInlineEditing}
                        onClick={toggleInlineEditMode}
                        className={cn(
                          "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors cursor-pointer",
                          isInlineEditing
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border/80 bg-background text-foreground hover:bg-muted"
                        )}
                        title="Modifier directement le texte sur la page"
                      >
                        {isInlineEditing ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            <span>Terminer l&apos;édition</span>
                          </>
                        ) : (
                          <>
                            <PenLine className="h-3.5 w-3.5" />
                            <span>Éditer sur place</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {/* Pôle droit du tapis : Relecture + Statut + PDF + Menu ••• */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {onMarkReviewed && (
                      <button
                        type="button"
                        disabled={isReviewedToday}
                        onClick={onMarkReviewed}
                        className={cn(
                          "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors",
                          isReviewedToday
                            ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 cursor-default"
                            : "border border-border/80 bg-background text-foreground hover:border-primary/50 hover:text-primary cursor-pointer"
                        )}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{isReviewedToday ? "Relue" : "Relue (+15 XP)"}</span>
                      </button>
                    )}

                    <Button
                      size="sm"
                      disabled={isExportingEditorialPdf}
                      onClick={() => void handlePrimaryPdfExport()}
                      className="h-8 gap-1.5 rounded-lg bg-foreground px-3 text-xs font-semibold text-background hover:bg-primary hover:text-primary-foreground active:scale-[0.98]"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{isExportingEditorialPdf ? "Export…" : "PDF"}</span>
                    </Button>

                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label="Plus d'options"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border/80 bg-background text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-56 rounded-xl p-1">
                        <div className="flex items-center justify-between px-2.5 py-2 text-xs">
                          <span className="text-muted-foreground">Taille du texte</span>
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setZoomPercent((p) => Math.max(85, p - 10))}
                              disabled={zoomPercent <= 85}
                              aria-label="Réduire la taille du texte"
                              className="rounded p-1 hover:bg-muted disabled:opacity-40 cursor-pointer"
                            >
                              <ZoomOut className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setZoomPercent(100)}
                              className="px-1.5 font-mono text-[11px] font-medium tabular-nums hover:text-primary cursor-pointer"
                            >
                              {zoomPercent}%
                            </button>
                            <button
                              type="button"
                              onClick={() => setZoomPercent((p) => Math.min(135, p + 10))}
                              disabled={zoomPercent >= 135}
                              aria-label="Augmenter la taille du texte"
                              className="rounded p-1 hover:bg-muted disabled:opacity-40 cursor-pointer"
                            >
                              <ZoomIn className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center justify-between px-2.5 py-2 text-xs">
                          <span className="text-muted-foreground">Largeur page</span>
                          <div className="inline-flex items-center gap-0.5 rounded-lg bg-muted/70 p-0.5">
                            {(
                              [
                                { id: "compact", label: "680" },
                                { id: "standard", label: "820" },
                                { id: "wide", label: "1040" },
                              ] as const
                            ).map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setSheetWidth(opt.id)}
                                className={cn(
                                  "rounded-md px-1.5 py-0.5 font-mono text-[10.5px] transition-colors cursor-pointer",
                                  sheetWidth === opt.id
                                    ? "bg-card text-foreground font-semibold shadow-sm"
                                    : "text-muted-foreground hover:text-foreground"
                                )}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                        <DropdownMenuSeparator />
                        {localRemDoc?.mode === "objectives_verbatim" &&
                          Array.isArray(localRemDoc.beyondSlidesInsights) &&
                          localRemDoc.beyondSlidesInsights.length > 0 && (
                            <DropdownMenuItem
                              onClick={() =>
                                void handlePrimaryPdfExport({ includePart2: false })
                              }
                              className="cursor-pointer gap-2 rounded-lg py-2 text-xs"
                            >
                              <Download className="h-3.5 w-3.5" />
                              PDF Objectifs seuls (Partie 1)
                            </DropdownMenuItem>
                          )}
                        <DropdownMenuItem
                          onClick={() => {
                            if (localRemDoc?.mode === "objectives_verbatim") {
                              handleOpenRemPdfModal();
                            } else {
                              flushEditorState();
                              onExportPDF();
                            }
                          }}
                          className="cursor-pointer gap-2 rounded-lg py-2 text-xs"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                          {localRemDoc?.mode === "objectives_verbatim"
                            ? "Options & Palette PDF"
                            : "Studio PDF avancé"}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={handleExportWord}
                          className="cursor-pointer gap-2 rounded-lg py-2 text-xs"
                        >
                          <FileDown className="h-3.5 w-3.5" />
                          Exporter en Word (.docx)
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => void handleCopyPlain()}
                          className="cursor-pointer gap-2 rounded-lg py-2 text-xs"
                        >
                          {copied ? (
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                          {copied ? "Copié" : "Copier le texte"}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => window.print()}
                          className="cursor-pointer gap-2 rounded-lg py-2 text-xs"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Imprimer
                        </DropdownMenuItem>
                        {onRecalibrate && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={onRecalibrate}
                              className="cursor-pointer gap-2 rounded-lg py-2 text-xs"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              Recalibrer / Régénérer
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                {/* Sommaire déroulant intégré sous la banderole (zéro décalage de colonne) */}
                {outlineOpen && sectionHeadings.length > 1 && (
                  <div className="mt-2.5 max-h-[52vh] overflow-y-auto border-t border-border/75 pt-2.5">
                    <div className="mb-1.5 flex items-center justify-between px-1">
                      <span className="text-[11px] font-semibold text-muted-foreground">
                        Accès rapide aux sections
                      </span>
                      <button
                        type="button"
                        onClick={() => setOutlineOpen(false)}
                        className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                        <span>Fermer</span>
                      </button>
                    </div>
                    <nav className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                      {sectionHeadings.map((sec) => (
                        <button
                          key={sec.index}
                          type="button"
                          onClick={() => scrollToSection(sec.anchorId)}
                          className="flex items-start gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
                        >
                          <span className="mt-0.5 shrink-0 font-mono text-[11px] text-primary tabular-nums">
                            {String(sec.index).padStart(2, "0")}
                          </span>
                          <span className="line-clamp-2 leading-snug">
                            {sec.title.replace(/^Objectif\s*\d+\s*[:.\-–—]\s*/i, "")}
                          </span>
                        </button>
                      ))}
                    </nav>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* RACCOURCI DIRECT VISIONNEUSE SLIDES / PDF (quand le tapis est replié) */}
          {onOpenCourseSource && !carpetOpen && (
            <button
              type="button"
              data-summary-viewer-trigger="true"
              aria-pressed={Boolean(isCourseViewerOpen)}
              aria-label={
                isCourseViewerOpen
                  ? "Fermer le support du cours"
                  : "Ouvrir le support du cours (raccourci V)"
              }
              title={isCourseViewerOpen ? "Fermer le support (V)" : "Voir le cours (V)"}
              onClick={() => onOpenCourseSource()}
              className={cn(
                "pointer-events-auto inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold shadow-[0_8px_24px_-10px_rgba(24,23,21,0.18)] backdrop-blur-md transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer",
                isCourseViewerOpen
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card/95 text-foreground hover:border-primary/60 hover:bg-card"
              )}
            >
              <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Voir le cours</span>
            </button>
          )}

          {/* BOUTON PILULE FLOTTANT DÉCLENCHEUR DU TAPIS */}
          <button
            type="button"
            data-summary-carpet-trigger="true"
            aria-expanded={carpetOpen}
            aria-controls="summary-floating-carpet"
            aria-label={
              carpetOpen
                ? "Replier la barre d'outils de la synthèse"
                : "Dérouler les outils de la synthèse"
            }
            title={carpetOpen ? "Replier les outils (Échap)" : "Plan, édition et export PDF"}
            onClick={() => {
              setCarpetOpen((prev) => {
                if (prev) setOutlineOpen(false);
                return !prev;
              });
            }}
            className={cn(
              "pointer-events-auto group relative flex min-h-[40px] shrink-0 items-center gap-2 overflow-hidden rounded-xl border px-3 text-xs font-semibold shadow-[0_8px_24px_-10px_rgba(24,23,21,0.22)] backdrop-blur-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer",
              carpetOpen
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card/95 text-foreground hover:border-primary/60 hover:bg-card"
            )}
          >
            <ChevronLeft
              className={cn(
                "h-4 w-4 shrink-0 transition-transform duration-200 ease-out motion-reduce:transition-none",
                carpetOpen ? "rotate-180" : "group-hover:-translate-x-0.5"
              )}
              aria-hidden="true"
            />
            {!carpetOpen && (
              <span className="flex items-center gap-1.5 tabular-nums">
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    saveState === "saved" ? "bg-emerald-500" : "bg-amber-500 animate-pulse"
                  )}
                />
                <span>
                  {sectionHeadings.length > 0
                    ? `${sectionHeadings.length} obj.`
                    : "Outils"}
                </span>
              </span>
            )}
            {!carpetOpen && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-secondary"
              >
                <span
                  className="block h-full w-full origin-left bg-primary transition-transform duration-300 motion-reduce:transition-none"
                  style={{ transform: `scaleX(${scrollProgressPct / 100})` }}
                />
              </span>
            )}
          </button>
        </div>
      </div>

      {/* =====================================================================
          2. BARRE CONTEXTUELLE FLOTTANTE DE SURLIGNAGE & MISE EN FORME DIRECTE
          Apparaît sur la même page dès qu'un passage est sélectionné à la souris.
         ===================================================================== */}
      <AnimatePresence>
        {selectionBar.visible && supportsDirectSheetFormatting && (
          <motion.div
            data-summary-selection-toolbar="true"
            role="toolbar"
            aria-label="Surligner ou formater la sélection"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 4 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
            transition={{ duration: prefersReducedMotion ? 0.01 : 0.14, ease: "easeOut" }}
            style={{
              top: `${selectionBar.top}px`,
              left: `${selectionBar.left}px`,
              transform:
                selectionBar.placement === "above"
                  ? "translate(-50%, -100%)"
                  : "translate(-50%, 0%)",
            }}
            onMouseDown={(e) => e.preventDefault()}
            className="fixed z-50 flex items-center gap-1 rounded-xl border border-border bg-card/95 px-2 py-1.5 shadow-[0_12px_32px_-8px_rgba(24,23,21,0.28)] backdrop-blur-md dark:shadow-[0_16px_38px_-8px_rgba(0,0,0,0.72)] print:hidden"
          >
            {/* 4 pastilles de surlignage direct */}
            {HIGHLIGHT_SWATCHES.map((sw) => (
              <button
                key={sw.color}
                type="button"
                aria-label={sw.label}
                title={sw.label}
                onClick={() => handleDirectHighlight(sw.color)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-muted cursor-pointer"
              >
                <span className={cn("h-4 w-4 rounded-full border", sw.dotClass)} />
              </button>
            ))}

            <button
              type="button"
              aria-label="Retirer le surlignage"
              title="Retirer le surlignage"
              onClick={() => handleDirectHighlight("clear")}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
            >
              <Eraser className="h-3.5 w-3.5" />
            </button>

            <div className="mx-0.5 h-4 w-px bg-border" />

            <button
              type="button"
              aria-label="Gras"
              title="Mettre en gras"
              onClick={() => handleDirectInlineTag("strong")}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-muted cursor-pointer"
            >
              <Bold className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              aria-label="Italique"
              title="Mettre en italique"
              onClick={() => handleDirectInlineTag("em")}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-muted cursor-pointer"
            >
              <Italic className="h-3.5 w-3.5" />
            </button>

            <div className="mx-0.5 h-4 w-px bg-border" />

            <button
              type="button"
              title="Transformer en encadré Piège d'examen"
              onClick={() => handleDirectCallout("piege")}
              className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-rose-700 dark:text-rose-300 transition-colors hover:bg-rose-500/10 cursor-pointer"
            >
              <AlertTriangle className="h-3 w-3" />
              <span>Piège</span>
            </button>

            <button
              type="button"
              title="Transformer en encadré Règle d'or"
              onClick={() => handleDirectCallout("regle")}
              className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 transition-colors hover:bg-emerald-500/10 cursor-pointer"
            >
              <CheckCircle2 className="h-3 w-3" />
              <span>Règle</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* =====================================================================
          3. FEUILLE ÉDITORIALE UNIQUE ÉLASTIQUE (LECTURE + SURLIGNAGE + ÉDITION SUR PLACE)
         ===================================================================== */}
      <div
        className={cn(
          "w-full transition-[max-width,margin] duration-200 ease-out motion-reduce:transition-none",
          effectiveDockedLeft ? "ml-0 mr-auto" : "mx-auto",
          sheetWidth === "compact"
            ? "max-w-[680px]"
            : sheetWidth === "wide"
            ? "max-w-[1040px]"
            : "max-w-[820px]"
        )}
      >
        <article
          className={cn(
            "rounded-none border-x-0 border-y sm:rounded-2xl sm:border bg-card px-4 py-5 sm:px-11 sm:py-11 md:px-14 md:py-12 transition-colors print:border-none print:p-0 print:shadow-none",
            isInlineEditing
              ? "border-primary/55 ring-2 ring-primary/15"
              : "border-border/80"
          )}
        >
          {/* En-tête document épuré */}
          <header className="mb-8 space-y-3 border-b border-border/80 pb-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    if (isInlineEditing && !localRemDocRef.current) {
                      commitLegacyDomMutation(true);
                    }
                    flushPendingSave(true);
                    onBack();
                  }}
                  className="inline-flex items-center gap-1 text-muted-foreground transition-colors hover:text-foreground cursor-pointer print:hidden"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Résumés</span>
                </button>
                <span className="text-border print:hidden">·</span>
                <span className="rounded-md bg-primary/10 px-2.5 py-0.5 font-medium text-primary">
                  {summary.subject}
                </span>
                <span className="truncate text-muted-foreground">
                  {DOCTRINE_LABELS[activeDoctrineKey] || summary.doctrineLabel}
                </span>
              </div>

              <div className="flex items-center gap-2.5 text-muted-foreground tabular-nums">
                <span className="inline-flex items-center gap-1.5 text-[11px] print:hidden">
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      saveState === "saved" ? "bg-teal-600 dark:bg-teal-400" : "bg-amber-500 animate-pulse"
                    )}
                  />
                  <span>{saveState === "saved" ? "Enregistré" : "Enregistrement…"}</span>
                </span>
                <span className="text-border print:hidden">·</span>
                <span>
                  {wordCount.toLocaleString("fr-FR")} mots · ~{readingTimeMin} min
                </span>
                {supportsDirectSheetFormatting && (
                  <button
                    type="button"
                    onClick={toggleInlineEditMode}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer print:hidden",
                      isInlineEditing
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted/75 text-foreground hover:bg-muted"
                    )}
                    title={
                      isInlineEditing
                        ? "Enregistrer et verrouiller le texte"
                        : "Corriger directement le texte sur cette page"
                    }
                  >
                    {isInlineEditing ? (
                      <>
                        <Check className="h-3 w-3" />
                        <span>Terminer</span>
                      </>
                    ) : (
                      <>
                        <PenLine className="h-3 w-3" />
                        <span>Éditer</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            <Input
              id="summary-editor-title"
              name="summaryEditorTitle"
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              aria-label="Titre de la synthèse"
              className="h-auto border-none bg-transparent px-0 py-1 font-display text-2xl sm:text-[30px] font-bold leading-tight tracking-tight text-foreground focus-visible:ring-0"
            />
          </header>

          {/* Corps unique de lecture, surlignage direct et édition WYSIWYG sur place */}
          <div
            ref={sheetBodyRef}
            contentEditable={
              !useNativeRemRenderer && isInlineEditing && supportsDirectSheetFormatting
            }
            suppressContentEditableWarning
            spellCheck={!useNativeRemRenderer && isInlineEditing}
            onInput={() => {
              if (!useNativeRemRenderer && isInlineEditing) {
                commitLegacyDomMutation(false);
              }
            }}
            onBlur={() => {
              if (!useNativeRemRenderer && isInlineEditing) {
                commitLegacyDomMutation(false);
                flushPendingSave(true);
              }
            }}
            style={{ fontSize: `${zoomPercent}%` }}
            className={cn(
              "outline-none",
              !useNativeRemRenderer && isInlineEditing && "cursor-text rounded-lg"
            )}
          >
            {renderDocumentBody()}
          </div>

          {/* Pied de feuille discret pour valider sa passe de lecture active sans encombrer le haut */}
          {onMarkReviewed && (
            <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-border/75 pt-5 print:hidden">
              <span className="text-xs text-muted-foreground">
                {isReviewedToday
                  ? "Passe de lecture enregistrée aujourd'hui."
                  : "Sélectionnez n'importe quel passage pour le surligner directement sur cette page."}
              </span>
              <button
                type="button"
                disabled={isReviewedToday}
                onClick={onMarkReviewed}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-[opacity,transform] duration-150",
                  isReviewedToday
                    ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 cursor-default"
                    : "bg-primary text-primary-foreground hover:opacity-90 active:scale-[0.98] cursor-pointer"
                )}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  {isReviewedToday
                    ? "Relue aujourd'hui"
                    : "Marquer comme relue (+15 XP)"}
                </span>
              </button>
            </footer>
          )}
        </article>
      </div>

      {localRemDoc && localRemDoc.mode === "objectives_verbatim" && (
        <RemPdfOptionsModal
          open={isRemPdfModalOpen}
          onOpenChange={setIsRemPdfModalOpen}
          doc={localRemDoc}
          title={title || summary.title}
          onExportWord={handleExportWord}
        />
      )}

      <MobileSummaryDrawer
        open={mobileDrawerOpen}
        onOpenChange={setMobileDrawerOpen}
        initialTab={mobileDrawerTab}
        title={title || summary.title}
        headings={sectionHeadings}
        zoomPercent={zoomPercent}
        isInlineEditing={isInlineEditing}
        supportsDirectSheetFormatting={supportsDirectSheetFormatting}
        isReviewedToday={isReviewedToday}
        hasPart2Insights={Boolean(
          localRemDoc?.mode === "objectives_verbatim" &&
            Array.isArray(localRemDoc.beyondSlidesInsights) &&
            localRemDoc.beyondSlidesInsights.length > 0
        )}
        isRemMode1={localRemDoc?.mode === "objectives_verbatim"}
        isExportingPdf={isExportingEditorialPdf}
        copied={copied}
        onSelectHeading={scrollToSection}
        onZoomChange={setZoomPercent}
        onToggleInlineEdit={toggleInlineEditMode}
        onMarkReviewed={onMarkReviewed}
        onExportPdf={(opts) => void handlePrimaryPdfExport(opts)}
        onOpenPdfOptions={() => {
          if (localRemDoc?.mode === "objectives_verbatim") {
            handleOpenRemPdfModal();
          } else {
            flushEditorState();
            onExportPDF();
          }
        }}
        onExportWord={handleExportWord}
        onCopyPlain={() => void handleCopyPlain()}
        onRecalibrate={onRecalibrate}
      />
    </div>
  );
};

export default EditorView;
