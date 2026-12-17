// src/components/synthesis/EditorView.tsx
import React, { useRef, useState, useEffect, useMemo, useCallback } from "react";
import {
  ArrowLeft,
  Bold,
  Italic,
  Highlighter,
  Check,
  Printer,
  Copy,
  Download,
  FileDown,
  Columns2,
  Eye,
  GraduationCap,
  SlidersHorizontal,
  ListTree,
  ZoomIn,
  ZoomOut,
  PenLine,
  AlertTriangle,
  CheckCircle2,
  Stethoscope,
  MoreHorizontal,
  RefreshCw,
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
import { HarvardEditor, HarvardRenderer } from "@/components/synthesis/HarvardEditor";
import { ArvaEditor } from "@/components/synthesis/ArvaEditor";
import { ArvaRenderer } from "@/components/synthesis/ArvaRenderer";
import {
  ObjectivesRenderer,
  normalizeArgonAndObjectivesMarkdown,
} from "@/components/synthesis/ObjectivesRenderer";
import { sanitizeAndFormatForDawJang } from "@/lib/coPilotSummaryEngine";
import { useNavigate } from "react-router-dom";
import { ObjectiveExamSummaryView } from "@/components/MedicalSummaryCard";
import { tryParseObjectiveExamData } from "@/lib/objectiveExamEngine";
import { exportArgonSummaryToPDF } from "@/utils/argonPdfExport";
import { notify } from "@/lib/notificationHub";
import { estimateReadingMinutes } from "@/lib/studioLibraryHelpers";
import { cn } from "@/lib/utils";

export interface EditorSummaryItem {
  id: string;
  title: string;
  subject: string;
  updatedAt: string;
  wordCount: number;
  doctrineLabel: string;
  htmlContent: string;
}

interface EditorViewProps {
  summary: EditorSummaryItem;
  onBack: () => void;
  onSave: (
    updatedHtml: string,
    updatedTitle: string,
    options?: { silent?: boolean }
  ) => void;
  onExportPDF: () => void;
  onExportWord: () => void;
  onRecalibrate?: () => void;
}

type EditorDisplayMode =
  | "formatted"
  | "direct_edit"
  | "split"
  | "markdown"
  | "harvard_blocks"
  | "arva_blocks";

export const EditorView: React.FC<EditorViewProps> = ({
  summary,
  onBack,
  onSave,
  onExportPDF,
  onExportWord,
  onRecalibrate,
}) => {
  const directTextareaRef = useRef<HTMLTextAreaElement>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSaveRef = useRef<{ content: string; title: string } | null>(null);
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;

  const [title, setTitle] = useState(summary.title);
  const [saveState, setSaveState] = useState<"saved" | "saving">("saved");
  const [copied, setCopied] = useState(false);
  const [displayMode, setDisplayMode] = useState<EditorDisplayMode>("formatted");
  const [showOutline, setShowOutline] = useState(false);
  const [showAnnotateBar, setShowAnnotateBar] = useState(false);
  const [zoomPercent, setZoomPercent] = useState<number>(100);
  const navigate = useNavigate();

  const normalizedInitialMarkdown = useMemo(
    () =>
      normalizeArgonAndObjectivesMarkdown(
        cleanAndStructureMarkdown(summary?.htmlContent || "")
      ),
    [summary?.htmlContent]
  );

  const [markdownSource, setMarkdownSource] = useState(normalizedInitialMarkdown);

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
    const plain = normalizedInitialMarkdown.replace(/[#*`>|]/g, " ");
    return Math.max(1, plain.trim().split(/\s+/).filter(Boolean).length);
  });

  // Extraction automatique du sommaire (sections ##)
  const sectionHeadings = useMemo(() => {
    const normalized = normalizeArgonAndObjectivesMarkdown(markdownSource);
    const matches = Array.from(normalized.matchAll(/^##\s+(.+)$/gm));
    const seen = new Set<string>();
    const headings: Array<{ index: number; title: string; anchorId: string }> = [];

    matches.forEach((m) => {
      const rawTitle = String(m?.[1] || "").replace(/\*\*/g, "").trim();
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

      const slug = rawTitle
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 64);

      headings.push({
        index: headings.length + 1,
        title: cleanTitle,
        anchorId: `sec-${slug}`,
      });
    });

    return headings;
  }, [markdownSource]);

  const scrollToSection = (anchorId: string) => {
    const el = document.getElementById(anchorId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  // Ne réinitialise l'état interne que si on ouvre une autre synthèse (évite de casser le curseur pendant la frappe)
  const loadedSummaryIdRef = useRef<string>(summary.id);
  useEffect(() => {
    if (loadedSummaryIdRef.current !== summary.id) {
      loadedSummaryIdRef.current = summary.id;
      const cleaned = normalizeArgonAndObjectivesMarkdown(
        sanitizeAndFormatForDawJang(cleanAndStructureMarkdown(summary.htmlContent))
      );
      setMarkdownSource(cleaned);
      setTitle(summary.title);
      const plain = cleaned.replace(/[#*`>|]/g, " ");
      setWordCount(Math.max(1, plain.trim().split(/\s+/).filter(Boolean).length));
    }
  }, [summary.id, summary.htmlContent, summary.title]);

  // Sauvegarde immédiate des changements en attente (ex. fin d'édition ou unmount)
  const flushPendingSave = useCallback((silent = true) => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingSaveRef.current;
    if (pending) {
      pendingSaveRef.current = null;
      onSaveRef.current(pending.content, pending.title, { silent });
      setSaveState("saved");
    }
  }, []);

  useEffect(() => {
    return () => {
      flushPendingSave(true);
    };
  }, [flushPendingSave]);

  // Autosave avec debounce 850ms : zéro spam de notifications ou de requêtes DB à chaque touche
  const scheduleAutoSave = useCallback((newContent: string, newTitle: string) => {
    setSaveState("saving");
    const plain = newContent.replace(/<[^>]*>/g, " ").replace(/[#*`>|]/g, " ");
    setWordCount(Math.max(1, plain.trim().split(/\s+/).filter(Boolean).length));

    pendingSaveRef.current = { content: newContent, title: newTitle };
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      const pending = pendingSaveRef.current;
      if (!pending) return;
      pendingSaveRef.current = null;
      onSaveRef.current(pending.content, pending.title, { silent: true });
      setSaveState("saved");
    }, 850);
  }, []);

  const handleMarkdownChange = (nextMd: string) => {
    setMarkdownSource(nextMd);
    scheduleAutoSave(nextMd, title);
  };

  const handleTitleChange = (nextTitle: string) => {
    setTitle(nextTitle);
    scheduleAutoSave(markdownSource, nextTitle);
  };

  const switchDisplayMode = (nextMode: EditorDisplayMode) => {
    flushPendingSave(true);
    setDisplayMode(nextMode);
  };

  const applyFormattingToSelection = (
    prefix: string,
    suffix: string,
    placeholder: string
  ) => {
    const activeEl = document.activeElement as HTMLTextAreaElement | null;
    const textarea =
      (activeEl && activeEl.tagName === "TEXTAREA" ? activeEl : null) ||
      directTextareaRef.current;

    if (
      textarea &&
      (displayMode === "direct_edit" || displayMode === "split" || displayMode === "markdown")
    ) {
      const start = textarea.selectionStart ?? 0;
      const end = textarea.selectionEnd ?? 0;
      const selected = markdownSource.slice(start, end) || placeholder;
      const updated =
        markdownSource.slice(0, start) +
        prefix +
        selected +
        suffix +
        markdownSource.slice(end);
      handleMarkdownChange(updated);
      setTimeout(() => {
        textarea.focus();
        textarea.setSelectionRange(
          start + prefix.length,
          start + prefix.length + selected.length
        );
      }, 20);
      return;
    }

    const windowSel = window.getSelection();
    const selectedText = windowSel ? windowSel.toString().trim() : "";

    if (selectedText && selectedText.length >= 2) {
      const idx = markdownSource.indexOf(selectedText);
      if (idx !== -1) {
        const updated =
          markdownSource.slice(0, idx) +
          prefix +
          selectedText +
          suffix +
          markdownSource.slice(idx + selectedText.length);
        handleMarkdownChange(updated);
        windowSel?.removeAllRanges();
        return;
      }
    }

    switchDisplayMode("direct_edit");
    notify.info(
      "Mode édition activé",
      "Sélectionnez un passage pour appliquer la mise en forme."
    );
  };

  const insertClinicalBlock = (blockTemplate: string) => {
    const textarea = directTextareaRef.current;
    if (
      textarea &&
      (displayMode === "direct_edit" || displayMode === "split" || displayMode === "markdown")
    ) {
      const start = textarea.selectionStart ?? markdownSource.length;
      const end = textarea.selectionEnd ?? markdownSource.length;
      const selected = markdownSource.slice(start, end).trim();
      const labelMatch = blockTemplate.match(/^\[\s*([^:]+):/);
      const blockToInsert =
        selected && labelMatch
          ? `[ ${labelMatch[1].trim()} : ${selected} ]`
          : blockTemplate;

      const updated =
        markdownSource.slice(0, start) +
        "\n\n" +
        blockToInsert +
        "\n\n" +
        markdownSource.slice(end);
      handleMarkdownChange(updated);
      return;
    }

    const windowSel = window.getSelection();
    const selectedText = windowSel ? windowSel.toString().trim() : "";
    const labelMatch = blockTemplate.match(/^\[\s*([^:]+):/);
    if (selectedText && selectedText.length >= 3 && labelMatch) {
      const idx = markdownSource.indexOf(selectedText);
      if (idx !== -1) {
        const wrapped = `\n\n[ ${labelMatch[1].trim()} : ${selectedText} ]\n\n`;
        const updated =
          markdownSource.slice(0, idx) +
          wrapped +
          markdownSource.slice(idx + selectedText.length);
        handleMarkdownChange(updated);
        windowSel?.removeAllRanges();
        return;
      }
    }

    switchDisplayMode("direct_edit");
    notify.info(
      "Mode édition activé",
      "Placez le curseur à l'endroit souhaité pour insérer l'encadré."
    );
  };

  const handleCopyPlain = async () => {
    try {
      await navigator.clipboard.writeText(markdownSource || "");
      setCopied(true);
      notify.success("Copié", "Le texte de la synthèse a été copié.", {
        category: "study",
      });
      setTimeout(() => setCopied(false), 1800);
    } catch {
      notify.error("Copie impossible", "Accès au presse-papiers refusé.");
    }
  };

  const handlePrimaryPdfExport = () => {
    flushPendingSave(true);
    const isArgonOrObjectives =
      activeDoctrineKey === "drive_objective_strategy" ||
      activeDoctrineKey === "objectives_verbatim" ||
      markdownSource.includes("VOLET 1") ||
      markdownSource.includes("VOLET 2") ||
      /Objectif\s*1/i.test(markdownSource);

    if (isArgonOrObjectives && !parsedDriveData) {
      exportArgonSummaryToPDF({
        title: title || summary.title,
        content: markdownSource,
        summaryType:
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
  const showFormattingStrip =
    displayMode === "direct_edit" || displayMode === "split" || showAnnotateBar;

  const renderDocumentBody = () => {
    if (activeDoctrineKey === "drive_objective_strategy" && parsedDriveData) {
      return (
        <ObjectiveExamSummaryView
          data={parsedDriveData}
          onExportPDF={handlePrimaryPdfExport}
          onLaunchQCM={(qcmList) => {
            navigate("/quiz", {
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
      return <ObjectivesRenderer markdown={markdownSource} />;
    }
    if (activeDoctrineKey === "harvard_method") {
      return <HarvardRenderer markdown={markdownSource} />;
    }
    if (activeDoctrineKey === "arva") {
      return <ArvaRenderer markdown={markdownSource} />;
    }
    return <DoctrineRenderer markdown={markdownSource} doctrine={activeDoctrineKey} />;
  };

  return (
    <div className="space-y-5">
      {/* =====================================================================
          BARRE SUPÉRIEURE ÉPURÉE (READWISE / CRAFT STYLE, ZÉRO SURCHARGE)
         ===================================================================== */}
      <div className="sticky top-2 z-30 rounded-2xl border border-border/80 bg-card/95 backdrop-blur-md shadow-sm print:hidden">
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2">
          {/* Gauche : Retour + Modes + Sommaire */}
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                flushPendingSave(true);
                onBack();
              }}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Résumés</span>
            </button>

            <div className="h-4 w-px bg-border/80 hidden sm:block shrink-0" />

            {/* Sélecteur de mode sobre */}
            <div className="inline-flex items-center rounded-xl bg-muted/70 p-0.5 border border-border/60 shrink-0">
              <button
                type="button"
                onClick={() => switchDisplayMode("formatted")}
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                  displayMode === "formatted"
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Lecture</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  switchDisplayMode(
                    displayMode === "direct_edit" ? "formatted" : "direct_edit"
                  )
                }
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                  displayMode === "direct_edit"
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <PenLine className="h-3.5 w-3.5" />
                <span>Éditer</span>
              </button>
              <button
                type="button"
                onClick={() => switchDisplayMode("split")}
                className={cn(
                  "hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                  displayMode === "split"
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Columns2 className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Côte-à-côte</span>
              </button>
              {activeDoctrineKey === "harvard_method" && (
                <button
                  type="button"
                  onClick={() => switchDisplayMode("harvard_blocks")}
                  className={cn(
                    "hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                    displayMode === "harvard_blocks"
                      ? "bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <GraduationCap className="h-3.5 w-3.5" />
                  <span>Harvard</span>
                </button>
              )}
              {activeDoctrineKey === "arva" && (
                <button
                  type="button"
                  onClick={() => switchDisplayMode("arva_blocks")}
                  className={cn(
                    "hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer",
                    displayMode === "arva_blocks"
                      ? "bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <GraduationCap className="h-3.5 w-3.5" />
                  <span>ARVA</span>
                </button>
              )}
            </div>

            {sectionHeadings.length > 1 && displayMode === "formatted" && (
              <button
                type="button"
                onClick={() => setShowOutline((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer shrink-0",
                  showOutline
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground hover:bg-muted"
                )}
                title="Afficher le sommaire"
              >
                <ListTree className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Plan ({sectionHeadings.length})</span>
              </button>
            )}
          </div>

          {/* Droite : Statut calme + Annoter + Export PDF + Menu ••• */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span className="hidden lg:inline-flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums mr-1">
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  saveState === "saved" ? "bg-emerald-500" : "bg-amber-500 animate-pulse"
                )}
              />
              {saveState === "saved"
                ? `${wordCount.toLocaleString("fr-FR")} mots · ~${readingTimeMin} min`
                : "Enregistrement…"}
            </span>

            {displayMode === "formatted" && (
              <button
                type="button"
                onClick={() => setShowAnnotateBar((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer",
                  showAnnotateBar
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-border/80 bg-background text-muted-foreground hover:text-foreground"
                )}
                title="Afficher les outils de surlignage et d'encadrés"
              >
                <Highlighter className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Annoter</span>
              </button>
            )}

            <Button
              size="sm"
              onClick={handlePrimaryPdfExport}
              className="h-8 gap-1.5 text-xs rounded-lg bg-foreground text-background hover:bg-primary hover:text-primary-foreground font-semibold px-3 active:scale-[0.98]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>PDF</span>
            </Button>

            {/* Menu ••• unifié pour les actions secondaires et le confort de lecture */}
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Plus d'options"
                  className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-border/80 bg-background text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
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
                      className="p-1 rounded hover:bg-muted disabled:opacity-40 cursor-pointer"
                    >
                      <ZoomOut className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoomPercent(100)}
                      className="font-mono text-[11px] font-medium px-1.5 tabular-nums hover:text-primary cursor-pointer"
                    >
                      {zoomPercent}%
                    </button>
                    <button
                      type="button"
                      onClick={() => setZoomPercent((p) => Math.min(135, p + 10))}
                      disabled={zoomPercent >= 135}
                      aria-label="Augmenter la taille du texte"
                      className="p-1 rounded hover:bg-muted disabled:opacity-40 cursor-pointer"
                    >
                      <ZoomIn className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={onExportPDF}
                  className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Studio PDF avancé
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={onExportWord}
                  className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  Exporter en Word (.docx)
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => void handleCopyPlain()}
                  className="rounded-lg text-xs cursor-pointer gap-2 py-2"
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
                  className="rounded-lg text-xs cursor-pointer gap-2 py-2"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Imprimer
                </DropdownMenuItem>
                {onRecalibrate && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={onRecalibrate}
                      className="rounded-lg text-xs cursor-pointer gap-2 py-2"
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

        {/* Bandeau contextuel d'annotation / édition (apparaît uniquement si nécessaire) */}
        {showFormattingStrip && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2 border-t border-border/70 bg-muted/30 rounded-b-2xl">
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => applyFormattingToSelection("**", "**", "terme clé")}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold text-foreground hover:bg-card transition-colors cursor-pointer"
                title="Gras (**texte**)"
              >
                <Bold className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Gras</span>
              </button>
              <button
                type="button"
                onClick={() => applyFormattingToSelection("*", "*", "italique")}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-foreground hover:bg-card transition-colors cursor-pointer"
                title="Italique (*texte*)"
              >
                <Italic className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Italique</span>
              </button>
              <button
                type="button"
                onClick={() => applyFormattingToSelection("==", "==", "passage surligné")}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium bg-amber-500/15 text-amber-800 dark:text-amber-300 hover:bg-amber-500/25 transition-colors cursor-pointer"
                title="Surligner (==texte==)"
              >
                <Highlighter className="h-3.5 w-3.5" />
                <span>Surligner</span>
              </button>

              <div className="h-3.5 w-px bg-border mx-1" />

              <button
                type="button"
                onClick={() =>
                  insertClinicalBlock(
                    "[ RAPPEL CLINIQUE : Corrélation sémiologique ou physiopathologique clé. ]"
                  )
                }
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-card transition-colors cursor-pointer"
              >
                <Stethoscope className="h-3.5 w-3.5 text-primary" />
                <span>Rappel</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  insertClinicalBlock(
                    "[ AVERTISSEMENT / PIÈGE : Distracteur fréquent d'examen à éviter. ]"
                  )
                }
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-card transition-colors cursor-pointer"
              >
                <AlertTriangle className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
                <span>Piège</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  insertClinicalBlock(
                    "[ RÈGLE D'OR : Réflexe clinique de première intention à retenir. ]"
                  )
                }
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-card transition-colors cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Règle d&apos;or</span>
              </button>
            </div>

            {displayMode === "direct_edit" && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  flushPendingSave(false);
                  setDisplayMode("formatted");
                }}
                className="h-7 gap-1.5 rounded-lg text-xs bg-primary text-primary-foreground hover:bg-primary/90"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Terminer</span>
              </Button>
            )}
          </div>
        )}
      </div>

      {/* =====================================================================
          MODE 1 : FEUILLE DE LECTURE CENTRÉE + RAIL SOMMAIRE OPTIONNEL
         ===================================================================== */}
      {displayMode === "formatted" && (
        <div
          className={cn(
            "mx-auto w-full",
            showOutline && sectionHeadings.length > 1
              ? "max-w-[1080px] grid grid-cols-1 lg:grid-cols-[235px_minmax(0,1fr)] gap-6 items-start"
              : "max-w-[820px]"
          )}
        >
          {/* Rail Sommaire discret sur grand écran (ou bloc repliable sur mobile) */}
          {showOutline && sectionHeadings.length > 1 && (
            <aside className="lg:sticky lg:top-20 rounded-2xl border border-border/80 bg-card p-4 space-y-2.5 print:hidden max-h-[calc(100dvh-7rem)] overflow-y-auto">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-foreground">
                  Plan ({sectionHeadings.length})
                </span>
                <button
                  type="button"
                  onClick={() => setShowOutline(false)}
                  className="text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  Fermer
                </button>
              </div>
              <nav className="space-y-1">
                {sectionHeadings.map((sec) => (
                  <button
                    key={sec.index}
                    type="button"
                    onClick={() => scrollToSection(sec.anchorId)}
                    className="w-full flex items-start gap-2 px-2.5 py-1.5 rounded-lg text-left text-xs text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer"
                  >
                    <span className="font-mono text-[11px] text-primary shrink-0 tabular-nums mt-0.5">
                      {String(sec.index).padStart(2, "0")}
                    </span>
                    <span className="line-clamp-2 leading-snug">
                      {sec.title.replace(/^Objectif\s*\d+\s*[:.\-–—]\s*/i, "")}
                    </span>
                  </button>
                ))}
              </nav>
            </aside>
          )}

          {/* Feuille éditoriale centrée (mesure de lecture optimale) */}
          <article className="rounded-2xl border border-border/80 bg-card shadow-2xs p-6 sm:p-10 md:p-12 print:shadow-none print:border-none print:p-0">
            {/* En-tête document */}
            <header className="pb-6 mb-7 border-b border-border/80 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-2.5 py-0.5 rounded-md bg-primary/10 text-primary font-medium">
                    {summary.subject}
                  </span>
                  <span className="text-muted-foreground truncate">
                    {DOCTRINE_LABELS[activeDoctrineKey] || summary.doctrineLabel}
                  </span>
                </div>
                <span className="text-muted-foreground tabular-nums">
                  {summary.updatedAt} · {wordCount.toLocaleString("fr-FR")} mots
                </span>
              </div>

              <Input
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                aria-label="Titre de la synthèse"
                className="text-2xl sm:text-[30px] font-serif font-semibold tracking-tight border-none px-0 h-auto py-1 focus-visible:ring-0 bg-transparent text-foreground leading-tight"
              />
            </header>

            <div style={{ fontSize: `${zoomPercent}%` }}>{renderDocumentBody()}</div>
          </article>
        </div>
      )}

      {/* =====================================================================
          MODE 2 : ÉDITION DIRECTE CENTRÉE
         ===================================================================== */}
      {displayMode === "direct_edit" && (
        <div className="max-w-[820px] mx-auto rounded-2xl border border-primary/35 bg-card p-6 sm:p-9 space-y-4">
          <div className="pb-4 border-b border-border/80 space-y-1">
            <Input
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              aria-label="Titre de la synthèse"
              className="text-xl sm:text-2xl font-serif font-semibold tracking-tight border-none px-0 h-auto py-1 focus-visible:ring-0 bg-transparent text-foreground"
            />
            <p className="text-xs text-muted-foreground">
              {saveState === "saving"
                ? "Enregistrement automatique…"
                : "Modifications enregistrées automatiquement."}
            </p>
          </div>

          <textarea
            ref={directTextareaRef}
            value={markdownSource}
            onChange={(e) => handleMarkdownChange(e.target.value)}
            style={{ fontSize: `${Math.round(14.5 * (zoomPercent / 100))}px` }}
            className="w-full min-h-[68vh] resize-y rounded-xl bg-background/60 border border-border p-5 font-sans leading-[1.75] text-foreground focus:outline-none focus:border-primary"
            placeholder="Rédigez ou corrigez votre synthèse ici…"
          />
        </div>
      )}

      {/* =====================================================================
          MODE 3 : CÔTE-À-CÔTE (ÉDITION + APERÇU TEMPS RÉEL)
         ===================================================================== */}
      {displayMode === "split" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-border/80 bg-card p-5 flex flex-col h-[76vh]">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-border/70 text-xs">
              <span className="font-semibold text-foreground">Source Markdown</span>
              <span className="text-muted-foreground tabular-nums">
                {saveState === "saving" ? "Enregistrement…" : "Synchronisé"}
              </span>
            </div>
            <textarea
              ref={directTextareaRef}
              value={markdownSource}
              onChange={(e) => handleMarkdownChange(e.target.value)}
              className="flex-1 w-full resize-none bg-transparent font-sans text-sm leading-relaxed text-foreground focus:outline-none"
              placeholder="# Titre principal&#10;## Objectif 1…"
            />
          </div>

          <div className="rounded-2xl border border-border/80 bg-card p-6 sm:p-8 overflow-y-auto h-[76vh]">
            <div className="pb-3 mb-4 border-b border-border/70 flex items-center justify-between text-xs text-muted-foreground">
              <span className="font-medium text-foreground">Aperçu</span>
              <span className="tabular-nums">{wordCount.toLocaleString("fr-FR")} mots</span>
            </div>
            <div style={{ fontSize: `${zoomPercent}%` }}>{renderDocumentBody()}</div>
          </div>
        </div>
      )}

      {/* MODE 4 : BLOCS HARVARD */}
      {displayMode === "harvard_blocks" && (
        <div className="max-w-[860px] mx-auto rounded-2xl border border-border/80 bg-card p-6 sm:p-8">
          <div className="flex items-center justify-between pb-4 mb-5 border-b border-border/80">
            <div>
              <h3 className="text-base font-serif font-semibold text-foreground flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-primary" />
                <span>Méthode Harvard (4 piliers)</span>
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Éditez chaque pilier : le document s&apos;assemble automatiquement.
              </p>
            </div>
            <span className="text-xs text-muted-foreground tabular-nums">
              {wordCount.toLocaleString("fr-FR")} mots
            </span>
          </div>
          <HarvardEditor
            initialMarkdown={markdownSource}
            onChange={(updatedMd) => handleMarkdownChange(updatedMd)}
          />
        </div>
      )}

      {/* MODE 5 : BLOCS ARVA */}
      {displayMode === "arva_blocks" && (
        <div className="max-w-[860px] mx-auto rounded-2xl border border-border/80 bg-card p-6 sm:p-8">
          <div className="flex items-center justify-between pb-4 mb-5 border-b border-border/80">
            <div>
              <h3 className="text-base font-serif font-semibold text-foreground flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-primary" />
                <span>Doctrine ARVA (4 piliers)</span>
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Active Recall, scripts différentiels, vignette clinique et visas.
              </p>
            </div>
            <span className="text-xs text-muted-foreground tabular-nums">
              {wordCount.toLocaleString("fr-FR")} mots
            </span>
          </div>
          <ArvaEditor
            markdown={markdownSource}
            onChange={(updatedMd) => handleMarkdownChange(updatedMd)}
          />
        </div>
      )}
    </div>
  );
};

export default EditorView;
