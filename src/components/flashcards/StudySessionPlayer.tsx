// src/components/flashcards/StudySessionPlayer.tsx
import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  Eye,
  SkipForward,
  Trash2,
  Undo2,
  Edit3,
  BookOpen,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Plus,
  Check,
  X,
  ChevronDown,
  Save,
  ArrowLeft,
  Volume2,
  VolumeX,
  MoreHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  useMobileFocusChrome,
  useMobileMorphDock,
} from "@/contexts/MobileChromeContext";
import { triggerHaptic } from "@/lib/mobileMotion";
import { cn } from "@/lib/utils";
import { previewRatings, scheduleReview, type SrsRating } from "@/lib/flashcards/fsrs";
import { resolveInherentRigor } from "@/lib/flashcards/adaptiveRigor";
import {
  advanceMasteryLoop,
  createMasteryLoopState,
  getMasteryProgress,
  removeCardFromMasteryLoop,
  skipInMasteryLoop,
  type MasteryLoopState,
} from "@/lib/flashcards/masteryLoop";
import { createManualFlashcard } from "@/lib/flashcards/remParser";
import type { RemFlashcardV3, RemListItem } from "@/lib/flashcards/types";
import type { StudySessionMode } from "@/lib/flashcards/sessionBuilder";
import { recordStudyAction } from "@/hooks/useGamification";
import {
  isDragonSoundEnabled,
  playDragonSound,
  setDragonSoundEnabled,
} from "@/lib/dragonAudio";
import {
  ClozePrompt,
  ClozeReveal,
  KIND_LABELS,
  RemBreadcrumb,
  parseStructuredVerso,
} from "./CardRenderers";
import {
  CausalChainPlayer,
  ClozeTypePlayer,
  MicroCasePlayer,
  TokenBuilderPlayer,
  TriageBinaryPlayer,
  VersusMatchPlayer,
  type InteractiveOutcome,
} from "./InteractiveCardModalities";
import {
  ClueLadderPlayer,
  MatchPairsPlayer,
  SpotTheErrorPlayer,
} from "./GamifiedCardModalities";
import { CourseSourceHighlightSheet } from "./CourseSourceHighlightSheet";
import {
  useOptionalCourseViewer,
  useSyncCourseSource,
} from "@/contexts/CourseViewerContext";
import { isCourseUuid } from "@/lib/pdf/courseSourceRef";

export interface SessionSummaryResult {
  results: Record<SrsRating, number>;
  startedAt: number;
  finishedAt: number;
  mode: StudySessionMode;
  uniqueReviewed: number;
  failedCardIds: string[];
}

interface UndoSnapshot {
  loop: MasteryLoopState;
  previousCard: RemFlashcardV3;
  combo: number;
}

const RATING_BUTTONS: Array<{
  rating: SrsRating;
  gamificationRating: "again" | "hard" | "good" | "easy";
  label: string;
  key: string;
  tone: string;
}> = [
  {
    rating: 1,
    gamificationRating: "again",
    label: "À revoir",
    key: "1",
    tone: "hover:border-destructive hover:bg-destructive/10",
  },
  {
    rating: 2,
    gamificationRating: "hard",
    label: "Difficile",
    key: "2",
    tone: "hover:border-amber-500 hover:bg-amber-500/10",
  },
  {
    rating: 3,
    gamificationRating: "good",
    label: "Correct",
    key: "3",
    tone: "hover:border-primary hover:bg-primary/10",
  },
  {
    rating: 4,
    gamificationRating: "easy",
    label: "Facile",
    key: "4",
    tone: "hover:border-emerald-500 hover:bg-emerald-500/10",
  },
];

export function computeFlashcardSessionProgress(
  initialCount: number,
  currentIdsLength: number,
  currentIndex: number
): {
  baseTotal: number;
  basePosition: number;
  requeuedTotal: number;
  requeuePosition: number;
  inRequeuePhase: boolean;
  progressRatio: number;
} {
  const safeBase = Math.max(1, initialCount);
  const requeuedTotal = Math.max(0, currentIdsLength - safeBase);
  const inRequeuePhase = currentIndex >= safeBase && requeuedTotal > 0;
  const basePosition = Math.min(safeBase, currentIndex + 1);
  const requeuePosition = inRequeuePhase
    ? Math.min(requeuedTotal, currentIndex - safeBase + 1)
    : 0;
  return {
    baseTotal: safeBase,
    basePosition,
    requeuedTotal,
    requeuePosition,
    inRequeuePhase,
    progressRatio: inRequeuePhase
      ? Math.min(1, requeuePosition / Math.max(1, requeuedTotal))
      : Math.min(1, basePosition / safeBase),
  };
}

function hasInteractiveWidget(card: RemFlashcardV3 | null): boolean {
  if (!card?.content.interactive) return false;
  const inter = card.content.interactive;
  if (card.kind === "cloze_type" && inter.clozeType?.blanks?.length) return true;
  if (card.kind === "versus_match" && inter.versusMatch?.traits?.length) return true;
  if (card.kind === "token_builder" && inter.tokenBuilder?.correctTokens?.length) return true;
  if (card.kind === "triage_binary" && Boolean(inter.triageBinary)) return true;
  if (card.kind === "causal_chain" && (inter.causalChain?.steps?.length || 0) >= 3) return true;
  if (card.kind === "micro_case" && inter.microCase?.options?.length === 4) return true;
  if (card.kind === "match_pairs" && (inter.matchPairs?.pairs?.length || 0) >= 3) return true;
  if (card.kind === "spot_the_error" && (inter.spotTheError?.segments?.length || 0) >= 3)
    return true;
  if (card.kind === "clue_ladder" && inter.clueLadder?.clues?.length === 3) return true;
  return false;
}

function serializeItemsForEdit(items: RemListItem[]): string {
  const lines: string[] = [];
  for (const it of items) {
    lines.push(it.text);
    for (const sub of it.subItems || []) {
      lines.push(`  - ${sub}`);
    }
  }
  return lines.join("\n");
}

function parseEditedItems(raw: string): RemListItem[] {
  const items: RemListItem[] = [];
  for (const rawLine of raw.replace(/\r\n?/g, "\n").split("\n")) {
    if (!rawLine.trim()) continue;
    const isSub = /^\s{2,}[-•*]\s+/.test(rawLine);
    if (isSub && items.length > 0) {
      const subText = rawLine.replace(/^\s+[-•*]\s+/, "").trim();
      if (subText) {
        const last = items[items.length - 1];
        last.subItems = [...(last.subItems || []).slice(0, 3), subText];
      }
      continue;
    }
    const clean = rawLine.replace(/^[•\-*\d.)]+\s*/, "").trim();
    if (clean && items.length < 6) {
      items.push({ id: `item-${items.length + 1}`, text: clean });
    }
  }
  return items;
}

interface StudySessionPlayerProps {
  initialIds: string[];
  mode: StudySessionMode;
  cardsById: Map<string, RemFlashcardV3>;
  retention: number;
  onUpdateCard: (updated: RemFlashcardV3) => Promise<void> | void;
  onCreateMicroCard: (card: RemFlashcardV3) => Promise<void> | void;
  onDeleteCard: (card: RemFlashcardV3) => Promise<void> | void;
  onExit: () => void;
  onFinish: (summary: SessionSummaryResult) => void;
}

export const StudySessionPlayer: React.FC<StudySessionPlayerProps> = React.memo(
  ({
    initialIds,
    mode,
    cardsById,
    retention,
    onUpdateCard,
    onCreateMicroCard,
    onDeleteCard,
    onExit,
    onFinish,
  }) => {
    const [loop, setLoop] = useState<MasteryLoopState>(() =>
      createMasteryLoopState(initialIds)
    );
    // Mode Focus mobile : démonte le header global (+50px) et bascule la capsule flottante
    useMobileFocusChrome(true, { hideHeader: true, hideNav: true });
    const [undoStack, setUndoStack] = useState<UndoSnapshot[]>([]);
    const [combo, setCombo] = useState(0);
    const [soundEnabled, setSoundEnabled] = useState<boolean>(() => isDragonSoundEnabled());
    const [isFlipped, setIsFlipped] = useState(false);
    const [interactiveOutcome, setInteractiveOutcome] = useState<InteractiveOutcome | null>(null);
    const [revealedSteps, setRevealedSteps] = useState(0);
    const [courseSheetOpen, setCourseSheetOpen] = useState(false);
    const [missedItemIds, setMissedItemIds] = useState<Set<string>>(new Set());
    const [microCreatedForItem, setMicroCreatedForItem] = useState<Set<string>>(new Set());
    const [confirmDelete, setConfirmDelete] = useState(false);
    const pendingPdfFallbackRef = useRef(false);

    // Édition inline (touche E)
    const [isEditing, setIsEditing] = useState(false);
    const [editFront, setEditFront] = useState("");
    const [editBackSummary, setEditBackSummary] = useState("");
    const [editBackItems, setEditBackItems] = useState("");
    const [editExamTrap, setEditExamTrap] = useState("");

    const currentCardId = loop.queue[0] || null;
    const currentCard = useMemo(
      () => (currentCardId ? cardsById.get(currentCardId) || null : null),
      [cardsById, currentCardId]
    );
    const progress = useMemo(() => getMasteryProgress(loop), [loop]);
    const rigor = useMemo(
      () => (currentCard ? resolveInherentRigor(currentCard.fsrs) : null),
      [currentCard]
    );

    const pdfViewer = useOptionalCourseViewer();
    const hasCanonicalPdfCandidate = Boolean(
      pdfViewer && currentCard && isCourseUuid(currentCard.courseId)
    );
    const syncedCourseRef = useMemo(() => {
      if (!hasCanonicalPdfCandidate || !currentCard) return null;
      return {
        documentId: currentCard.courseId,
        page: currentCard.anchor.sourceRef?.page ?? currentCard.anchor.sourcePage ?? 1,
        quote: currentCard.anchor.sourceRef?.quote || currentCard.anchor.sourceQuote || undefined,
        title: currentCard.lessonTitle,
      };
    }, [hasCanonicalPdfCandidate, currentCard]);

    useSyncCourseSource(syncedCourseRef);

    // Bascule automatique vers le fallback texte surligné si aucun PDF canonique n'existe pour cet UUID
    useEffect(() => {
      if (!pendingPdfFallbackRef.current || !pdfViewer) return;
      if (pdfViewer.isResolving) return;
      if (pdfViewer.activeSource) {
        pendingPdfFallbackRef.current = false;
        return;
      }
      if (
        pdfViewer.isOpen &&
        pdfViewer.activeMeta &&
        !pdfViewer.activeMeta.viewerPdfPath &&
        !pdfViewer.activeMeta.hasOriginalFile &&
        pdfViewer.activeMeta.conversionStatus === "failed"
      ) {
        pendingPdfFallbackRef.current = false;
        pdfViewer.closeViewer();
        setCourseSheetOpen(true);
      }
    }, [pdfViewer]);

    const handleToggleCourseSource = useCallback(() => {
      if (courseSheetOpen) {
        setCourseSheetOpen(false);
        return;
      }
      if (pdfViewer?.isOpen) {
        pendingPdfFallbackRef.current = false;
        pdfViewer.closeViewer();
        return;
      }
      if (hasCanonicalPdfCandidate && pdfViewer && syncedCourseRef) {
        pendingPdfFallbackRef.current = true;
        void pdfViewer.openCourseAt(syncedCourseRef);
        return;
      }
      setCourseSheetOpen(true);
    }, [courseSheetOpen, hasCanonicalPdfCandidate, pdfViewer, syncedCourseRef]);

    const isInteractiveCard = useMemo(() => hasInteractiveWidget(currentCard), [currentCard]);

    const structuredVerso = useMemo(
      () =>
        currentCard
          ? parseStructuredVerso(currentCard.content.backSummary, currentCard.content.backItems)
          : { leadSummary: "", items: [] },
      [currentCard]
    );

    useEffect(() => {
      if (!currentCard && loop.queue.length > 0) {
        const missingId = loop.queue[0];
        const cleaned = removeCardFromMasteryLoop(loop, missingId);
        if (cleaned.queue.length === 0) {
          onFinish({
            results: cleaned.results,
            startedAt: cleaned.startedAt,
            finishedAt: Date.now(),
            mode,
            uniqueReviewed: cleaned.xpAwardedIds.length,
            failedCardIds: cleaned.everFailedIds,
          });
        } else {
          setLoop(cleaned);
        }
      }
    }, [currentCard, loop, mode, onFinish]);

    const loopStepKey = `${currentCardId || ""}::${loop.results[1] + loop.results[2] + loop.results[3] + loop.results[4]}::${loop.queue.length}`;
    useEffect(() => {
      setIsFlipped(false);
      setInteractiveOutcome(null);
      setRevealedSteps(0);
      setIsEditing(false);
      setConfirmDelete(false);
      setMissedItemIds(new Set());
      setMicroCreatedForItem(new Set());
    }, [loopStepKey]);

    const openInlineEditor = useCallback(() => {
      if (!currentCard) return;
      setEditFront(currentCard.content.front);
      setEditBackSummary(currentCard.content.backSummary);
      setEditBackItems(serializeItemsForEdit(currentCard.content.backItems));
      setEditExamTrap(currentCard.content.examTrap || "");
      setIsEditing(true);
    }, [currentCard]);

    const saveInlineEdit = useCallback(async () => {
      if (!currentCard || !editFront.trim() || !editBackSummary.trim()) return;
      const parsedItems = parseEditedItems(editBackItems);

      const updated: RemFlashcardV3 = {
        ...currentCard,
        content: {
          ...currentCard.content,
          front: editFront.trim(),
          backSummary: editBackSummary.trim(),
          backItems: parsedItems,
          examTrap: editExamTrap.trim() || undefined,
        },
        updatedAt: Date.now(),
      };
      await onUpdateCard(updated);
      setIsEditing(false);
    }, [currentCard, editFront, editBackSummary, editBackItems, editExamTrap, onUpdateCard]);

    const isSequentialList =
      currentCard?.kind === "multi_list" && structuredVerso.items.length >= 2;

    const handleRevealAction = useCallback(() => {
      if (!currentCard) return;
      if (!isFlipped) {
        setIsFlipped(true);
        if (isSequentialList) {
          setRevealedSteps(1);
        }
        return;
      }
      if (isSequentialList && revealedSteps < structuredVerso.items.length) {
        setRevealedSteps((s) => Math.min(structuredVerso.items.length, s + 1));
      }
    }, [currentCard, isFlipped, isSequentialList, revealedSteps, structuredVerso.items.length]);

    const handleInteractiveComplete = useCallback(
      (outcome: InteractiveOutcome) => {
        setInteractiveOutcome(outcome);
        setIsFlipped(true);
        if (outcome.allCorrect) {
          const nextCombo = combo + 1;
          setCombo(nextCombo);
          playDragonSound(nextCombo >= 3 ? "combo" : "xp", { comboStep: nextCombo });
        } else {
          setCombo(0);
          playDragonSound("encourage");
        }
      },
      [combo]
    );

    const handleToggleSound = useCallback(() => {
      setSoundEnabled((prev) => {
        const next = !prev;
        setDragonSoundEnabled(next);
        if (next) playDragonSound("tap", { force: true });
        return next;
      });
    }, []);

    const ratingPreview = useMemo(
      () =>
        currentCard
          ? previewRatings(
              currentCard.fsrs,
              Date.now(),
              retention,
              currentCard.fsrs.examDeadlineAt
            )
          : null,
      [currentCard, retention]
    );

    const suggestedRating: SrsRating | null = useMemo(() => {
      if (!interactiveOutcome) return null;
      if (interactiveOutcome.suggestedRating) return interactiveOutcome.suggestedRating;
      if (interactiveOutcome.allCorrect) return 3;
      if (interactiveOutcome.scoreRatio >= 0.5) return 2;
      return 1;
    }, [interactiveOutcome]);

    const handleRate = useCallback(
      async (rating: SrsRating) => {
        if (!currentCard) return;
        const now = Date.now();

        setUndoStack((prev) => [...prev.slice(-14), { loop, previousCard: currentCard, combo }]);

        // Pour les cartes classiques (sans interactiveOutcome), le combo suit la note FSRS-6
        if (!interactiveOutcome) {
          if (rating >= 3) {
            const nextCombo = combo + 1;
            setCombo(nextCombo);
            playDragonSound(nextCombo >= 3 ? "combo" : "xp", { comboStep: nextCombo });
          } else if (rating === 1) {
            setCombo(0);
          }
        } else if (rating === 1) {
          setCombo(0);
        }

        const updatedBackItems =
          missedItemIds.size > 0
            ? currentCard.content.backItems.map((it) =>
                missedItemIds.has(it.id)
                  ? { ...it, missedCount: (it.missedCount || 0) + 1 }
                  : it
              )
            : currentCard.content.backItems;

        const nextFsrs = scheduleReview(currentCard.fsrs, rating, {
          now,
          retention,
          enableFuzz: true,
          examDeadlineAt: currentCard.fsrs.examDeadlineAt,
        });

        const updatedCard: RemFlashcardV3 = {
          ...currentCard,
          content: {
            ...currentCard.content,
            backItems: updatedBackItems,
          },
          fsrs: nextFsrs,
          updatedAt: now,
        };

        await onUpdateCard(updatedCard);

        const step = advanceMasteryLoop(loop, rating);
        if (step.shouldAwardXp) {
          const btnMeta = RATING_BUTTONS.find((b) => b.rating === rating);
          recordStudyAction({
            type: "flashcard_review",
            label: currentCard.lessonTitle,
            subjectKey: currentCard.subject,
            rating: btnMeta?.gamificationRating,
          });
        }

        if (step.isComplete) {
          if (step.nextState.xpAwardedIds.length > 0) {
            recordStudyAction({
              type: "flashcard_session_complete",
              cardsCount: step.nextState.xpAwardedIds.length,
              notifyMilestone: true,
            });
          }
          onFinish({
            results: step.nextState.results,
            startedAt: step.nextState.startedAt,
            finishedAt: Date.now(),
            mode,
            uniqueReviewed: step.nextState.xpAwardedIds.length,
            failedCardIds: step.nextState.everFailedIds,
          });
          return;
        }

        setLoop(step.nextState);
      },
      [currentCard, loop, combo, interactiveOutcome, missedItemIds, retention, onUpdateCard, onFinish, mode]
    );

    const handleUndo = useCallback(async () => {
      const last = undoStack[undoStack.length - 1];
      if (!last) return;
      setUndoStack((prev) => prev.slice(0, -1));
      await onUpdateCard(last.previousCard);
      setLoop(last.loop);
      setCombo(last.combo);
      setIsFlipped(true);
    }, [undoStack, onUpdateCard]);

    const handleSkip = useCallback(() => {
      if (loop.queue.length <= 1) {
        onFinish({
          results: loop.results,
          startedAt: loop.startedAt,
          finishedAt: Date.now(),
          mode,
          uniqueReviewed: loop.xpAwardedIds.length,
          failedCardIds: loop.everFailedIds,
        });
        return;
      }
      setLoop((prev) => skipInMasteryLoop(prev));
    }, [loop, mode, onFinish]);

    const handleCreateMicroCardFromItem = useCallback(
      async (itemId: string, itemText: string) => {
        if (!currentCard || microCreatedForItem.has(itemId)) return;
        setMissedItemIds((prev) => new Set(prev).add(itemId));
        setMicroCreatedForItem((prev) => new Set(prev).add(itemId));

        const conceptAnchor =
          currentCard.anchor.remPath[currentCard.anchor.remPath.length - 1] ||
          currentCard.lessonTitle;
        const micro = createManualFlashcard({
          courseId: currentCard.courseId,
          lessonTitle: currentCard.lessonTitle,
          subject: currentCard.subject,
          nodeName: currentCard.nodeName,
          sectionTitle: currentCard.anchor.sectionTitle,
          kind: "descriptor",
          front: `Concernant « ${conceptAnchor} », quel élément clé manquait à votre rappel ?`,
          backSummary: itemText,
          originMode: "manual",
        });
        await onCreateMicroCard(micro);
      },
      [currentCard, microCreatedForItem, onCreateMicroCard]
    );

    const handleDeleteCurrent = useCallback(async () => {
      if (!currentCard) return;
      const deletedId = currentCard.id;
      await onDeleteCard(currentCard);
      setConfirmDelete(false);
      const nextLoop = removeCardFromMasteryLoop(loop, deletedId);
      if (nextLoop.queue.length === 0) {
        onFinish({
          results: nextLoop.results,
          startedAt: nextLoop.startedAt,
          finishedAt: Date.now(),
          mode,
          uniqueReviewed: nextLoop.xpAwardedIds.length,
          failedCardIds: nextLoop.everFailedIds,
        });
        return;
      }
      setLoop(nextLoop);
    }, [currentCard, loop, mode, onDeleteCard, onFinish]);

    // Raccourcis clavier (ignorés quand un champ de saisie a le focus)
    useEffect(() => {
      const onKeyDown = (e: KeyboardEvent) => {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable)
        ) {
          if (e.key === "Escape" && isEditing) {
            e.preventDefault();
            setIsEditing(false);
          }
          return;
        }

        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
          e.preventDefault();
          void handleUndo();
          return;
        }

        if (isEditing) return;

        if ((e.key === " " || e.key === "Enter") && (!isInteractiveCard || isFlipped)) {
          e.preventDefault();
          handleRevealAction();
        } else if (isFlipped && ["1", "2", "3", "4"].includes(e.key)) {
          e.preventDefault();
          void handleRate(Number(e.key) as SrsRating);
        } else if (e.key.toLowerCase() === "z" && !e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          void handleUndo();
        } else if (e.key.toLowerCase() === "e") {
          e.preventDefault();
          openInlineEditor();
        } else if (e.key.toLowerCase() === "s") {
          e.preventDefault();
          handleToggleCourseSource();
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          handleSkip();
        } else if (e.key === "Escape") {
          if (courseSheetOpen) {
            e.preventDefault();
            setCourseSheetOpen(false);
            return;
          }
          if (pdfViewer?.isOpen) {
            e.preventDefault();
            pdfViewer.closeViewer();
            return;
          }
          e.preventDefault();
          onExit();
        }
      };

      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }, [
      isEditing,
      isFlipped,
      isInteractiveCard,
      handleRevealAction,
      handleRate,
      handleUndo,
      openInlineEditor,
      handleToggleCourseSource,
      handleSkip,
      courseSheetOpen,
      pdfViewer,
      onExit,
    ]);

    const progressPct =
      progress.totalUnique > 0
        ? Math.round((progress.masteredCount / progress.totalUnique) * 100)
        : 0;
    const handleRevealActionRef = useRef(handleRevealAction);
    handleRevealActionRef.current = handleRevealAction;
    const handleRateRef = useRef(handleRate);
    handleRateRef.current = handleRate;

    // Capsule flottante mobile morphing : "Afficher la réponse" -> 4 boutons FSRS-6
    // Rétractée automatiquement en édition inline ou exercice à saisie (100% place clavier)
    const showFlashcardMorphDock =
      Boolean(currentCard) && !isEditing && !(isInteractiveCard && !isFlipped);

    const flashcardMorphDockNode = useMemo(() => {
      if (!showFlashcardMorphDock) return null;
      if (!isFlipped) {
        return (
          <button
            type="button"
            onClick={() => {
              triggerHaptic("medium");
              handleRevealActionRef.current();
            }}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[16px] bg-foreground px-4 text-sm font-semibold text-background transition-transform active:scale-[0.98]"
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
            <span>Afficher la réponse</span>
          </button>
        );
      }

      return (
        <div className="grid w-full grid-cols-4 gap-1.5">
          {RATING_BUTTONS.map((btn) => {
            const isSuggested = suggestedRating === btn.rating;
            return (
              <button
                key={btn.rating}
                type="button"
                onClick={() => {
                  triggerHaptic(btn.rating >= 3 ? "light" : "medium");
                  void handleRateRef.current(btn.rating);
                }}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 rounded-[14px] border bg-background px-1 py-2 text-center transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isSuggested ? "border-primary bg-primary/10" : "border-border/80",
                  btn.tone
                )}
              >
                <span className="text-[11px] font-semibold leading-tight text-foreground">
                  {btn.label}
                </span>
                <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                  {ratingPreview?.[btn.rating] || "—"}
                </span>
              </button>
            );
          })}
        </div>
      );
    }, [showFlashcardMorphDock, isFlipped, suggestedRating, ratingPreview]);

    useMobileMorphDock(flashcardMorphDockNode, progressPct, showFlashcardMorphDock);

    if (!currentCard) return null;

    const sourceOpen = Boolean(courseSheetOpen || pdfViewer?.isOpen);
    const hasMoreSteps =
      isSequentialList && isFlipped && revealedSteps < structuredVerso.items.length;
    const deadlineDate = currentCard.fsrs.examDeadlineAt
      ? new Date(currentCard.fsrs.examDeadlineAt).toLocaleDateString("fr-FR", {
          day: "2-digit",
          month: "short",
        })
      : null;

    return (
      <>
        <div
          className={cn(
            "mx-auto max-w-3xl space-y-5 px-4 sm:px-6 py-5 sm:py-6 pb-20",
            courseSheetOpen && "lg:pr-[470px]"
          )}
        >
        {/* Barre supérieure minimale Flow State */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onExit}
              className="h-9 rounded-xl gap-1.5 px-2.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Quitter</span>
            </Button>
            <Badge variant="secondary" className="font-mono text-[11px] font-medium">
              {mode === "exam_cram" ? "Mode Pré-Examen" : "FSRS-6"}
            </Badge>
            {deadlineDate && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                <Clock className="h-3 w-3" aria-hidden="true" />
                <span>Échéance {deadlineDate}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <div className="mr-1 inline-flex items-center gap-1.5">
              <span className="font-mono text-xs font-semibold tabular-nums text-foreground">
                {progress.masteredCount} / {progress.totalUnique} maîtrisées
              </span>
              {combo >= 2 && (
                <span
                  title="Série de réussites sans faute d'affilée"
                  className="inline-flex items-center rounded-md bg-primary/15 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-primary tabular-nums"
                >
                  ×{combo}
                </span>
              )}
              {progress.remediationCount > 0 && (
                <span
                  title="Cartes notées « À revoir » maintenues en session jusqu'à validation"
                  className="inline-flex items-center rounded-md bg-destructive/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-destructive tabular-nums"
                >
                  {progress.remediationCount} à consolider
                </span>
              )}
            </div>
            <div className="hidden sm:flex items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={handleToggleSound}
                aria-label={soundEnabled ? "Couper les retours sonores" : "Activer les retours sonores"}
                title={soundEnabled ? "Couper le son" : "Activer le son"}
                className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground"
              >
                {soundEnabled ? (
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={undoStack.length === 0}
                onClick={() => void handleUndo()}
                aria-label="Annuler la dernière note (Ctrl+Z)"
                title="Annuler (Ctrl+Z)"
                className="h-8 w-8 rounded-lg"
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant={isEditing ? "secondary" : "ghost"}
                size="icon"
                onClick={isEditing ? () => setIsEditing(false) : openInlineEditor}
                aria-label="Modifier cette carte (E)"
                title="Éditer (E)"
                className="h-8 w-8 rounded-lg"
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
            <Button
              type="button"
              variant={sourceOpen ? "default" : "outline"}
              size="sm"
              aria-pressed={sourceOpen}
              onClick={handleToggleCourseSource}
              aria-label="Voir dans le cours (V ou S)"
              title="Voir dans le cours (V / S)"
              className="h-8 rounded-lg px-2.5 text-xs font-medium gap-1.5"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Voir dans le cours</span>
            </Button>
            <div className="hidden sm:flex items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={handleSkip}
                aria-label="Passer cette carte (Flèche droite)"
                title="Passer (→)"
                className="h-8 w-8 rounded-lg"
              >
                <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
              {confirmDelete ? (
                <div className="flex items-center gap-1 rounded-lg border border-destructive/40 bg-destructive/10 px-2 py-0.5">
                  <button
                    type="button"
                    onClick={() => void handleDeleteCurrent()}
                    className="rounded text-[11px] font-semibold text-destructive hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Supprimer
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    aria-label="Annuler la suppression"
                    className="rounded text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setConfirmDelete(true)}
                  aria-label="Supprimer cette carte"
                  title="Supprimer"
                  className="h-8 w-8 rounded-lg text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              )}
            </div>
            <div className="flex items-center gap-1 sm:hidden">
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Plus d'options de session"
                    className="h-8 w-8 rounded-lg"
                  >
                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48 rounded-xl p-1">
                  <DropdownMenuItem onClick={handleToggleSound} className="rounded-lg text-xs gap-2 py-2">
                    {soundEnabled ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                    <span>{soundEnabled ? "Couper le son" : "Activer le son"}</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={undoStack.length === 0}
                    onClick={() => void handleUndo()}
                    className="rounded-lg text-xs gap-2 py-2"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    <span>Annuler la dernière note</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={openInlineEditor} className="rounded-lg text-xs gap-2 py-2">
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Modifier cette carte</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleSkip} className="rounded-lg text-xs gap-2 py-2">
                    <SkipForward className="h-3.5 w-3.5" />
                    <span>Passer cette carte</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => void handleDeleteCurrent()}
                    className="rounded-lg text-xs gap-2 py-2 text-destructive focus:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Supprimer la carte</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>

        {/* Barre de progression GPU-composited (scaleX) */}
        <div
          role="progressbar"
          aria-valuenow={progress.masteredCount}
          aria-valuemin={0}
          aria-valuemax={Math.max(1, progress.totalUnique)}
          className="h-1.5 w-full overflow-hidden rounded-full bg-secondary"
        >
          <div
            className="h-full w-full origin-left rounded-full bg-primary transition-transform duration-200 ease-out"
            style={{ transform: `scaleX(${progress.pct / 100})` }}
          />
        </div>

        {/* Carte focale principale */}
        <article className="rounded-2xl border border-border/80 bg-card shadow-sm">
          {/* En-tête de contexte Rem */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 px-4 py-3 sm:px-6 sm:py-3.5">
            <RemBreadcrumb path={currentCard.anchor.remPath} />
            <div className="flex items-center gap-2 shrink-0">
              <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-foreground/80">
                {KIND_LABELS[currentCard.kind]}
              </span>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                P{currentCard.importance}
              </span>
            </div>
          </div>

          {isEditing ? (
            /* Éditeur inline (touche E) */
            <div className="space-y-4 p-6">
              <div className="space-y-1.5">
                <label htmlFor="study-edit-front" className="text-xs font-medium text-muted-foreground">
                  Question (Recto)
                </label>
                <Textarea
                  id="study-edit-front"
                  name="editFront"
                  value={editFront}
                  onChange={(e) => setEditFront(e.target.value)}
                  rows={2}
                  className="resize-none rounded-xl text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="study-edit-back" className="text-xs font-medium text-muted-foreground">
                  Réponse directe (Verso)
                </label>
                <Textarea
                  id="study-edit-back"
                  name="editBackSummary"
                  value={editBackSummary}
                  onChange={(e) => setEditBackSummary(e.target.value)}
                  rows={3}
                  className="resize-none rounded-xl text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="study-edit-points" className="text-xs font-medium text-muted-foreground">
                  Points détaillés (1 par ligne ; indentez «   - sous-point » pour les sous-puces)
                </label>
                <Textarea
                  id="study-edit-points"
                  name="editBackItems"
                  value={editBackItems}
                  onChange={(e) => setEditBackItems(e.target.value)}
                  rows={4}
                  className="resize-none rounded-xl text-sm font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="study-edit-trap" className="text-xs font-medium text-muted-foreground">
                  Piège d&apos;examen (optionnel)
                </label>
                <Input
                  id="study-edit-trap"
                  name="editExamTrap"
                  value={editExamTrap}
                  onChange={(e) => setEditExamTrap(e.target.value)}
                  className="rounded-xl text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setIsEditing(false)}
                  className="rounded-xl text-xs"
                >
                  Annuler
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void saveInlineEdit()}
                  className="rounded-xl text-xs gap-1.5"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Enregistrer</span>
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-6 p-4 sm:p-8">
              {/* RECTO */}
              <div className="space-y-4">
                <h2 className="font-display text-lg sm:text-xl font-semibold leading-relaxed text-foreground">
                  {currentCard.kind === "cloze" ? (
                    isFlipped && currentCard.content.clozeTemplate ? (
                      <ClozeReveal template={currentCard.content.clozeTemplate} />
                    ) : (
                      <ClozePrompt text={currentCard.content.front} />
                    )
                  ) : (
                    currentCard.content.front
                  )}
                </h2>

                {/* 6 Modalités interactives actives v4 / v5 (rigueur inhérente FSRS-6) */}
                {currentCard.kind === "cloze_type" && currentCard.content.interactive?.clozeType && (
                  <ClozeTypePlayer
                    key={currentCard.id}
                    payload={currentCard.content.interactive.clozeType}
                    locked={isFlipped}
                    rigor={rigor}
                    onComplete={handleInteractiveComplete}
                  />
                )}

                {currentCard.kind === "versus_match" &&
                  currentCard.content.interactive?.versusMatch && (
                    <VersusMatchPlayer
                      key={currentCard.id}
                      payload={currentCard.content.interactive.versusMatch}
                      locked={isFlipped}
                      onComplete={handleInteractiveComplete}
                    />
                  )}

                {currentCard.kind === "token_builder" &&
                  currentCard.content.interactive?.tokenBuilder && (
                    <TokenBuilderPlayer
                      key={currentCard.id}
                      payload={currentCard.content.interactive.tokenBuilder}
                      locked={isFlipped}
                      onComplete={handleInteractiveComplete}
                    />
                  )}

                {currentCard.kind === "triage_binary" &&
                  currentCard.content.interactive?.triageBinary && (
                    <TriageBinaryPlayer
                      key={currentCard.id}
                      payload={currentCard.content.interactive.triageBinary}
                      locked={isFlipped}
                      onComplete={handleInteractiveComplete}
                    />
                  )}

                {currentCard.kind === "causal_chain" &&
                  currentCard.content.interactive?.causalChain && (
                    <CausalChainPlayer
                      key={currentCard.id}
                      frontTitle=""
                      payload={currentCard.content.interactive.causalChain}
                      locked={isFlipped}
                      rigor={rigor}
                      onComplete={handleInteractiveComplete}
                    />
                  )}

                {currentCard.kind === "micro_case" &&
                  currentCard.content.interactive?.microCase && (
                    <MicroCasePlayer
                      key={currentCard.id}
                      payload={currentCard.content.interactive.microCase}
                      locked={isFlipped}
                      rigor={rigor}
                      onComplete={handleInteractiveComplete}
                    />
                  )}

                {currentCard.kind === "match_pairs" &&
                  currentCard.content.interactive?.matchPairs && (
                    <MatchPairsPlayer
                      key={currentCard.id}
                      payload={currentCard.content.interactive.matchPairs}
                      locked={isFlipped}
                      onComplete={handleInteractiveComplete}
                    />
                  )}

                {currentCard.kind === "spot_the_error" &&
                  currentCard.content.interactive?.spotTheError && (
                    <SpotTheErrorPlayer
                      key={currentCard.id}
                      payload={currentCard.content.interactive.spotTheError}
                      locked={isFlipped}
                      onComplete={handleInteractiveComplete}
                    />
                  )}

                {currentCard.kind === "clue_ladder" &&
                  currentCard.content.interactive?.clueLadder && (
                    <ClueLadderPlayer
                      key={currentCard.id}
                      payload={currentCard.content.interactive.clueLadder}
                      locked={isFlipped}
                      rigor={rigor}
                      onComplete={handleInteractiveComplete}
                    />
                  )}

                {/* Propositions visibles dès le recto pour les cartes Erreur QCM */}
                {currentCard.kind === "qcm_error" && currentCard.content.qcm && (
                  <ul className="space-y-2 pt-1">
                    {currentCard.content.qcm.propositions.map((prop) => {
                      const revealState = isFlipped
                        ? prop.isCorrect
                          ? "border-emerald-500/50 bg-emerald-500/10 text-foreground"
                          : "border-border/50 bg-secondary/30 text-muted-foreground"
                        : "border-border/70 bg-background text-foreground";
                      return (
                        <li
                          key={prop.label}
                          className={cn(
                            "flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition-colors",
                            revealState
                          )}
                        >
                          <span className="mt-0.5 font-mono text-xs font-semibold text-muted-foreground">
                            {prop.label}.
                          </span>
                          <span className="flex-1 leading-snug">{prop.text}</span>
                          {isFlipped &&
                            (prop.isCorrect ? (
                              <CheckCircle2
                                className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                                aria-label="Proposition exacte"
                              />
                            ) : (
                              <XCircle
                                className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/60"
                                aria-label="Proposition fausse"
                              />
                            ))}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* VERSO (Révélé) — Mise en page aérée + sous-puces indentées */}
              {isFlipped && (
                <div className="space-y-5 border-t border-border/70 pt-6">
                  {interactiveOutcome && (
                    <div
                      className={cn(
                        "inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold",
                        interactiveOutcome.allCorrect
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                      )}
                    >
                      {interactiveOutcome.allCorrect ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Rappel actif exact</span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            Score de l&apos;exercice :{" "}
                            {Math.round(interactiveOutcome.scoreRatio * 100)} %
                          </span>
                        </>
                      )}
                    </div>
                  )}

                  {currentCard.kind !== "cloze" && structuredVerso.leadSummary && (
                    <p className="text-[15px] leading-relaxed text-foreground">
                      {structuredVerso.leadSummary}
                    </p>
                  )}

                  {/* Liste aérée d'items & sous-items indentés */}
                  {structuredVerso.items.length > 0 && currentCard.kind !== "qcm_error" && (
                    <div className="space-y-3">
                      <ul className="space-y-3">
                        {structuredVerso.items
                          .slice(
                            0,
                            isSequentialList
                              ? Math.max(1, revealedSteps)
                              : structuredVerso.items.length
                          )
                          .map((item, idx) => {
                            const microKey = item.sourceItemId || item.id;
                            const isMicroCreated = microCreatedForItem.has(microKey);
                            return (
                              <li
                                key={item.id}
                                className="group rounded-xl border border-border/60 bg-secondary/30 px-4 py-3 text-sm space-y-2"
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="flex items-start gap-2.5 min-w-0">
                                    <span className="mt-0.5 font-mono text-xs font-semibold text-primary tabular-nums">
                                      {currentCard.kind === "multi_list"
                                        ? `${idx + 1}.`
                                        : item.marker || "—"}
                                    </span>
                                    <span className="leading-relaxed text-foreground">
                                      {item.text}
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={isMicroCreated}
                                    onClick={() =>
                                      void handleCreateMicroCardFromItem(microKey, item.text)
                                    }
                                    title="Créer une micro-carte ciblée sur cet élément oublié"
                                    className={cn(
                                      "shrink-0 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                      isMicroCreated
                                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                        : "text-muted-foreground opacity-80 hover:bg-card hover:text-foreground"
                                    )}
                                  >
                                    {isMicroCreated ? (
                                      <>
                                        <Check className="h-3 w-3" aria-hidden="true" />
                                        <span>Micro-carte</span>
                                      </>
                                    ) : (
                                      <>
                                        <Plus className="h-3 w-3" aria-hidden="true" />
                                        <span>Oublié</span>
                                      </>
                                    )}
                                  </button>
                                </div>

                                {item.subItems.length > 0 && (
                                  <ul className="space-y-1.5 pl-6 text-[13px] text-muted-foreground">
                                    {item.subItems.map((sub, sIdx) => (
                                      <li key={`${item.id}-sub-${sIdx}`} className="flex items-start gap-2 leading-relaxed">
                                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-primary/60" aria-hidden="true" />
                                        <span>{sub.text}</span>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </li>
                            );
                          })}
                      </ul>

                      {hasMoreSteps && (
                        <div className="flex items-center gap-2 pt-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleRevealAction}
                            className="h-8 rounded-xl text-xs gap-1.5"
                          >
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              Étape suivante ({revealedSteps}/{structuredVerso.items.length})
                            </span>
                          </Button>
                          <button
                            type="button"
                            onClick={() => setRevealedSteps(structuredVerso.items.length)}
                            className="rounded text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            Tout afficher
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Encadré Piège d'examen sobre */}
                  {currentCard.content.examTrap && (
                    <aside className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-foreground">
                      <AlertTriangle
                        className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                        aria-hidden="true"
                      />
                      <div>
                        <span className="font-semibold">Piège d&apos;examen : </span>
                        <span>{currentCard.content.examTrap}</span>
                      </div>
                    </aside>
                  )}
                </div>
              )}
            </div>
          )}
        </article>

        {/* Zone d'action desktop (mobile géré par la capsule flottante MobileMorphDock) */}
        {!isEditing && (
          <div className="space-y-3">
            {!isFlipped ? (
              isInteractiveCard ? (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={handleRevealAction}
                    className="rounded-lg px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    Passer l&apos;exercice et afficher la réponse
                  </button>
                </div>
              ) : (
                <Button
                  type="button"
                  onClick={handleRevealAction}
                  className="hidden md:flex h-12 w-full rounded-xl text-sm font-semibold gap-2"
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  <span>Afficher la réponse</span>
                  <kbd className="ml-1 hidden sm:inline-block rounded bg-primary-foreground/15 px-1.5 py-0.5 font-mono text-[11px]">
                    Espace
                  </kbd>
                </Button>
              )
            ) : (
              <div className="hidden md:grid grid-cols-4 gap-2.5">
                {RATING_BUTTONS.map((btn) => {
                  const isSuggested = suggestedRating === btn.rating;
                  return (
                    <button
                      key={btn.rating}
                      type="button"
                      onClick={() => void handleRate(btn.rating)}
                      className={cn(
                        "flex flex-col items-center justify-center gap-0.5 rounded-xl border bg-card px-3 py-3 text-center transition-[border-color,background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isSuggested
                          ? "border-primary bg-primary/10"
                          : "border-border/80",
                        btn.tone
                      )}
                    >
                      <div className="flex items-center gap-1.5">
                        {isSuggested && (
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                          />
                        )}
                        <span className="text-sm font-semibold leading-tight text-foreground">
                          {btn.label}
                        </span>
                        <kbd className="rounded bg-secondary px-1 py-0.5 font-mono text-[10px] text-muted-foreground">
                          {btn.key}
                        </kbd>
                      </div>
                      <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                        {ratingPreview?.[btn.rating] || "—"}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <p className="hidden sm:flex items-center justify-center gap-4 text-[11px] text-muted-foreground">
              <span>
                {isInteractiveCard && !isFlipped
                  ? currentCard.kind === "spot_the_error"
                    ? "1–4 : repérer l'erreur"
                    : currentCard.kind === "match_pairs"
                    ? "Clic : apparier"
                    : currentCard.kind === "causal_chain" ||
                      currentCard.kind === "micro_case" ||
                      currentCard.kind === "clue_ladder"
                    ? "A–D : choisir"
                    : currentCard.kind === "cloze_type"
                    ? "Entrée : vérifier"
                    : "A / B : choisir"
                  : "Espace : révéler"}
              </span>
              {currentCard.kind === "cloze_type" && !isFlipped && rigor?.allowHint && (
                <span>H : indice</span>
              )}
              <span>1–4 : noter FSRS-6</span>
              <span>Z : annuler</span>
              <span>E : éditer</span>
              <span>V / S : voir dans le cours</span>
            </p>
          </div>
        )}
        </div>

        <CourseSourceHighlightSheet
          open={courseSheetOpen}
          card={currentCard}
          onClose={() => setCourseSheetOpen(false)}
        />
      </>
    );
  }
);
StudySessionPlayer.displayName = "StudySessionPlayer";
