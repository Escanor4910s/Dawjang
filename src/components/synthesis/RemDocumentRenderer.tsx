// src/components/synthesis/RemDocumentRenderer.tsx
// Rendu éditorial natif de référence pour `CompiledSummaryDocument` (rem-v3-dual / v3.1).
// Architecture académique à 4 niveaux de hiérarchie (couleurs distinctes + décalages progressifs),
// schémas vectoriels orthogonaux (Diagram-Design), comparateurs 2 colonnes anti-AI-slop,
// provenance d'annales mise en valeur et édition/surlignage WYSIWYG unifié sur place.

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookmarkCheck,
  BookOpenCheck,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  Eye,
  EyeOff,
  Info,
  Plus,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import type {
  BeyondSlidesInsightCategory,
  CognitiveScope,
  CompiledRemBlock,
  CompiledSummaryDocument,
  ExamFormat,
  Mode1ObjectivesDocument,
  Mode2RemBlock,
} from "@/lib/summaryCompilerClient";
import {
  addBulletToMode1Block,
  addNewBlockToMode1Objective,
  addOutlineItemToMode1Block,
  cleanRemTitlePrefix,
  deleteBlockFromMode1,
  deleteBulletFromMode1Block,
  deleteInsightFromMode1,
  deleteNuanceFromMode1,
  deleteOutlineItemFromMode1Block,
  moveBlockInMode1,
} from "@/lib/remEditorHelpers";
import {
  EditableRichField,
  extractCausalChain,
  renderRichInlineNodes,
  splitInlineRecallPrompt,
  stripRichInlineMarkers,
} from "@/lib/summaryRichText";
import {
  CausalFlowDiagram,
  ExamIncidenceDiagram,
  PlaybookStepsRailDiagram,
  type IncidenceDatum,
} from "@/components/synthesis/SynthesisDiagrams";
import {
  dispatchCourseMultiSlideHighlight,
  type MultiSlideHighlightPayload,
  type SlideSourceAnchor,
} from "@/lib/courseSlideHighlighter";

export type Mode1DocUpdater =
  | Mode1ObjectivesDocument
  | ((prev: Mode1ObjectivesDocument) => Mode1ObjectivesDocument);

export interface RemDocumentRendererProps {
  document: CompiledSummaryDocument;
  className?: string;
  isInlineEditing?: boolean;
  /** Alias optionnel compatible avec le contrat éditeur Mode 1 */
  isEditing?: boolean;
  onFieldCommit?: (fieldPath: string, nextValue: string) => void;
  /** Actions structurelles atomiques Mode 1 (accepte un doc ou un updater fonctionnel + restauration ciblée) */
  onChangeDocument?: (
    nextDocOrUpdater: Mode1DocUpdater,
    changeLabel?: string,
    undoRestore?: (currentDoc: Mode1ObjectivesDocument) => Mode1ObjectivesDocument
  ) => void;
  onOpenSourceRef?: (ref: { page: number; quote?: string }) => void;
  /** Surlignage multi-diapositives temps réel (amont, cible, aval) — si omis, émet l'événement global */
  onOpenSourceAnchors?: (payload: MultiSlideHighlightPayload) => void;
}

export interface RemHeadingEntry {
  index: number;
  title: string;
  anchorId: string;
}

const FORMAT_LABELS: Record<ExamFormat, string> = {
  qcm_single: "QCM choix unique",
  qcm_multiple: "QCM choix multiples",
  qcm_groupage_jumelage: "QCM groupage / jumelage",
  clinical_case: "Cas clinique / dossier",
  qroc_short_answer: "QROC",
  essay_dissertation: "Rédaction / dissertation",
  problem_solving: "Exercices & calculs",
  practical_oral: "Pratique / ECOS / oral",
  other: "Épreuve universitaire",
};

const COGNITIVE_SCOPE_LABELS: Record<CognitiveScope, string> = {
  define_identify: "Définir",
  describe_structure: "Décrire",
  explain_mechanism: "Mécanisme",
  classify_compare: "Classer & comparer",
  diagnose_evaluate: "Évaluer",
  apply_solve: "Appliquer",
};

const INSIGHT_CATEGORY_META: Record<
  BeyondSlidesInsightCategory,
  { label: string; badgeClass: string }
> = {
  implicit_mechanism: {
    label: "Mécanisme implicite",
    badgeClass:
      "border-teal-500/30 bg-teal-500/10 text-teal-800 dark:text-teal-300",
  },
  hidden_trap: {
    label: "Piège caché",
    badgeClass:
      "border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-300",
  },
  practical_reflex: {
    label: "Réflexe pratique",
    badgeClass:
      "border-primary/30 bg-primary/10 text-primary",
  },
  missing_bridge: {
    label: "Passerelle",
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  },
};

export function slugifyRemHeading(text: string): string {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

/**
 * Source unique du sommaire flottant (Plan) partagée avec `EditorView.tsx`.
 */
export function getRemDocumentHeadings(
  doc: CompiledSummaryDocument
): RemHeadingEntry[] {
  const items: RemHeadingEntry[] = [];

  if (
    doc.mode === "drive_objective_strategy" &&
    doc.examForensics.status === "matched"
  ) {
    items.push({
      index: items.length + 1,
      title: "Audit réel des annales",
      anchorId: "sec-audit-reel-des-annales",
    });
  }

  for (const obj of doc.objectives) {
    const cleanTitle = stripRichInlineMarkers(obj.verbatimTitle);
    const headingText = `Objectif ${obj.objectiveNumber} : ${cleanTitle}`;
    items.push({
      index: items.length + 1,
      title: headingText,
      anchorId: `sec-${slugifyRemHeading(headingText)}`,
    });
  }

  if (
    doc.mode === "drive_objective_strategy" &&
    doc.outsideObjectiveBlocks.length > 0
  ) {
    items.push({
      index: items.length + 1,
      title: "Points hors-objectifs (annales)",
      anchorId: "sec-points-hors-objectifs",
    });
  }

  if (doc.mode === "objectives_verbatim" && doc.courseNuances.length > 0) {
    items.push({
      index: items.length + 1,
      title: "Nuances & exceptions du cours",
      anchorId: "sec-nuances-et-exceptions",
    });
  }

  if (
    doc.mode === "objectives_verbatim" &&
    Array.isArray(doc.beyondSlidesInsights) &&
    doc.beyondSlidesInsights.length > 0
  ) {
    items.push({
      index: items.length + 1,
      title: "Au-delà des diapositives",
      anchorId: "sec-au-dela-des-diapositives",
    });
  }

  if (doc.mode === "drive_objective_strategy") {
    if (doc.confrontationMatrix) {
      items.push({
        index: items.length + 1,
        title: stripRichInlineMarkers(doc.confrontationMatrix.title),
        anchorId: "sec-matrice-de-confrontation",
      });
    }
    if (doc.strategicTraps.length > 0) {
      items.push({
        index: items.length + 1,
        title: "Pièges stratégiques à verrouiller",
        anchorId: "sec-pieges-strategiques",
      });
    }
    items.push({
      index: items.length + 1,
      title: stripRichInlineMarkers(doc.operationalPlaybook.title),
      anchorId: "sec-demarche-operationnelle",
    });
  }

  return items;
}

function formatSourceRefs(
  refs: number[],
  unitLabel: CompiledSummaryDocument["sourceUnitLabel"]
): string {
  if (!refs || refs.length === 0) return "";
  const sorted = Array.from(new Set(refs)).sort((a, b) => a - b);
  const ranges: string[] = [];
  let start = sorted[0];
  let prev = sorted[0];

  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === prev + 1) {
      prev = sorted[i];
    } else {
      ranges.push(start === prev ? `${start}` : `${start}–${prev}`);
      start = sorted[i];
      prev = sorted[i];
    }
  }
  ranges.push(start === prev ? `${start}` : `${start}–${prev}`);

  const prefix = unitLabel === "Page" ? "p." : unitLabel === "Diapo" ? "d." : "§";
  return `${prefix} ${ranges.join(", ")}`;
}

/**
 * Découpe un paragraphe très long (≥ 3 phrases, > 280 car.) en 2 paragraphes aérés
 * uniquement en mode lecture, afin d'éviter tout bloc compact difficile à balayer.
 */
function splitDenseStatementForReading(statement: string): string[] {
  const plainLen = stripRichInlineMarkers(statement).length;
  if (plainLen < 280) return [statement];
  // Ne pas découper si un marqueur inline traverse le point
  const sentences = statement.match(/[^.!?]+[.!?]+(?:\s+|$)/g);
  if (!sentences || sentences.length < 3) return [statement];
  const mid = Math.ceil(sentences.length / 2);
  const firstHalf = sentences.slice(0, mid).join("").trim();
  const secondHalf = sentences.slice(mid).join("").trim();
  // Vérifier l'équilibre des marqueurs `**` et `==` avant de scinder
  const countToken = (s: string, rx: RegExp) => (s.match(rx) || []).length;
  if (
    countToken(firstHalf, /\*\*/g) % 2 !== 0 ||
    countToken(firstHalf, /==/g) % 2 !== 0
  ) {
    return [statement];
  }
  return secondHalf ? [firstHalf, secondHalf] : [statement];
}

type RenderableBlock = CompiledRemBlock & {
  examHits?: Mode2RemBlock["examHits"];
};

const ExamProvenanceStrip: React.FC<{
  examHits: Array<{ examRef: string; testedAngle: string }>;
}> = ({ examHits }) => {
  if (!examHits || examHits.length === 0) return null;
  return (
    <div
      data-ui-only="true"
      contentEditable={false}
      className="my-3.5 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-4 py-2.5 select-none"
    >
      <div className="flex items-start gap-2.5">
        <BookmarkCheck
          className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400"
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-amber-800 dark:text-amber-300">
            Notion tombée aux annales ({examHits.length})
          </div>
          <div className="space-y-1">
            {examHits.map((h, i) => (
              <div
                key={i}
                className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[13px] leading-snug"
              >
                <span className="font-mono text-[11.5px] font-semibold text-amber-900 dark:text-amber-200">
                  {h.examRef}
                </span>
                <span className="text-muted-foreground/70" aria-hidden="true">
                  —
                </span>
                <span className="text-foreground/90">{h.testedAngle}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

const RemBlockView: React.FC<{
  block: RenderableBlock;
  sectionPrefix: string;
  blockOrdinal: number;
  blockIndex: number;
  totalBlocksInObj: number;
  fieldBase: string;
  unitLabel: CompiledSummaryDocument["sourceUnitLabel"];
  hideRecallAnswers: boolean;
  isInlineEditing: boolean;
  canEditStructure?: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onFieldCommit?: (fieldPath: string, nextValue: string) => void;
  onOpenSourceRef?: (ref: { page: number; quote?: string }) => void;
  onOpenSourceAnchors?: (payload: MultiSlideHighlightPayload) => void;
  onDeleteBlock?: () => void;
  onMoveBlock?: (dir: "up" | "down") => void;
  onAddBullet?: () => void;
  onDeleteBullet?: (childIdx: number) => void;
  onAddOutlineItem?: () => void;
  onDeleteOutlineItem?: (itemIdx: number) => void;
}> = ({
  block,
  sectionPrefix,
  blockOrdinal,
  blockIndex,
  totalBlocksInObj,
  fieldBase,
  unitLabel,
  hideRecallAnswers,
  isInlineEditing,
  canEditStructure = false,
  isCollapsed = false,
  onToggleCollapse,
  onFieldCommit,
  onOpenSourceRef,
  onOpenSourceAnchors,
  onDeleteBlock,
  onMoveBlock,
  onAddBullet,
  onDeleteBullet,
  onAddOutlineItem,
  onDeleteOutlineItem,
}) => {
  const [revealedLocally, setRevealedLocally] = useState(false);
  const blockAnchors: SlideSourceAnchor[] = Array.isArray(block.sourceAnchors)
    ? block.sourceAnchors
    : [];
  const blockOutlineItems = Array.isArray(block.outlineItems)
    ? block.outlineItems
    : [];
  const hasOutlineItems = blockOutlineItems.length > 0;
  const allLinkedPages = Array.from(
    new Set([
      ...(block.sourceRefs || []),
      ...blockAnchors.map((a) => a.page),
    ])
  )
    .filter((p) => typeof p === "number" && p >= 1)
    .sort((a, b) => a - b);
  const refBadge = formatSourceRefs(allLinkedPages, unitLabel);
  const cleanTitle = cleanRemTitlePrefix(block.title, block.role);
  const primaryPage = allLinkedPages[0];
  const firstOutlineQuoteSource = blockOutlineItems[0]
    ? `${blockOutlineItems[0].lead ? `${blockOutlineItems[0].lead} ` : ""}${blockOutlineItems[0].text}`
    : "";
  const statementWords = stripRichInlineMarkers(
    block.statement || firstOutlineQuoteSource
  )
    .split(/\s+/)
    .filter(Boolean);
  const longestKeyword = [...(block.anchorKeywords || [])]
    .map((k) => k.trim())
    .sort((a, b) => b.length - a.length)[0];
  const primaryAnchorQuote = blockAnchors.find((a) => a.page === primaryPage)?.quote;
  const primaryQuote =
    primaryAnchorQuote ||
    (statementWords.length >= 6
      ? statementWords.slice(0, 12).join(" ")
      : longestKeyword || statementWords.join(" "));

  const renderOutlineItemsList = (accentDiamondClass: string) => {
    if (!hasOutlineItems) return null;
    return (
      <ul className="my-3 ml-0 sm:ml-1 space-y-2.5 list-none text-[15px]">
        {blockOutlineItems.map((item, oIdx) => (
          <li key={oIdx} className="space-y-1">
            <div className="group/li flex items-start gap-2.5 leading-[1.74] text-foreground/90">
              <span
                data-bullet-dot="true"
                aria-hidden="true"
                contentEditable={false}
                className={`mt-[9px] inline-block h-[6px] w-[6px] shrink-0 rotate-45 rounded-[1px] select-none ${accentDiamondClass}`}
              />
              <div
                data-li-body="true"
                className="flex-1 min-w-0 max-w-[65ch]"
              >
                {item.lead !== undefined && (item.lead.trim().length > 0 || isInlineEditing) && (
                  <>
                    <EditableRichField
                      as="span"
                      value={item.lead}
                      fieldPath={`${fieldBase}.outlineLead:${oIdx}`}
                      isEditing={isInlineEditing}
                      onFieldCommit={onFieldCommit}
                      className="font-semibold text-foreground"
                    />
                    {item.text.trim().length > 0 && (
                      <span
                        data-ui-only="true"
                        contentEditable={false}
                        className="font-semibold text-foreground"
                      >
                        {" : "}
                      </span>
                    )}
                  </>
                )}
                {(item.text.trim().length > 0 || isInlineEditing) && (
                  <EditableRichField
                    as="span"
                    value={item.text}
                    fieldPath={`${fieldBase}.outlineText:${oIdx}`}
                    isEditing={isInlineEditing}
                    autoBoldLeadTerm={!item.lead}
                    onFieldCommit={onFieldCommit}
                  />
                )}
              </div>
              {canEditStructure && onDeleteOutlineItem && (
                <button
                  type="button"
                  data-ui-only="true"
                  contentEditable={false}
                  onClick={() => onDeleteOutlineItem(oIdx)}
                  title="Supprimer cet item"
                  aria-label="Supprimer cet item"
                  className="mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer print:hidden"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>

            {item.subItems && item.subItems.length > 0 && (
              <ul className="list-none pl-5 space-y-1 text-[14.2px] text-foreground/85">
                {item.subItems.map((sub, sIdx) => (
                  <li
                    key={sIdx}
                    className="flex items-start gap-2 leading-[1.66]"
                  >
                    <span
                      aria-hidden="true"
                      contentEditable={false}
                      className="text-primary/70 font-medium select-none shrink-0"
                    >
                      –
                    </span>
                    <div className="flex-1 min-w-0 max-w-[63ch]">
                      <EditableRichField
                        as="span"
                        value={sub}
                        fieldPath={`${fieldBase}.outlineSub:${oIdx}:${sIdx}`}
                        isEditing={isInlineEditing}
                        autoBoldLeadTerm
                        onFieldCommit={onFieldCommit}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}

        {canEditStructure && onAddOutlineItem && (
          <li
            data-ui-only="true"
            contentEditable={false}
            className="pt-1 print:hidden"
          >
            <button
              type="button"
              onClick={onAddOutlineItem}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11.5px] font-medium text-muted-foreground hover:bg-primary/5 hover:text-primary transition-colors cursor-pointer"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              <span>Ajouter un point</span>
            </button>
          </li>
        )}
      </ul>
    );
  };

  const handleOpenBlockPin = () => {
    if (allLinkedPages.length === 0 || typeof primaryPage !== "number") return;
    const payload: MultiSlideHighlightPayload = {
      label: stripRichInlineMarkers(cleanTitle) || "Source du cours",
      pages: allLinkedPages,
      primaryPage,
      anchors: blockAnchors,
      fallbackKeywords: Array.from(
        new Set(
          [
            ...(block.anchorKeywords || []),
            primaryQuote,
          ]
            .map((s) => String(s || "").trim())
            .filter((s) => s.length >= 4)
        )
      ),
    };
    if (onOpenSourceAnchors) {
      onOpenSourceAnchors(payload);
    } else if (onOpenSourceRef && allLinkedPages.length <= 1 && blockAnchors.length === 0) {
      onOpenSourceRef({ page: primaryPage, quote: primaryQuote });
    } else {
      if (onOpenSourceRef) {
        onOpenSourceRef({ page: primaryPage, quote: primaryQuote });
      }
      dispatchCourseMultiSlideHighlight(payload);
    }
  };

  const renderEditControls = () => {
    if (!canEditStructure) return null;
    return (
      <div
        data-ui-only="true"
        contentEditable={false}
        className="flex items-center gap-0.5 shrink-0 opacity-100 sm:opacity-75 sm:group-hover/rem:opacity-100 transition-opacity print:hidden"
      >
        {blockIndex > 0 && onMoveBlock && (
          <button
            type="button"
            onClick={() => onMoveBlock("up")}
            title="Monter ce bloc"
            aria-label="Monter ce bloc"
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
        {blockIndex < totalBlocksInObj - 1 && onMoveBlock && (
          <button
            type="button"
            onClick={() => onMoveBlock("down")}
            title="Descendre ce bloc"
            aria-label="Descendre ce bloc"
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
          >
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
        {onDeleteBlock && (
          <button
            type="button"
            onClick={onDeleteBlock}
            title="Supprimer ce bloc"
            aria-label={`Supprimer le bloc ${stripRichInlineMarkers(cleanTitle)}`}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    );
  };
  const renderRefBadge = () => {
    if (!refBadge) return null;
    if (typeof primaryPage === "number" && primaryPage >= 1) {
      return (
        <button
          type="button"
          data-ui-only="true"
          contentEditable={false}
          onClick={handleOpenBlockPin}
          title={`Ouvrir et surligner ${refBadge} dans le cours original`}
          className="shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground tabular-nums transition-colors hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring select-none cursor-pointer"
        >
          {refBadge}
        </button>
      );
    }
    return (
      <span
        data-ui-only="true"
        contentEditable={false}
        className="shrink-0 font-mono text-[11px] text-muted-foreground/85 tabular-nums select-none"
      >
        {refBadge}
      </span>
    );
  };
  const examHits =
    block.examHits && block.examHits.length > 0 ? block.examHits : null;

  // 1. Bloc Piège / Exception intégré dans un objectif — carte sobre 1px (zéro barre latérale AI-slop)
  if (block.role === "pitfall_or_exception") {
    return (
      <aside
        data-summary-block="trap-box"
        aria-label={`Point de vigilance : ${stripRichInlineMarkers(cleanTitle)}`}
        className="group/rem my-6 rounded-xl border border-rose-500/25 bg-rose-500/[0.04] px-5 py-4 text-[15px] text-foreground"
      >
        <div className="mb-2.5 flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2 text-rose-800 dark:text-rose-300">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em]">
              Point de vigilance
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {renderRefBadge()}
            {renderEditControls()}
          </div>
        </div>

        <EditableRichField
          as="h3"
          value={cleanTitle}
          fieldPath={`${fieldBase}.title`}
          isEditing={isInlineEditing}
          onFieldCommit={onFieldCommit}
          className="mb-2 font-display text-[15.5px] font-semibold text-foreground leading-snug [text-wrap:balance]"
        />

        {(isInlineEditing || block.statement.trim().length > 0) && (
          <EditableRichField
            as="p"
            value={block.statement}
            fieldPath={`${fieldBase}.statement`}
            isEditing={isInlineEditing}
            onFieldCommit={onFieldCommit}
            className="max-w-[66ch] text-foreground/90 leading-[1.78] mb-2 last:mb-0"
          />
        )}

        {examHits && <ExamProvenanceStrip examHits={examHits} />}

        {hasOutlineItems
          ? renderOutlineItemsList("bg-rose-600/80 dark:bg-rose-400")
          : (block.children.length > 0 || canEditStructure) && (
          <ul className="mt-3 ml-1 space-y-2 list-none">
            {block.children.map((child, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 leading-[1.74] text-foreground/90"
              >
                <span
                  data-bullet-dot="true"
                  contentEditable={false}
                  className="mt-[9px] h-1.5 w-1.5 shrink-0 rotate-45 bg-rose-600/80 dark:bg-rose-400 select-none"
                />
                <div data-li-body="true" className="flex-1 min-w-0">
                  <EditableRichField
                    as="span"
                    value={child}
                    fieldPath={`${fieldBase}.child:${idx}`}
                    isEditing={isInlineEditing}
                    autoBoldLeadTerm
                    onFieldCommit={onFieldCommit}
                  />
                </div>
                {canEditStructure && onDeleteBullet && (
                  <button
                    type="button"
                    data-ui-only="true"
                    contentEditable={false}
                    onClick={() => onDeleteBullet(idx)}
                    title="Retirer cette puce"
                    aria-label="Retirer cette puce"
                    className="mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer print:hidden"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
            {canEditStructure && onAddBullet && (
              <li data-ui-only="true" contentEditable={false} className="pt-1 print:hidden">
                <button
                  type="button"
                  onClick={onAddBullet}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11.5px] font-medium text-muted-foreground hover:bg-primary/5 hover:text-primary transition-colors cursor-pointer"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  <span>Ajouter une puce</span>
                </button>
              </li>
            )}
          </ul>
        )}
      </aside>
    );
  }

  // 1b. Bloc Rappel de contexte (Mode 1 v3.1 — encadré sobre 1px, zéro barre latérale AI-slop)
  if (block.role === "context_recall") {
    return (
      <aside
        data-summary-block="context-card"
        aria-label={`Rappel de contexte : ${stripRichInlineMarkers(cleanTitle)}`}
        className="group/rem my-5 rounded-xl border border-border bg-secondary/35 px-5 py-4 text-[14.5px] text-foreground"
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-muted-foreground min-w-0">
            <Info
              className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400"
              aria-hidden="true"
            />
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-teal-800 dark:text-teal-300 shrink-0">
              Rappel de contexte
            </span>
            {cleanTitle && (
              <>
                <span className="text-border" aria-hidden="true">
                  ·
                </span>
                <EditableRichField
                  as="span"
                  value={cleanTitle}
                  fieldPath={`${fieldBase}.title`}
                  isEditing={isInlineEditing}
                  onFieldCommit={onFieldCommit}
                  className="text-[13px] font-semibold text-foreground/90"
                />
              </>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {renderRefBadge()}
            {renderEditControls()}
          </div>
        </div>

        {block.statement.trim() && (
          <EditableRichField
            as="p"
            value={block.statement}
            fieldPath={`${fieldBase}.statement`}
            isEditing={isInlineEditing}
            onFieldCommit={onFieldCommit}
            className="max-w-[66ch] text-foreground/85 leading-[1.72] mb-2 last:mb-0"
          />
        )}

        {hasOutlineItems
          ? renderOutlineItemsList("bg-teal-700/80 dark:bg-teal-400/85")
          : (block.children.length > 0 || canEditStructure) && (
          <ul className="mt-2.5 ml-1 space-y-1.5 list-none">
            {block.children.map((child, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 leading-[1.68] text-foreground/85"
              >
                <span
                  data-bullet-dot="true"
                  contentEditable={false}
                  className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-teal-700/75 dark:bg-teal-400/80 select-none"
                />
                <div data-li-body="true" className="flex-1 min-w-0">
                  <EditableRichField
                    as="span"
                    value={child}
                    fieldPath={`${fieldBase}.child:${idx}`}
                    isEditing={isInlineEditing}
                    autoBoldLeadTerm
                    onFieldCommit={onFieldCommit}
                  />
                </div>
                {canEditStructure && onDeleteBullet && (
                  <button
                    type="button"
                    data-ui-only="true"
                    contentEditable={false}
                    onClick={() => onDeleteBullet(idx)}
                    title="Retirer cette puce"
                    aria-label="Retirer cette puce"
                    className="mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer print:hidden"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
            {canEditStructure && onAddBullet && (
              <li data-ui-only="true" contentEditable={false} className="pt-1 print:hidden">
                <button
                  type="button"
                  onClick={onAddBullet}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11.5px] font-medium text-muted-foreground hover:bg-primary/5 hover:text-primary transition-colors cursor-pointer"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  <span>Ajouter une puce</span>
                </button>
              </li>
            )}
          </ul>
        )}
      </aside>
    );
  }

  // 2. Bloc Auto-vérification / Rappel actif — fiche parchemin académique sobre (ZÉRO boîte verte AI-slop)
  if (block.role === "active_recall") {
    const { question, answer } = splitInlineRecallPrompt(block.statement);
    const isHidden =
      !isInlineEditing && Boolean(answer) && hideRecallAnswers && !revealedLocally;

    return (
      <aside
        data-summary-block="recall-card"
        aria-label={`Auto-vérification : ${stripRichInlineMarkers(cleanTitle)}`}
        className="group/rem my-6 rounded-xl border border-border bg-secondary/40 px-5 py-4"
      >
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-muted-foreground min-w-0">
            <BookOpenCheck
              className="h-4 w-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-foreground/75 shrink-0">
              Auto-vérification
            </span>
            {cleanTitle && (
              <>
                <span className="text-border" aria-hidden="true">
                  ·
                </span>
                <EditableRichField
                  as="span"
                  value={cleanTitle}
                  fieldPath={`${fieldBase}.title`}
                  isEditing={isInlineEditing}
                  onFieldCommit={onFieldCommit}
                  className="text-[12.5px] font-medium text-muted-foreground"
                />
              </>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {renderRefBadge()}
            {renderEditControls()}
          </div>
        </div>

        {isInlineEditing ? (
          <EditableRichField
            as="p"
            value={block.statement}
            fieldPath={`${fieldBase}.statement`}
            isEditing
            onFieldCommit={onFieldCommit}
            className="text-[15px] leading-[1.74] text-foreground m-0"
          />
        ) : (
          <div
            data-rem-field={`${fieldBase}.statement`}
            data-rem-recall-split={answer ? "true" : undefined}
            className="space-y-3"
          >
            <p
              data-rem-recall-part="question"
              className="max-w-[66ch] text-[15px] font-semibold text-foreground leading-[1.65] m-0"
            >
              {renderRichInlineNodes(question)}
            </p>

            {answer && (
              <div className="border-t border-border/75 pt-3">
                {isHidden ? (
                  <button
                    type="button"
                    data-ui-only="true"
                    onClick={() => setRevealedLocally(true)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:border-primary/50 hover:text-primary transition-colors cursor-pointer print:hidden"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Révéler la réponse</span>
                  </button>
                ) : (
                  <div className="flex flex-wrap items-baseline gap-2 text-[14.5px] leading-[1.72] text-foreground/90">
                    <span
                      data-ui-only="true"
                      className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.06em] text-teal-800 dark:text-teal-300"
                    >
                      Réponse
                    </span>
                    <span
                      data-rem-recall-part="answer"
                      className="min-w-0 flex-1"
                    >
                      {renderRichInlineNodes(answer)}
                    </span>
                  </div>
                )}
                {isHidden && (
                  <p
                    data-rem-recall-part="answer"
                    className="hidden print:block text-[14.5px] text-foreground/90 m-0"
                  >
                    {renderRichInlineNodes(answer)}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </aside>
    );
  }

  // 3. Bloc notionnel standard — Niveau 3 (Couleur 2 : Teal académique + numérotation + décalage progressif)
  const causalChain = extractCausalChain(
    block.statement,
    block.children,
    block.role
  );
  const readingParagraphs = isInlineEditing
    ? [block.statement]
    : splitDenseStatementForReading(block.statement);

  return (
    <div
      className={`group/rem mt-7 mb-6 first:mt-3 rounded-xl transition-colors ${
        canEditStructure ? "border border-dashed border-border/80 bg-background/40 p-3.5" : ""
      }`}
    >
      {/* En-tête Niveau 3 : Couleur 2 distincte (Teal académique), chevron pliable Outliner + numérotation 1.1 / 1.2 */}
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-1.5 min-w-0 flex-1">
          {onToggleCollapse && (
            <button
              type="button"
              data-ui-only="true"
              contentEditable={false}
              onClick={onToggleCollapse}
              aria-expanded={!isCollapsed}
              aria-label={
                isCollapsed
                  ? `Déplier ${stripRichInlineMarkers(cleanTitle)}`
                  : `Replier ${stripRichInlineMarkers(cleanTitle)}`
              }
              className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground/75 hover:bg-muted hover:text-foreground transition-colors cursor-pointer print:hidden"
            >
              {isCollapsed ? (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          )}
          <h3 className="m-0 flex items-baseline gap-2.5 font-display text-[16px] sm:text-[17px] font-semibold tracking-tight text-teal-800 dark:text-teal-300 leading-snug [text-wrap:balance]">
            <span
              data-ui-only="true"
              contentEditable={false}
              className="shrink-0 font-mono text-[12px] font-semibold text-teal-700/75 dark:text-teal-400/80 tabular-nums select-none"
            >
              {sectionPrefix}.{blockOrdinal}
            </span>
            <EditableRichField
              as="span"
              value={cleanTitle}
              fieldPath={`${fieldBase}.title`}
              isEditing={isInlineEditing}
              onFieldCommit={onFieldCommit}
            />
          </h3>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {renderRefBadge()}
          {renderEditControls()}
        </div>
      </div>

      {/* Corps Niveau 4 : décalé proprement sous le sous-titre pour une lecture hiérarchique immédiate */}
      {!isCollapsed && (
      <div className="pl-1.5 sm:pl-6">
        {(isInlineEditing || block.statement.trim().length > 0) &&
          (readingParagraphs.length === 1 ? (
            <EditableRichField
              as="p"
              value={block.statement}
              fieldPath={`${fieldBase}.statement`}
              isEditing={isInlineEditing}
              onFieldCommit={onFieldCommit}
              className="mb-3.5 max-w-[68ch] text-[15.5px] leading-[1.82] text-foreground/90"
            />
          ) : (
            <div
              data-rem-field={`${fieldBase}.statement`}
              data-rem-split-paragraphs="true"
              className="mb-3.5 max-w-[68ch] space-y-2.5 text-[15.5px] leading-[1.82] text-foreground/90"
            >
              {readingParagraphs.map((para, pIdx) => (
                <p key={pIdx} className="m-0">
                  {renderRichInlineNodes(para)}
                </p>
              ))}
            </div>
          ))}

        {/* Provenance d'annales mise en lumière */}
        {examHits && <ExamProvenanceStrip examHits={examHits} />}

        {/* Schéma séquentiel orthogonal automatique dès qu'une chaîne causale (≥ 3 étapes) est présente */}
        {causalChain && (
          <CausalFlowDiagram
            idSlug={`${slugifyRemHeading(block.id || block.title)}-${sectionPrefix}-${blockOrdinal}`}
            title={block.title}
            steps={causalChain}
          />
        )}

        {/* Hiérarchie à 2 niveaux (❖ Niveau 1 -> – Niveau 2) ou puces héritées */}
        {hasOutlineItems
          ? renderOutlineItemsList("bg-primary")
          : (block.children.length > 0 || canEditStructure) && (
          <ul className="my-3.5 ml-1 sm:ml-2.5 space-y-2.5 list-none text-[15px]">
            {block.children.map((child, idx) => (
              <li
                key={idx}
                className="flex items-start gap-3 leading-[1.78] text-foreground/90"
              >
                <span
                  data-bullet-dot="true"
                  contentEditable={false}
                  className="mt-[10px] h-1.5 w-1.5 shrink-0 rounded-[1px] bg-teal-700/75 dark:bg-teal-400/80 select-none"
                />
                <div
                  data-li-body="true"
                  className="flex-1 min-w-0 max-w-[65ch]"
                >
                  <EditableRichField
                    as="span"
                    value={child}
                    fieldPath={`${fieldBase}.child:${idx}`}
                    isEditing={isInlineEditing}
                    autoBoldLeadTerm
                    onFieldCommit={onFieldCommit}
                  />
                </div>
                {canEditStructure && onDeleteBullet && (
                  <button
                    type="button"
                    data-ui-only="true"
                    contentEditable={false}
                    onClick={() => onDeleteBullet(idx)}
                    title="Retirer cette puce"
                    aria-label="Retirer cette puce"
                    className="mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer print:hidden"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
            {canEditStructure && onAddBullet && (
              <li data-ui-only="true" contentEditable={false} className="pt-1 print:hidden">
                <button
                  type="button"
                  onClick={onAddBullet}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11.5px] font-medium text-muted-foreground hover:bg-primary/5 hover:text-primary transition-colors cursor-pointer"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  <span>Ajouter une puce</span>
                </button>
              </li>
            )}
          </ul>
        )}

        {/* Tableau structuré aéré avec édition inline cellule par cellule */}
        {block.table &&
          block.table.headers.length >= 2 &&
          block.table.rows.length > 0 && (
            <div className="my-5 overflow-x-auto rounded-xl border border-border bg-card">
              <table className="w-full border-collapse text-left text-[14px]">
                <thead className="border-b border-border bg-secondary/75 text-foreground">
                  <tr>
                    {block.table.headers.map((header, hIdx) => (
                      <th
                        key={hIdx}
                        className="border-r border-border/60 last:border-r-0 px-4 py-3 text-left align-top text-[12px] font-semibold uppercase tracking-[0.04em] text-foreground/90 leading-snug"
                      >
                        <EditableRichField
                          as="span"
                          value={header}
                          fieldPath={`${fieldBase}.table:h:${hIdx}`}
                          isEditing={isInlineEditing}
                          onFieldCommit={onFieldCommit}
                        />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.table.rows.map((row, rIdx) => (
                    <tr
                      key={rIdx}
                      className="border-b border-border/60 last:border-b-0 even:bg-secondary/25 hover:bg-secondary/45 transition-colors"
                    >
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className={`border-r border-border/50 last:border-r-0 px-4 py-3 align-top leading-[1.62] ${
                            cIdx === 0
                              ? "font-semibold text-foreground"
                              : "text-foreground/90"
                          }`}
                        >
                          <EditableRichField
                            as="span"
                            value={cell}
                            fieldPath={`${fieldBase}.table:r:${rIdx}:c:${cIdx}`}
                            isEditing={isInlineEditing}
                            onFieldCommit={onFieldCommit}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </div>
      )}
    </div>
  );
};

/* ============================================================================
 * EN-TÊTE ARCHITECTURAL DE GRANDE PARTIE (NIVEAU 1 — ZÉRO BANNIÈRE NOIRE BRUTALE)
 * ========================================================================== */

const ChapterDividerHeading: React.FC<{
  roman: string;
  title: string;
  meta?: string;
}> = ({ roman, title, meta }) => (
  <div
    data-summary-block="partie-banner"
    className="mt-12 mb-6 first:mt-2 border-b border-border pb-3.5"
  >
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-3">
        <span
          data-ui-only="true"
          contentEditable={false}
          className="inline-flex h-7 min-w-[28px] items-center justify-center rounded-md border border-primary/30 bg-primary/10 px-2 font-mono text-[12px] font-bold text-primary select-none"
        >
          {roman}
        </span>
        <h1 className="m-0 font-display text-[18px] sm:text-[20px] font-bold tracking-tight text-foreground leading-snug [text-wrap:balance]">
          {title}
        </h1>
      </div>
      {meta && (
        <span
          data-ui-only="true"
          contentEditable={false}
          className="font-mono text-[11px] text-muted-foreground tabular-nums select-none"
        >
          {meta}
        </span>
      )}
    </div>
  </div>
);

/* ============================================================================
 * CARTE COMPARATIVE 2 COLONNES (PIÈGE À ÉCARTER vs VÉRITÉ DU COURS)
 * ========================================================================== */

const ConfrontationTrapCard: React.FC<{
  title: string;
  falseBelief: string;
  verifiedTruth: string;
  falseLabel: string;
  trueLabel: string;
  refBadge?: string;
  citedExamRef?: string;
  formatAlert?: string;
  fieldPrefix: string;
  isInlineEditing: boolean;
  onFieldCommit?: (fieldPath: string, nextValue: string) => void;
  onDelete?: () => void;
}> = ({
  title,
  falseBelief,
  verifiedTruth,
  falseLabel,
  trueLabel,
  refBadge,
  citedExamRef,
  formatAlert,
  fieldPrefix,
  isInlineEditing,
  onFieldCommit,
  onDelete,
}) => (
  <article
    data-summary-block="trap-box"
    className="my-5 overflow-hidden rounded-xl border border-border bg-card"
  >
    {/* En-tête sobre du piège avec provenance annale + source */}
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-secondary/45 px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-center gap-2">
        <AlertTriangle
          className="h-4 w-4 shrink-0 text-rose-700 dark:text-rose-400"
          aria-hidden="true"
        />
        <EditableRichField
          as="span"
          value={cleanRemTitlePrefix(title, "pitfall_or_exception")}
          fieldPath={`${fieldPrefix}.title`}
          isEditing={isInlineEditing}
          onFieldCommit={onFieldCommit}
          className="font-display text-[15px] font-semibold text-foreground leading-snug"
        />
        {citedExamRef && (
          <span
            data-ui-only="true"
            contentEditable={false}
            className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-amber-800 dark:text-amber-300 select-none"
          >
            <BookmarkCheck className="h-3 w-3" aria-hidden="true" />
            {citedExamRef}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {refBadge && (
          <span
            data-ui-only="true"
            contentEditable={false}
            className="font-mono text-[11px] text-muted-foreground tabular-nums select-none"
          >
            {refBadge}
          </span>
        )}
        {onDelete && (
          <button
            type="button"
            data-ui-only="true"
            contentEditable={false}
            onClick={onDelete}
            title="Supprimer cette nuance"
            aria-label="Supprimer cette nuance"
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer print:hidden"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>

    {/* Confrontation visuelle 2 colonnes (Piège vs Vérité vérifiée) */}
    <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border/80">
      <div className="bg-rose-500/[0.035] px-3.5 py-3.5 sm:px-5 sm:py-4">
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-rose-700 dark:text-rose-300">
          <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{falseLabel}</span>
        </div>
        <EditableRichField
          as="p"
          value={falseBelief}
          fieldPath={`${fieldPrefix}.falseBelief`}
          isEditing={isInlineEditing}
          onFieldCommit={onFieldCommit}
          className="m-0 text-[14.5px] leading-[1.72] text-foreground/90"
        />
      </div>

      <div className="bg-teal-500/[0.045] px-3.5 py-3.5 sm:px-5 sm:py-4">
        <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-teal-800 dark:text-teal-300">
          <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{trueLabel}</span>
        </div>
        <EditableRichField
          as="p"
          value={verifiedTruth}
          fieldPath={`${fieldPrefix}.verifiedTruth`}
          isEditing={isInlineEditing}
          onFieldCommit={onFieldCommit}
          className="m-0 text-[14.5px] font-medium leading-[1.72] text-foreground"
        />
      </div>
    </div>

    {formatAlert && (
      <div className="border-t border-border/75 bg-secondary/25 px-4 py-2.5 sm:px-5 text-[13px] leading-relaxed text-muted-foreground">
        <strong className="font-semibold text-foreground">
          Attention consigne :
        </strong>{" "}
        <EditableRichField
          as="span"
          value={formatAlert}
          fieldPath={`${fieldPrefix}.formatAlert`}
          isEditing={isInlineEditing}
          onFieldCommit={onFieldCommit}
        />
      </div>
    )}
  </article>
);

export const RemDocumentRenderer: React.FC<RemDocumentRendererProps> = ({
  document,
  className = "",
  isInlineEditing = false,
  isEditing = false,
  onFieldCommit,
  onChangeDocument,
  onOpenSourceRef,
  onOpenSourceAnchors,
}) => {
  const triggerPinHighlight = (
    label: string,
    pages: number[],
    anchors: SlideSourceAnchor[] = [],
    fallbackKeywords: string[] = []
  ) => {
    const sortedPages = Array.from(
      new Set(pages.filter((p) => typeof p === "number" && p >= 1))
    ).sort((a, b) => a - b);
    if (sortedPages.length === 0) return;
    const payload: MultiSlideHighlightPayload = {
      label,
      pages: sortedPages,
      primaryPage: sortedPages[0],
      anchors,
      fallbackKeywords: Array.from(
        new Set(fallbackKeywords.map((s) => s.trim()).filter((s) => s.length >= 4))
      ),
    };
    if (onOpenSourceAnchors) {
      onOpenSourceAnchors(payload);
    } else {
      if (onOpenSourceRef) {
        const q =
          anchors.find((a) => a.page === sortedPages[0])?.quote ||
          payload.fallbackKeywords[0];
        onOpenSourceRef({ page: sortedPages[0], quote: q });
      }
      dispatchCourseMultiSlideHighlight(payload);
    }
  };
  const effectiveEditing = Boolean(isInlineEditing || isEditing);
  const mode1Doc = document.mode === "objectives_verbatim" ? document : null;
  const canEditMode1Structure = Boolean(
    effectiveEditing && onChangeDocument && mode1Doc
  );

  const [hideRecallAnswers, setHideRecallAnswers] = useState(false);
  const [part2Expanded, setPart2Expanded] = useState(false);
  const [collapsedObjectives, setCollapsedObjectives] = useState<
    Record<number, boolean>
  >({});
  const [collapsedBlocks, setCollapsedBlocks] = useState<
    Record<string, boolean>
  >({});

  const hasRecallCards = useMemo(() => {
    // Mode 1 n'expose plus le basculeur Q/R "Mode révision active" (remplacé par context_recall)
    if (document.mode === "objectives_verbatim") return false;
    const inObjectives = document.objectives.some((o) =>
      o.blocks.some((b) => b.role === "active_recall")
    );
    if (inObjectives) return true;
    return document.outsideObjectiveBlocks.some(
      (b) => b.role === "active_recall"
    );
  }, [document]);

  const allObjectivesCollapsed = useMemo(
    () =>
      document.objectives.length > 0 &&
      document.objectives.every((o) => collapsedObjectives[o.objectiveNumber]),
    [document.objectives, collapsedObjectives]
  );

  const toggleAllObjectives = () => {
    if (allObjectivesCollapsed) {
      setCollapsedObjectives({});
    } else {
      const next: Record<number, boolean> = {};
      for (const o of document.objectives) next[o.objectiveNumber] = true;
      setCollapsedObjectives(next);
    }
  };

  const incidenceChartItems = useMemo<IncidenceDatum[]>(() => {
    if (
      document.mode !== "drive_objective_strategy" ||
      document.examForensics.status !== "matched"
    ) {
      return [];
    }
    const items: IncidenceDatum[] = document.examForensics.objectiveHits.map(
      (hit) => {
        const obj = document.objectives.find(
          (o) => o.objectiveNumber === hit.objectiveNumber
        );
        const title = obj
          ? `Obj. ${hit.objectiveNumber} · ${stripRichInlineMarkers(obj.verbatimTitle)}`
          : `Objectif ${hit.objectiveNumber}`;
        return { label: title, count: hit.exactMatches, isOutside: false };
      }
    );
    for (const outHit of document.examForensics.outsideObjectiveHits) {
      items.push({
        label: `Hors-obj. · ${outHit.courseSectionLabel}`,
        count: outHit.exactMatches,
        isOutside: true,
      });
    }
    return items;
  }, [document]);

  return (
    <div
      data-rem-document-renderer="true"
      className={`objectives-verbatim-prose font-sans ${className}`}
    >
      {/* Bandeau discret de discipline, auteurs, Outliner et bascule Mode révision active */}
      {(document.authors.length > 0 || hasRecallCards || document.objectives.length > 1) && (
        <div
          data-summary-meta-banner="true"
          contentEditable={false}
          className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-border/80 pb-4"
        >
          <div className="text-[13px] text-muted-foreground">
            {document.authors.length > 0
              ? `${document.authors.join(" · ")} — ${document.discipline}`
              : document.discipline}
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {document.objectives.length > 1 && (
              <button
                type="button"
                data-ui-only="true"
                onClick={toggleAllObjectives}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-muted-foreground hover:border-primary/50 hover:text-foreground transition-colors cursor-pointer"
              >
                {allObjectivesCollapsed ? (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Tout déplier</span>
                  </>
                ) : (
                  <>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Tout replier</span>
                  </>
                )}
              </button>
            )}

            {hasRecallCards && !effectiveEditing && (
              <button
                type="button"
                data-ui-only="true"
                onClick={() => setHideRecallAnswers((v) => !v)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground hover:border-primary/50 hover:text-primary transition-colors cursor-pointer"
              >
                {hideRecallAnswers ? (
                  <>
                    <Eye className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <span>Afficher les réponses</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Mode révision active</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          PARTIE I (MODE 2) : AUDIT RÉEL DES ANNALES SUR 100 % DU COURS
         ===================================================================== */}
      {document.mode === "drive_objective_strategy" &&
        document.examForensics.status === "matched" && (
          <section id="sec-audit-reel-des-annales" className="scroll-mt-24 mb-10">
            <ChapterDividerHeading
              roman="I"
              title="Audit réel des annales"
              meta={`${document.examForensics.matchedQuestionsCount} question${
                document.examForensics.matchedQuestionsCount > 1 ? "s" : ""
              } · ${document.examForensics.inObjectivesCount} obj. · ${
                document.examForensics.outsideObjectivesCount
              } hors-obj.`}
            />

            {/* Formats détectés */}
            <div
              data-ui-only="true"
              contentEditable={false}
              className="mb-4 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground select-none"
            >
              <span className="font-medium text-foreground/80">
                Formats identifiés :
              </span>
              {document.examForensics.detectedFormats.map((fmt) => (
                <span
                  key={fmt}
                  className="rounded-md border border-border bg-secondary/60 px-2 py-0.5 text-[11.5px] font-medium text-foreground/85"
                >
                  {FORMAT_LABELS[fmt]}
                </span>
              ))}
            </div>

            {/* Graphique d'incidence éditorial (Diagram-Design) */}
            <ExamIncidenceDiagram
              items={incidenceChartItems}
              totalQuestions={document.examForensics.matchedQuestionsCount}
            />

            {/* Tableau détaillé des références & distracteurs vérifiés */}
            <div className="my-5 overflow-x-auto rounded-xl border border-border bg-card">
              <table className="w-full border-collapse text-left text-[13.5px]">
                <thead className="border-b border-border bg-secondary/75 text-foreground">
                  <tr>
                    <th className="border-r border-border/60 px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.04em]">
                      Périmètre du cours
                    </th>
                    <th className="border-r border-border/60 px-3.5 py-3 text-[11.5px] font-semibold uppercase tracking-[0.04em]">
                      Hits
                    </th>
                    <th className="border-r border-border/60 px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.04em]">
                      Références exactes
                    </th>
                    <th className="px-4 py-3 text-[11.5px] font-semibold uppercase tracking-[0.04em]">
                      Angles testés &amp; distracteurs réels
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {document.examForensics.objectiveHits.map((hit) => {
                    const obj = document.objectives.find(
                      (o) => o.objectiveNumber === hit.objectiveNumber
                    );
                    return (
                      <tr
                        key={`obj-${hit.objectiveNumber}`}
                        className="border-b border-border/60 last:border-b-0 even:bg-secondary/25"
                      >
                        <td className="border-r border-border/50 px-4 py-3 align-top font-semibold text-foreground leading-snug">
                          Obj. {hit.objectiveNumber}
                          {obj
                            ? ` — ${stripRichInlineMarkers(obj.verbatimTitle)}`
                            : ""}
                        </td>
                        <td className="border-r border-border/50 px-3.5 py-3 align-top font-mono font-semibold text-foreground tabular-nums">
                          {hit.exactMatches}
                        </td>
                        <td className="border-r border-border/50 px-4 py-3 align-top font-mono text-[12px] text-muted-foreground leading-relaxed">
                          {hit.citedExams.join(", ") || "—"}
                        </td>
                        <td className="px-4 py-3 align-top leading-[1.65] text-foreground/90">
                          {hit.testedAngles.join(" ; ") || "—"}
                          {hit.realDistractors.length > 0 && (
                            <span className="mt-1.5 block text-[12.5px] font-medium text-rose-700 dark:text-rose-300">
                              Distracteurs : {hit.realDistractors.join(" ; ")}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}

                  {document.examForensics.outsideObjectiveHits.map(
                    (outHit, idx) => (
                      <tr
                        key={`out-${idx}`}
                        className="border-b border-border/60 last:border-b-0 bg-amber-500/[0.045]"
                      >
                        <td className="border-r border-border/50 px-4 py-3 align-top font-semibold text-foreground leading-snug">
                          <span className="mr-2 inline-block rounded border border-amber-500/30 bg-amber-500/15 px-1.5 py-0.5 text-[10.5px] font-semibold text-amber-800 dark:text-amber-300">
                            Hors-objectifs
                          </span>
                          {outHit.courseSectionLabel}
                        </td>
                        <td className="border-r border-border/50 px-3.5 py-3 align-top font-mono font-semibold text-amber-800 dark:text-amber-300 tabular-nums">
                          {outHit.exactMatches}
                        </td>
                        <td className="border-r border-border/50 px-4 py-3 align-top font-mono text-[12px] text-muted-foreground leading-relaxed">
                          {outHit.citedExams.join(", ")}
                        </td>
                        <td className="px-4 py-3 align-top leading-[1.65] text-foreground/90">
                          {outHit.testedAngles.join(" ; ")}
                          {outHit.realDistractors.length > 0 && (
                            <span className="mt-1.5 block text-[12.5px] font-medium text-rose-700 dark:text-rose-300">
                              Distracteurs : {outHit.realDistractors.join(" ; ")}
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

      {document.mode === "drive_objective_strategy" &&
        document.examForensics.status === "no_matching_questions" && (
          <div className="mb-8 rounded-xl border border-border bg-secondary/40 px-5 py-3.5 text-[13.5px] leading-relaxed text-foreground/90">
            <p className="m-0">
              <strong className="font-semibold text-foreground">
                Audit d&apos;annales — Aucune correspondance réelle :
              </strong>{" "}
              {document.examForensics.reason} (
              {document.examForensics.scannedFiles.join(", ")}). Aucune
              statistique n&apos;a été inventée.
            </p>
          </div>
        )}

      {/* =====================================================================
          PARTIE II (CORPS DU COURS) : OBJECTIFS PÉDAGOGIQUES
          Niveau 2 = Couleur 1 (primary) · Niveau 3 = Couleur 2 (teal) + décalage
         ===================================================================== */}
      {document.mode === "drive_objective_strategy" && (
        <ChapterDividerHeading
          roman="II"
          title="Développement par objectifs du cours"
          meta={`${document.objectives.length} objectif${
            document.objectives.length > 1 ? "s" : ""
          }`}
        />
      )}

      {document.objectives.map((obj, oIdx) => {
        const cleanTitle = stripRichInlineMarkers(obj.verbatimTitle);
        const headingText = `Objectif ${obj.objectiveNumber} : ${cleanTitle}`;
        const anchorId = `sec-${slugifyRemHeading(headingText)}`;
        const mappedBadge = formatSourceRefs(
          obj.mappedRefs,
          document.sourceUnitLabel
        );
        const isObjCollapsed = Boolean(collapsedObjectives[obj.objectiveNumber]);
        const mode1Scope =
          "cognitiveScope" in obj
            ? COGNITIVE_SCOPE_LABELS[obj.cognitiveScope]
            : null;
        const mode2Hits = "examHitsCount" in obj ? obj.examHitsCount : 0;

        let notionalCounter = 0;

        return (
          <section key={obj.objectiveNumber} className="mb-11 last:mb-6">
            {/* Titre Niveau 2 : Couleur 1 (text-primary), chevron pliable Outliner + grande échelle */}
            <h2
              id={anchorId}
              className="scroll-mt-24 mt-10 first:mt-3 mb-5 flex flex-wrap items-baseline justify-between gap-3 border-b border-border pb-3 font-display text-[19px] sm:text-[21px] font-bold tracking-tight text-primary leading-snug [text-wrap:balance]"
            >
              <span className="flex flex-wrap items-baseline gap-2.5 min-w-0">
                <button
                  type="button"
                  data-ui-only="true"
                  contentEditable={false}
                  onClick={() =>
                    setCollapsedObjectives((prev) => ({
                      ...prev,
                      [obj.objectiveNumber]: !prev[obj.objectiveNumber],
                    }))
                  }
                  aria-expanded={!isObjCollapsed}
                  aria-label={isObjCollapsed ? "Déplier l'objectif" : "Replier l'objectif"}
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-primary/75 hover:bg-primary/10 hover:text-primary transition-colors cursor-pointer print:hidden"
                >
                  {isObjCollapsed ? (
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
                <span
                  data-ui-only="true"
                  contentEditable={false}
                  className="shrink-0 font-mono text-[13px] font-bold text-primary/75 tabular-nums select-none"
                >
                  {String(obj.objectiveNumber).padStart(2, "0")}.
                </span>
                <span className="min-w-0">
                  <EditableRichField
                    as="span"
                    value={obj.verbatimTitle}
                    fieldPath={`obj:${oIdx}.title`}
                    isEditing={effectiveEditing}
                    onFieldCommit={onFieldCommit}
                  />
                </span>
                {mode1Scope && (
                  <span
                    data-ui-only="true"
                    contentEditable={false}
                    className="rounded-md border border-border bg-secondary/70 px-2 py-0.5 font-sans text-[11px] font-medium text-muted-foreground select-none"
                  >
                    {mode1Scope}
                  </span>
                )}
                {mode2Hits > 0 && (
                  <span
                    data-ui-only="true"
                    contentEditable={false}
                    className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 font-sans text-[11px] font-semibold text-amber-800 dark:text-amber-300 select-none"
                  >
                    <BookmarkCheck className="h-3 w-3" aria-hidden="true" />
                    Tombé {mode2Hits}×
                  </span>
                )}
              </span>
              <span className="flex items-center gap-2 shrink-0">
                {isObjCollapsed && (
                  <span
                    data-ui-only="true"
                    contentEditable={false}
                    className="font-sans text-[11px] font-normal text-muted-foreground select-none"
                  >
                    {obj.blocks.length} bloc{obj.blocks.length > 1 ? "s" : ""}
                  </span>
                )}
                {mappedBadge && (
                  <button
                    type="button"
                    data-ui-only="true"
                    contentEditable={false}
                    onClick={() => {
                      const objAnchors = obj.blocks.flatMap((b) =>
                        Array.isArray(b.sourceAnchors) ? b.sourceAnchors : []
                      );
                      const objPages = [
                        ...(obj.mappedRefs || []),
                        ...obj.blocks.flatMap((b) => b.sourceRefs || []),
                        ...objAnchors.map((a) => a.page),
                      ];
                      const objKeywords = obj.blocks.flatMap(
                        (b) => b.anchorKeywords || []
                      );
                      triggerPinHighlight(
                        `Obj. ${obj.objectiveNumber} — ${cleanTitle}`,
                        objPages,
                        objAnchors,
                        objKeywords
                      );
                    }}
                    title={`Ouvrir et surligner ${mappedBadge} dans le cours original`}
                    className="shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[11.5px] font-normal text-muted-foreground tabular-nums transition-colors hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring select-none cursor-pointer"
                  >
                    {mappedBadge}
                  </button>
                )}
              </span>
            </h2>

            {/* Contenu de l'objectif décalé visuellement par rapport au titre Niveau 2 */}
            {!isObjCollapsed && (
            <div className="pl-0 sm:pl-5">
              {obj.blocks.map((block, bIdx) => {
                const isStandard =
                  block.role !== "pitfall_or_exception" &&
                  block.role !== "active_recall" &&
                  block.role !== "context_recall";
                if (isStandard) notionalCounter += 1;

                const blockCollapseKey = `${obj.objectiveNumber}:${block.id}`;
                return (
                  <RemBlockView
                    key={block.id}
                    block={block}
                    sectionPrefix={String(obj.objectiveNumber)}
                    blockOrdinal={notionalCounter}
                    blockIndex={bIdx}
                    totalBlocksInObj={obj.blocks.length}
                    fieldBase={`obj:${oIdx}.block:${bIdx}`}
                    unitLabel={document.sourceUnitLabel}
                    hideRecallAnswers={hideRecallAnswers}
                    isInlineEditing={effectiveEditing}
                    canEditStructure={canEditMode1Structure}
                    isCollapsed={Boolean(collapsedBlocks[blockCollapseKey])}
                    onToggleCollapse={() =>
                      setCollapsedBlocks((prev) => ({
                        ...prev,
                        [blockCollapseKey]: !prev[blockCollapseKey],
                      }))
                    }
                    onFieldCommit={onFieldCommit}
                    onOpenSourceRef={onOpenSourceRef}
                    onOpenSourceAnchors={onOpenSourceAnchors}
                    onDeleteBlock={
                      canEditMode1Structure && mode1Doc && onChangeDocument
                        ? () => {
                            const deletedBlockSnapshot = block;
                            const deletedIndex = bIdx;
                            onChangeDocument(
                              (prev) =>
                                deleteBlockFromMode1(prev, obj.objectiveNumber, block.id),
                              `Bloc « ${stripRichInlineMarkers(
                                cleanRemTitlePrefix(block.title, block.role)
                              )} » supprimé`,
                              (curr) => ({
                                ...curr,
                                objectives: curr.objectives.map((o) => {
                                  if (o.objectiveNumber !== obj.objectiveNumber) return o;
                                  if (o.blocks.some((x) => x.id === deletedBlockSnapshot.id)) {
                                    return o;
                                  }
                                  const nextBlocks = [...o.blocks];
                                  const insertAt = Math.min(deletedIndex, nextBlocks.length);
                                  nextBlocks.splice(insertAt, 0, deletedBlockSnapshot);
                                  return { ...o, blocks: nextBlocks };
                                }),
                              })
                            );
                          }
                        : undefined
                    }
                    onMoveBlock={
                      canEditMode1Structure && mode1Doc && onChangeDocument
                        ? (dir) =>
                            onChangeDocument((prev) =>
                              moveBlockInMode1(prev, obj.objectiveNumber, block.id, dir)
                            )
                        : undefined
                    }
                    onAddBullet={
                      canEditMode1Structure && mode1Doc && onChangeDocument
                        ? () =>
                            onChangeDocument((prev) =>
                              addBulletToMode1Block(prev, obj.objectiveNumber, block.id)
                            )
                        : undefined
                    }
                    onDeleteBullet={
                      canEditMode1Structure && mode1Doc && onChangeDocument
                        ? (childIdx) =>
                            onChangeDocument((prev) =>
                              deleteBulletFromMode1Block(
                                prev,
                                obj.objectiveNumber,
                                block.id,
                                childIdx
                              )
                            )
                        : undefined
                    }
                    onAddOutlineItem={
                      canEditMode1Structure && mode1Doc && onChangeDocument
                        ? () =>
                            onChangeDocument((prev) =>
                              addOutlineItemToMode1Block(
                                prev,
                                obj.objectiveNumber,
                                block.id
                              )
                            )
                        : undefined
                    }
                    onDeleteOutlineItem={
                      canEditMode1Structure && mode1Doc && onChangeDocument
                        ? (itemIdx) => {
                            const deletedItemSnapshot = block.outlineItems?.[itemIdx];
                            onChangeDocument(
                              (prev) =>
                                deleteOutlineItemFromMode1Block(
                                  prev,
                                  obj.objectiveNumber,
                                  block.id,
                                  itemIdx
                                ),
                              "Point retiré du plan",
                              deletedItemSnapshot
                                ? (curr) => ({
                                    ...curr,
                                    objectives: curr.objectives.map((o) =>
                                      o.objectiveNumber === obj.objectiveNumber
                                        ? {
                                            ...o,
                                            blocks: o.blocks.map((b) => {
                                              if (b.id !== block.id) return b;
                                              const nextItems = [
                                                ...(b.outlineItems || []),
                                              ];
                                              nextItems.splice(
                                                Math.min(itemIdx, nextItems.length),
                                                0,
                                                deletedItemSnapshot
                                              );
                                              return {
                                                ...b,
                                                outlineItems: nextItems,
                                              };
                                            }),
                                          }
                                        : o
                                    ),
                                  })
                                : undefined
                            );
                          }
                        : undefined
                    }
                  />
                );
              })}

              {canEditMode1Structure && mode1Doc && onChangeDocument && (
                <button
                  type="button"
                  data-ui-only="true"
                  contentEditable={false}
                  onClick={() =>
                    onChangeDocument((prev) =>
                      addNewBlockToMode1Objective(prev, obj.objectiveNumber)
                    )
                  }
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-dashed border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:border-primary/50 hover:text-primary transition-colors cursor-pointer print:hidden"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ajouter un bloc dans l&apos;objectif {obj.objectiveNumber}</span>
                </button>
              )}
            </div>
            )}
          </section>
        );
      })}

      {/* =====================================================================
          POINTS HORS-OBJECTIFS TOMBÉS AUX ANNALES (MODE 2)
         ===================================================================== */}
      {document.mode === "drive_objective_strategy" &&
        document.outsideObjectiveBlocks.length > 0 && (
          <section id="sec-points-hors-objectifs" className="scroll-mt-24 mb-11">
            <h2 className="mt-10 mb-5 flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3 font-display text-[19px] sm:text-[21px] font-bold tracking-tight text-primary leading-snug [text-wrap:balance]">
              <span className="flex flex-wrap items-center gap-2.5">
                <span>Points hors-objectifs tombés aux annales</span>
                <span
                  data-ui-only="true"
                  contentEditable={false}
                  className="rounded-md border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 font-sans text-[11px] font-semibold text-amber-800 dark:text-amber-300 select-none"
                >
                  Hors-objectifs
                </span>
              </span>
            </h2>

            <div className="pl-0 sm:pl-5">
              {document.outsideObjectiveBlocks.map((block, bIdx) => {
                const outCollapseKey = `out:${block.id}`;
                return (
                  <RemBlockView
                    key={block.id}
                    block={block}
                    sectionPrefix="HO"
                    blockOrdinal={bIdx + 1}
                    blockIndex={bIdx}
                    totalBlocksInObj={document.outsideObjectiveBlocks.length}
                    fieldBase={`out:${bIdx}`}
                    unitLabel={document.sourceUnitLabel}
                    hideRecallAnswers={hideRecallAnswers}
                    isInlineEditing={effectiveEditing}
                    isCollapsed={Boolean(collapsedBlocks[outCollapseKey])}
                    onToggleCollapse={() =>
                      setCollapsedBlocks((prev) => ({
                        ...prev,
                        [outCollapseKey]: !prev[outCollapseKey],
                      }))
                    }
                    onFieldCommit={onFieldCommit}
                    onOpenSourceRef={onOpenSourceRef}
                    onOpenSourceAnchors={onOpenSourceAnchors}
                  />
                );
              })}
            </div>
          </section>
        )}

      {/* =====================================================================
          NUANCES & EXCEPTIONS DU COURS (MODE 1 UNIQUEMENT)
         ===================================================================== */}
      {document.mode === "objectives_verbatim" &&
        document.courseNuances.length > 0 && (
          <section id="sec-nuances-et-exceptions" className="scroll-mt-24 mt-11">
            <h2 className="mb-5 border-b border-border pb-3 font-display text-[19px] sm:text-[21px] font-bold tracking-tight text-primary leading-snug [text-wrap:balance]">
              Nuances &amp; exceptions du cours
            </h2>

            {document.courseNuances.map((nuance, idx) => (
              <ConfrontationTrapCard
                key={idx}
                title={nuance.title}
                falseBelief={nuance.falseBelief}
                verifiedTruth={nuance.verifiedTruth}
                falseLabel="Confusion à éviter"
                trueLabel="Précision du cours"
                refBadge={formatSourceRefs(
                  nuance.sourceRefs,
                  document.sourceUnitLabel
                )}
                fieldPrefix={`nuance:${idx}`}
                isInlineEditing={effectiveEditing}
                onFieldCommit={onFieldCommit}
                onDelete={
                  canEditMode1Structure && mode1Doc && onChangeDocument
                    ? () => {
                        const deletedNuance = nuance;
                        const deletedIdx = idx;
                        onChangeDocument(
                          (prev) => deleteNuanceFromMode1(prev, deletedIdx),
                          `Nuance « ${stripRichInlineMarkers(
                            cleanRemTitlePrefix(nuance.title, "pitfall_or_exception")
                          )} » supprimée`,
                          (curr) => {
                            const nextNuances = [...curr.courseNuances];
                            const insertAt = Math.min(deletedIdx, nextNuances.length);
                            nextNuances.splice(insertAt, 0, deletedNuance);
                            return { ...curr, courseNuances: nextNuances };
                          }
                        );
                      }
                    : undefined
                }
              />
            ))}
          </section>
        )}

      {/* =====================================================================
          PARTIE 2 (MODE 1 v3.1) : AU-DELÀ DES DIAPOSITIVES (PLIABLE PAR DÉFAUT)
         ===================================================================== */}
      {document.mode === "objectives_verbatim" &&
        Array.isArray(document.beyondSlidesInsights) &&
        document.beyondSlidesInsights.length > 0 && (() => {
          const insights = document.beyondSlidesInsights;
          const isPart2Visible = effectiveEditing || part2Expanded;
          return (
            <section
              id="sec-au-dela-des-diapositives"
              data-summary-block="beyond-slides-section"
              className="scroll-mt-24 mt-12 rounded-2xl border border-border bg-secondary/25 p-4 sm:p-5"
            >
              <button
                type="button"
                data-ui-only="true"
                contentEditable={false}
                aria-expanded={isPart2Visible}
                onClick={() => setPart2Expanded((v) => !v)}
                className="flex w-full items-center justify-between gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
                    <Compass className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="m-0 font-display text-[17px] sm:text-[18px] font-bold tracking-tight text-foreground leading-snug">
                      Au-delà des diapositives
                    </h2>
                    <p className="m-0 mt-0.5 text-[12.5px] text-muted-foreground leading-snug">
                      Ce que le cours n&apos;explicite pas · mécanismes implicites, pièges cachés et passerelles
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="rounded-md border border-border bg-card px-2 py-0.5 font-mono text-[11px] font-semibold text-foreground tabular-nums">
                    {insights.length} éclairage{insights.length > 1 ? "s" : ""}
                  </span>
                  {isPart2Visible ? (
                    <ChevronDown className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  )}
                </div>
              </button>

              {isPart2Visible && (
                <div className="mt-5 space-y-4">
                  {insights.map((ins, idx) => {
                    const catMeta =
                      INSIGHT_CATEGORY_META[ins.category] ||
                      INSIGHT_CATEGORY_META.implicit_mechanism;
                    const refBadge = formatSourceRefs(
                      ins.sourceRefs,
                      document.sourceUnitLabel
                    );
                    const primaryPage = ins.sourceRefs?.[0];

                    return (
                      <article
                        key={ins.id}
                        data-summary-block="beyond-slides-card"
                        className="rounded-xl border border-border bg-card px-4 py-4 sm:px-5"
                      >
                        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              data-ui-only="true"
                              contentEditable={false}
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold select-none ${catMeta.badgeClass}`}
                            >
                              {catMeta.label}
                            </span>
                            {ins.relatedObjectiveNumbers.length > 0 && (
                              <span
                                data-ui-only="true"
                                contentEditable={false}
                                className="font-mono text-[11px] text-muted-foreground tabular-nums select-none"
                              >
                                Obj. {ins.relatedObjectiveNumbers.join(", ")}
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {refBadge &&
                              (typeof primaryPage === "number" &&
                              primaryPage >= 1 ? (
                                <button
                                  type="button"
                                  data-ui-only="true"
                                  contentEditable={false}
                                  onClick={() =>
                                    triggerPinHighlight(
                                      stripRichInlineMarkers(ins.title),
                                      ins.sourceRefs,
                                      [],
                                      [stripRichInlineMarkers(ins.title)]
                                    )
                                  }
                                  title={`Ouvrir et surligner ${refBadge} dans le cours original`}
                                  className="rounded-md px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground tabular-nums transition-colors hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
                                >
                                  {refBadge}
                                </button>
                              ) : (
                                <span
                                  data-ui-only="true"
                                  contentEditable={false}
                                  className="font-mono text-[11px] text-muted-foreground tabular-nums select-none"
                                >
                                  {refBadge}
                                </span>
                              ))}

                            {canEditMode1Structure && mode1Doc && onChangeDocument && (
                              <button
                                type="button"
                                data-ui-only="true"
                                contentEditable={false}
                                onClick={() => {
                                  const deletedInsight = ins;
                                  const deletedIdx = idx;
                                  onChangeDocument(
                                    (prev) => deleteInsightFromMode1(prev, ins.id),
                                    `Éclairage « ${stripRichInlineMarkers(ins.title)} » supprimé`,
                                    (curr) => {
                                      const existing = curr.beyondSlidesInsights || [];
                                      if (existing.some((x) => x.id === deletedInsight.id)) {
                                        return curr;
                                      }
                                      const nextList = [...existing];
                                      nextList.splice(
                                        Math.min(deletedIdx, nextList.length),
                                        0,
                                        deletedInsight
                                      );
                                      return {
                                        ...curr,
                                        beyondSlidesInsights: nextList,
                                      };
                                    }
                                  );
                                }}
                                title="Supprimer cet éclairage"
                                aria-label="Supprimer cet éclairage"
                                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer print:hidden"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>

                        <EditableRichField
                          as="h3"
                          value={ins.title}
                          fieldPath={`insight:${idx}.title`}
                          isEditing={effectiveEditing}
                          onFieldCommit={onFieldCommit}
                          className="m-0 mb-2 font-display text-[15.5px] font-semibold text-foreground leading-snug [text-wrap:balance]"
                        />

                        <EditableRichField
                          as="p"
                          value={ins.whyItMatters}
                          fieldPath={`insight:${idx}.whyItMatters`}
                          isEditing={effectiveEditing}
                          onFieldCommit={onFieldCommit}
                          className="m-0 max-w-[68ch] text-[14.5px] leading-[1.78] text-foreground/90"
                        />

                        {(ins.practicalTakeaway || effectiveEditing) && (
                          <div className="mt-3 rounded-lg border border-border/80 bg-secondary/45 px-3.5 py-2.5 text-[13.5px] leading-[1.68] text-foreground">
                            <span
                              data-ui-only="true"
                              contentEditable={false}
                              className="mr-1.5 font-semibold text-primary select-none"
                            >
                              À retenir :
                            </span>
                            <EditableRichField
                              as="span"
                              value={ins.practicalTakeaway || ""}
                              fieldPath={`insight:${idx}.practicalTakeaway`}
                              isEditing={effectiveEditing}
                              onFieldCommit={onFieldCommit}
                            />
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })()}

      {/* =====================================================================
          PARTIE III & IV (MODE 2) : ARSENAL JOUR J (MATRICE + PIÈGES + DÉMARCHE)
         ===================================================================== */}
      {document.mode === "drive_objective_strategy" && (
        <>
          {(document.confrontationMatrix ||
            document.strategicTraps.length > 0) && (
            <ChapterDividerHeading
              roman="III"
              title="Confrontation & pièges stratégiques"
              meta={`${document.strategicTraps.length} piège${
                document.strategicTraps.length > 1 ? "s" : ""
              } vérifié${document.strategicTraps.length > 1 ? "s" : ""}`}
            />
          )}

          {document.confrontationMatrix && (
            <section
              id="sec-matrice-de-confrontation"
              className="scroll-mt-24 mt-6 mb-10"
            >
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 border-b border-border/80 pb-2.5">
                <h2 className="m-0 font-display text-[18px] sm:text-[19px] font-bold tracking-tight text-teal-800 dark:text-teal-300 leading-snug [text-wrap:balance]">
                  <EditableRichField
                    as="span"
                    value={document.confrontationMatrix.title}
                    fieldPath="matrix.title"
                    isEditing={effectiveEditing}
                    onFieldCommit={onFieldCommit}
                  />
                </h2>
                <span
                  data-ui-only="true"
                  contentEditable={false}
                  className="font-mono text-[11px] text-muted-foreground tabular-nums select-none"
                >
                  {formatSourceRefs(
                    document.confrontationMatrix.sourceRefs,
                    document.sourceUnitLabel
                  )}
                </span>
              </div>

              <div className="overflow-x-auto rounded-xl border border-border bg-card">
                <table className="w-full border-collapse text-left text-[14px]">
                  <thead className="border-b border-border bg-secondary/75 text-foreground">
                    <tr>
                      <th className="border-r border-border/60 px-4 py-3 text-[12px] font-semibold uppercase tracking-[0.04em]">
                        {document.confrontationMatrix.criteriaColumnLabel}
                      </th>
                      {document.confrontationMatrix.comparedEntities.map(
                        (entity, idx) => (
                          <th
                            key={idx}
                            className="border-r border-border/60 last:border-r-0 px-4 py-3 text-[12px] font-semibold uppercase tracking-[0.04em]"
                          >
                            {entity}
                          </th>
                        )
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {document.confrontationMatrix.rows.map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        className="border-b border-border/60 last:border-b-0 even:bg-secondary/25"
                      >
                        <td className="border-r border-border/50 px-4 py-3 align-top font-semibold text-foreground leading-[1.6]">
                          <EditableRichField
                            as="span"
                            value={row.criterion}
                            fieldPath={`matrix.row:${rIdx}.criterion`}
                            isEditing={effectiveEditing}
                            onFieldCommit={onFieldCommit}
                          />
                        </td>
                        {row.values.map((val, cIdx) => (
                          <td
                            key={cIdx}
                            className="border-r border-border/50 last:border-r-0 px-4 py-3 align-top leading-[1.6] text-foreground/90"
                          >
                            <EditableRichField
                              as="span"
                              value={val}
                              fieldPath={`matrix.row:${rIdx}.val:${cIdx}`}
                              isEditing={effectiveEditing}
                              onFieldCommit={onFieldCommit}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {document.strategicTraps.length > 0 && (
            <section id="sec-pieges-strategiques" className="scroll-mt-24 mt-8">
              <h2 className="mb-5 border-b border-border/80 pb-2.5 font-display text-[18px] sm:text-[19px] font-bold tracking-tight text-primary leading-snug [text-wrap:balance]">
                Pièges stratégiques à verrouiller
              </h2>

              {document.strategicTraps.map((trap, idx) => (
                <ConfrontationTrapCard
                  key={idx}
                  title={trap.title}
                  falseBelief={trap.falseBelief}
                  verifiedTruth={trap.verifiedTruth}
                  falseLabel="Piège à écarter"
                  trueLabel="Vérité du cours"
                  refBadge={formatSourceRefs(
                    trap.sourceRefs,
                    document.sourceUnitLabel
                  )}
                  citedExamRef={trap.citedExamRef}
                  formatAlert={trap.formatAlert}
                  fieldPrefix={`trap:${idx}`}
                  isInlineEditing={effectiveEditing}
                  onFieldCommit={onFieldCommit}
                />
              ))}
            </section>
          )}

          {/* PARTIE IV — DÉMARCHE OPÉRATIONNELLE EN EXAMEN (SCHÉMA + PROTOCOLE VERTICAL CONNECTÉ) */}
          <section
            id="sec-demarche-operationnelle"
            className="scroll-mt-24 mt-12 mb-4"
          >
            <ChapterDividerHeading
              roman="IV"
              title={`PARTIE IV — ${stripRichInlineMarkers(document.operationalPlaybook.title)}`}
              meta={document.operationalPlaybook.targetFormat}
            />

            {/* Vue synoptique en rail horizontal (Diagram-Design type-steps) */}
            <PlaybookStepsRailDiagram
              title={document.operationalPlaybook.title}
              steps={document.operationalPlaybook.steps}
            />

            {/* Protocole détaillé à médaillons reliés par de vraies flèches vectorielles lisibles */}
            <ol className="mt-6 list-none p-0 m-0 space-y-0">
              {document.operationalPlaybook.steps.map((step, sIdx) => {
                const refBadge = formatSourceRefs(
                  step.sourceRefs,
                  document.sourceUnitLabel
                );
                const isLast =
                  sIdx === document.operationalPlaybook.steps.length - 1;
                const isDecisive =
                  sIdx ===
                  Math.min(
                    document.operationalPlaybook.steps.length - 1,
                    Math.floor(document.operationalPlaybook.steps.length / 2)
                  );

                return (
                  <li
                    key={step.stepNumber}
                    className="grid grid-cols-[34px_minmax(0,1fr)] sm:grid-cols-[44px_minmax(0,1fr)] gap-3 sm:gap-4"
                  >
                    {/* Colonne gauche : médaillon numéroté + flèche verticale vectorielle franche */}
                    <div
                      data-ui-only="true"
                      contentEditable={false}
                      className="flex flex-col items-center select-none"
                    >
                      <span
                        className={`flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-full border font-mono text-[12px] font-bold tabular-nums ${
                          isDecisive
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border bg-card text-foreground"
                        }`}
                      >
                        {String(step.stepNumber).padStart(2, "0")}
                      </span>
                      {!isLast && (
                        <div className="my-1 flex flex-1 flex-col items-center">
                          <svg
                            width="14"
                            height="100%"
                            viewBox="0 0 14 36"
                            preserveAspectRatio="none"
                            aria-hidden="true"
                            className="min-h-[28px] w-3.5 text-muted-foreground/80"
                          >
                            <line
                              x1="7"
                              y1="0"
                              x2="7"
                              y2="28"
                              stroke="currentColor"
                              strokeWidth="1.75"
                            />
                            <polygon points="2 26, 7 35, 12 26" fill="currentColor" />
                          </svg>
                        </div>
                      )}
                    </div>

                    {/* Carte réflexe aérée (zéro boîte verte, bordure 1px, hiérarchie nette) */}
                    <div
                      data-summary-block="step-box"
                      className={`mb-4 rounded-xl border bg-card px-4 py-4 sm:px-5 ${
                        isDecisive
                          ? "border-primary/40 bg-primary/[0.025]"
                          : "border-border"
                      }`}
                    >
                      <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="m-0 font-display text-[15.5px] font-semibold text-foreground leading-snug">
                          <EditableRichField
                            as="span"
                            value={step.action}
                            fieldPath={`step:${sIdx}.action`}
                            isEditing={effectiveEditing}
                            onFieldCommit={onFieldCommit}
                          />
                        </h3>
                        {refBadge && (
                          <span
                            data-ui-only="true"
                            contentEditable={false}
                            className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums select-none"
                          >
                            {refBadge}
                          </span>
                        )}
                      </div>

                      <EditableRichField
                        as="p"
                        value={step.reflexDetail}
                        fieldPath={`step:${sIdx}.reflexDetail`}
                        isEditing={effectiveEditing}
                        onFieldCommit={onFieldCommit}
                        className="m-0 max-w-[64ch] text-[14.5px] leading-[1.78] text-foreground/90"
                      />
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        </>
      )}
    </div>
  );
};

export default RemDocumentRenderer;
