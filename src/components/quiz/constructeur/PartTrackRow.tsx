import React, { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type {
  PartTrackViewModel,
  QcmTrackSessionSummary,
  TraversalOrder,
} from "@/types/qcmTrack";
import { sanitizeChapterTitleDisplay } from "@/lib/qcmPedagogyEngine";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Layers,
  Loader2,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";

interface PartTrackRowProps {
  part: PartTrackViewModel;
  isSpinning: boolean;
  isDisabled: boolean;
  onGenerateSession: (params: {
    chapterIndex: number;
    questionCount: number;
    traversalOrder: TraversalOrder;
    injectMissedCount?: number;
    missedOnlyMode?: boolean;
  }) => void;
  onStartNextCycle: (params: {
    chapterIndex: number;
    traversalOrder: TraversalOrder;
    questionCount: number;
  }) => void;
  onOpenSession: (sessionId: string, replayFresh: boolean) => void;
  onRenameSession: (sessionId: string, nextTitle: string) => Promise<boolean>;
  onDeleteSession: (sessionId: string) => Promise<boolean>;
}

const TRAVERSAL_OPTIONS: Array<{
  id: TraversalOrder;
  label: string;
  hint: string;
}> = [
  { id: "progressive", label: "Progressif", hint: "Début → fin" },
  { id: "reverse", label: "Inversé", hint: "Fin → début" },
  { id: "random", label: "Aléatoire", hint: "Ordre libre" },
];

const QUICK_VOLUMES = [5, 7, 10, 15, 20] as const;

function formatUnitRange(
  kind: "slide" | "page" | "section",
  startUnit: number,
  endUnit: number
): string {
  const short = kind === "slide" ? "Diapo" : kind === "page" ? "p." : "Sec.";
  const plural = kind === "slide" ? "Diapos" : kind === "page" ? "p." : "Sec.";
  return startUnit === endUnit
    ? `${short} ${startUnit}`
    : `${plural} ${startUnit}–${endUnit}`;
}

function formatCompactDate(iso?: string | null): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  } catch {
    return "";
  }
}

export const PartTrackRow: React.FC<PartTrackRowProps> = ({
  part,
  isSpinning,
  isDisabled,
  onGenerateSession,
  onStartNextCycle,
  onOpenSession,
  onRenameSession,
  onDeleteSession,
}) => {
  const prefersReducedMotion = useReducedMotion();

  const [selectedCycleNum, setSelectedCycleNum] = useState<number | null>(null);
  const [slideDirection, setSlideDirection] = useState<1 | -1>(1);
  const [showAllBadges, setShowAllBadges] = useState(false);

  const [launchMenuOpen, setLaunchMenuOpen] = useState(false);
  const [chosenOrder, setChosenOrder] = useState<TraversalOrder>(
    part.traversalOrder || "progressive"
  );
  const [chosenCount, setChosenCount] = useState<number>(10);

  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [savingRename, setSavingRename] = useState(false);

  const completedCycles = useMemo(
    () => part.cycles.filter((c) => c.status === "completed"),
    [part.cycles]
  );

  const visibleCompletedCycles = useMemo(() => {
    if (showAllBadges || completedCycles.length <= 3) return completedCycles;
    return completedCycles.slice(completedCycles.length - 3);
  }, [completedCycles, showAllBadges]);

  const hiddenBadgesCount = Math.max(0, completedCycles.length - visibleCompletedCycles.length);
  const activeCycleSessions = part.sessionsByCycle[part.activeCycleNumber] || [];
  const hasAnyCycleHistory = part.cycles.length > 0 || part.allSessionsCount > 0;

  const handleToggleCycleDrawer = (cycleNum: number) => {
    if (selectedCycleNum === cycleNum) {
      setSelectedCycleNum(null);
      return;
    }
    if (selectedCycleNum !== null) {
      setSlideDirection(cycleNum > selectedCycleNum ? 1 : -1);
    } else {
      setSlideDirection(1);
    }
    setSelectedCycleNum(cycleNum);
  };

  const inspectedCycleRecord = useMemo(
    () =>
      selectedCycleNum !== null
        ? part.cycles.find((c) => c.cycle_number === selectedCycleNum) || null
        : null,
    [part.cycles, selectedCycleNum]
  );

  const inspectedSessions: QcmTrackSessionSummary[] = useMemo(
    () => (selectedCycleNum !== null ? part.sessionsByCycle[selectedCycleNum] || [] : []),
    [part.sessionsByCycle, selectedCycleNum]
  );

  const handleCommitRename = async (sessionId: string) => {
    const clean = renameDraft.trim();
    if (clean.length < 2) {
      setEditingSessionId(null);
      return;
    }
    setSavingRename(true);
    const ok = await onRenameSession(sessionId, clean);
    setSavingRename(false);
    if (ok) setEditingSessionId(null);
  };

  const radius = 9.5;
  const circumference = 2 * Math.PI * radius;
  const clampedPct = Math.max(0, Math.min(100, part.coveragePct));
  const dashOffset = circumference * (1 - clampedPct / 100);
  const unitRange = formatUnitRange(part.sourceKind, part.startUnit, part.endUnit);

  return (
    <div className="py-3.5 first:pt-1 last:pb-1">
      {/* Ligne principale du Track */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Pôle Gauche : Anneau 24px + Titre + Métriques tabulaires */}
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <button
            type="button"
            onClick={() => {
              if (hasAnyCycleHistory) {
                handleToggleCycleDrawer(part.activeCycleNumber);
              }
            }}
            disabled={!hasAnyCycleHistory}
            aria-label={
              part.isActiveCycleCompleted
                ? `Couverture C${part.activeCycleNumber} complète (100 %)`
                : `Couverture C${part.activeCycleNumber} : ${clampedPct}%`
            }
            title={
              part.isActiveCycleCompleted
                ? `Couverture C${part.activeCycleNumber} complète (100 %)`
                : `Couverture C${part.activeCycleNumber} : ${clampedPct}%`
            }
            className="relative mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
          >
            <svg viewBox="0 0 24 24" className="h-7 w-7 -rotate-90" aria-hidden="true">
              <circle
                cx="12"
                cy="12"
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                className="text-border"
              />
              {clampedPct > 0 && (
                <circle
                  cx="12"
                  cy="12"
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  className={
                    part.isActiveCycleCompleted
                      ? "text-emerald-600 dark:text-emerald-400 transition-[stroke-dashoffset] duration-300"
                      : "text-primary transition-[stroke-dashoffset] duration-300"
                  }
                />
              )}
            </svg>
            <span className="absolute inset-0 flex items-center justify-center font-mono-metric text-[10px] font-semibold tabular-nums text-foreground">
              {part.isActiveCycleCompleted ? (
                <Check
                  className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
              ) : (
                String(part.segmentIndex + 1).padStart(2, "0")
              )}
            </span>
          </button>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <p className="text-[14px] font-medium leading-snug text-foreground">
                {sanitizeChapterTitleDisplay(part.partTitle)}
              </p>
              <span className="font-mono-metric text-[11px] text-muted-foreground tabular-nums">
                {unitRange}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-muted-foreground tabular-nums">
              <span className="font-mono-metric font-medium text-foreground/85">
                {clampedPct}%
              </span>
              {part.totalAtomsCount > 0 ? (
                <span>
                  {part.coveredAtomsCount}/{part.totalAtomsCount} notions
                </span>
              ) : (
                <span>Prêt à démarrer</span>
              )}
              <span>Cycle {part.activeCycleNumber}</span>
              {part.allSessionsCount > 0 && (
                <button
                  type="button"
                  onClick={() => handleToggleCycleDrawer(part.activeCycleNumber)}
                  className="font-medium text-muted-foreground underline decoration-border underline-offset-4 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                >
                  {part.allSessionsCount} session{part.allSessionsCount > 1 ? "s" : ""}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Pôle Droit : Rail de Pastilles de Distinction (C1..CN) + Action unique */}
        <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-end">
          {(completedCycles.length > 0 || activeCycleSessions.length > 0) && (
            <div
              className="flex flex-wrap items-center gap-1"
              aria-label="Pastilles de couvertures complètes"
            >
              {hiddenBadgesCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowAllBadges(true)}
                  title={`Afficher les ${hiddenBadgesCount} couvertures précédentes`}
                  className="inline-flex h-7 items-center rounded-md border border-border bg-secondary/40 px-2 font-mono-metric text-[11px] font-medium text-muted-foreground tabular-nums transition-colors hover:border-foreground/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  +{hiddenBadgesCount}
                </button>
              )}

              {visibleCompletedCycles.map((cy) => {
                const isSelected = selectedCycleNum === cy.cycle_number;
                return (
                  <button
                    key={cy.id}
                    type="button"
                    aria-expanded={isSelected}
                    onClick={() => handleToggleCycleDrawer(cy.cycle_number)}
                    title={`Couverture ${cy.cycle_number} complète (100 %) — cliquer pour ouvrir l'historique`}
                    className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2 font-mono-metric text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      isSelected
                        ? "border-foreground bg-foreground text-background"
                        : "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 hover:border-emerald-600/60 dark:text-emerald-300"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        isSelected ? "bg-emerald-400" : "bg-emerald-600 dark:bg-emerald-400"
                      }`}
                    />
                    <span>C{cy.cycle_number}</span>
                  </button>
                );
              })}

              {showAllBadges && completedCycles.length > 3 && (
                <button
                  type="button"
                  onClick={() => setShowAllBadges(false)}
                  aria-label="Replier les pastilles"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {/* Action unique sobre */}
          <div className="inline-flex items-center overflow-hidden rounded-lg border border-border bg-card">
            {part.isActiveCycleCompleted ? (
              <button
                type="button"
                disabled={isDisabled}
                aria-busy={isSpinning}
                onClick={() => setLaunchMenuOpen((v) => !v)}
                className="inline-flex h-8 items-center gap-1.5 px-3 text-xs font-semibold text-foreground transition-colors hover:bg-secondary/60 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {isSpinning ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />
                ) : (
                  <Layers className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                )}
                <span>Couverture {part.activeCycleNumber + 1}</span>
                <ChevronDown
                  className={`h-3 w-3 text-muted-foreground transition-transform duration-150 ${
                    launchMenuOpen ? "rotate-180" : ""
                  }`}
                  aria-hidden="true"
                />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={isDisabled}
                  aria-busy={isSpinning}
                  aria-label={`Générer des quiz (${chosenCount} QCM)`}
                  onClick={() =>
                    onGenerateSession({
                      chapterIndex: part.segmentIndex,
                      questionCount: chosenCount,
                      traversalOrder: chosenOrder,
                    })
                  }
                  className="inline-flex h-8 items-center gap-1.5 px-3 text-xs font-semibold tabular-nums text-foreground transition-[background-color,transform] duration-150 hover:bg-secondary/60 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {isSpinning ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" aria-hidden="true" />
                  ) : (
                    <Plus className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  )}
                  <span>Générer · {chosenCount} QCM</span>
                </button>
                <div className="h-4 w-px bg-border" aria-hidden="true" />
                <button
                  type="button"
                  aria-expanded={launchMenuOpen}
                  aria-label="Options de génération (volume et ordre de parcours)"
                  onClick={() => setLaunchMenuOpen((v) => !v)}
                  className="inline-flex h-8 w-7 items-center justify-center text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform duration-150 ${
                      launchMenuOpen ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Barre discrète de paramétrage rapide (volume + ordre + reprise opt-in) */}
      <AnimatePresence initial={false}>
        {launchMenuOpen && (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, height: "auto" }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: 0.16 }}
            className="overflow-hidden"
          >
            <div className="mt-3 ml-0 sm:ml-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/25 px-3.5 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-muted-foreground">Parcours :</span>
                  <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
                    {TRAVERSAL_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setChosenOrder(opt.id)}
                        title={opt.hint}
                        className={`inline-flex h-8 sm:h-7 items-center rounded-md px-2 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                          chosenOrder === opt.id
                            ? "bg-foreground text-background"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-medium text-muted-foreground">QCM :</span>
                  <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
                    {QUICK_VOLUMES.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setChosenCount(v)}
                        className={`inline-flex h-8 sm:h-7 min-w-[28px] items-center justify-center rounded-md px-1.5 font-mono-metric text-[11px] font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                          chosenCount === v
                            ? "bg-foreground text-background"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {part.pendingMissedCount > 0 && !part.isActiveCycleCompleted && (
                  <button
                    type="button"
                    disabled={isDisabled}
                    onClick={() => {
                      setLaunchMenuOpen(false);
                      onGenerateSession({
                        chapterIndex: part.segmentIndex,
                        questionCount: Math.min(15, part.pendingMissedCount),
                        traversalOrder: chosenOrder,
                        missedOnlyMode: true,
                      });
                    }}
                    className="inline-flex h-8 sm:h-7 items-center gap-1 rounded-md border border-border bg-background px-2.5 text-[11px] font-medium text-foreground transition-colors hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Reprendre {part.pendingMissedCount} erreurs</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={isDisabled}
                  onClick={() => {
                    setLaunchMenuOpen(false);
                    if (part.isActiveCycleCompleted) {
                      onStartNextCycle({
                        chapterIndex: part.segmentIndex,
                        traversalOrder: chosenOrder,
                        questionCount: chosenCount,
                      });
                    } else {
                      onGenerateSession({
                        chapterIndex: part.segmentIndex,
                        questionCount: chosenCount,
                        traversalOrder: chosenOrder,
                      });
                    }
                  }}
                  className="inline-flex h-8 sm:h-7 items-center gap-1.5 rounded-md bg-primary px-3 text-[11px] font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span>
                    {part.isActiveCycleCompleted
                      ? `Lancer Couverture ${part.activeCycleNumber + 1}`
                      : `Lancer (${chosenCount} QCM)`}
                  </span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Tiroir coulissant d'historique par Couverture (C1, C2 ... Actif) */}
      <AnimatePresence initial={false}>
        {selectedCycleNum !== null && (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, height: "auto" }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="mt-3 ml-0 sm:ml-10 overflow-hidden rounded-xl border border-border/80 bg-background">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-secondary/25 px-3.5 py-2">
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                  {part.cycles.map((cy) => {
                    const activeTab = cy.cycle_number === selectedCycleNum;
                    return (
                      <button
                        key={cy.id}
                        type="button"
                        onClick={() => {
                          if (cy.cycle_number === selectedCycleNum) return;
                          setSlideDirection(cy.cycle_number > selectedCycleNum ? 1 : -1);
                          setSelectedCycleNum(cy.cycle_number);
                        }}
                        className={`inline-flex h-6 shrink-0 items-center gap-1 rounded-md px-2 font-mono-metric text-[11px] font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                          activeTab
                            ? "bg-card text-foreground shadow-sm ring-1 ring-border"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {cy.status === "completed" && (
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400"
                          />
                        )}
                        <span>
                          {cy.cycle_number === part.activeCycleNumber && cy.status !== "completed"
                            ? `Actif (C${cy.cycle_number})`
                            : `C${cy.cycle_number}`}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-3 text-[11px] text-muted-foreground tabular-nums">
                  {inspectedCycleRecord && (
                    <span>
                      {inspectedCycleRecord.status === "completed"
                        ? `Complète · ${formatCompactDate(inspectedCycleRecord.completed_at)}`
                        : `${Number(inspectedCycleRecord.coverage_pct || 0)}%`}
                      {typeof inspectedCycleRecord.avg_score_out_of_20 === "number"
                        ? ` · Moy. ${inspectedCycleRecord.avg_score_out_of_20}/20`
                        : ""}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedCycleNum(null)}
                    aria-label="Fermer l'historique"
                    className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="overflow-hidden">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`cycle_${selectedCycleNum}`}
                    initial={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, x: slideDirection * 24 }
                    }
                    animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
                    exit={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, x: slideDirection * -24 }
                    }
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="divide-y divide-border/70"
                  >
                    {inspectedSessions.length === 0 ? (
                      <div className="px-4 py-4 text-xs text-muted-foreground">
                        Aucune session archivée sur cette couverture.
                      </div>
                    ) : (
                      inspectedSessions.map((sess) => {
                        const isEditing = editingSessionId === sess.id;
                        return (
                          <div
                            key={sess.id}
                            className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs transition-colors hover:bg-secondary/20"
                          >
                            <div className="min-w-0 flex-1">
                              {isEditing ? (
                                <form
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    void handleCommitRename(sess.id);
                                  }}
                                  className="flex items-center gap-1.5"
                                >
                                  <input
                                    id={`part-track-rename-session-${sess.id}`}
                                    name="renameSession"
                                    type="text"
                                    value={renameDraft}
                                    onChange={(e) => setRenameDraft(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Escape") setEditingSessionId(null);
                                    }}
                                    autoFocus
                                    aria-label="Nouveau titre de session"
                                    className="h-7 min-w-[180px] flex-1 rounded-md border border-primary/50 bg-card px-2 text-xs text-foreground focus:outline-none"
                                  />
                                  <button
                                    type="submit"
                                    disabled={savingRename}
                                    className="h-7 rounded-md bg-primary px-2.5 text-[11px] font-semibold text-primary-foreground"
                                  >
                                    OK
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingSessionId(null)}
                                    aria-label="Annuler le renommage"
                                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border text-muted-foreground hover:text-foreground"
                                  >
                                    <X className="h-3 w-3" aria-hidden="true" />
                                  </button>
                                </form>
                              ) : (
                                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                                  <button
                                    type="button"
                                    onClick={() => onOpenSession(sess.id, false)}
                                    className="truncate font-medium text-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                                  >
                                    {sess.custom_title}
                                  </button>
                                  {sess.session_kind === "rattrapage_erreurs" && (
                                    <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                                      Reprise
                                    </span>
                                  )}
                                  {sess.injected_missed_count > 0 &&
                                    sess.session_kind === "mixte_demande" && (
                                      <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground tabular-nums">
                                        +{sess.injected_missed_count} reprises
                                      </span>
                                    )}
                                </div>
                              )}

                              {!isEditing && (
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[11px] text-muted-foreground tabular-nums">
                                  <span>{sess.total_questions} QCM</span>
                                  {typeof sess.score_out_of_20 === "number" ? (
                                    <span className="font-mono-metric font-semibold text-foreground">
                                      {sess.score_out_of_20}/20
                                    </span>
                                  ) : (
                                    <span>
                                      En cours ({sess.answered_count}/{sess.total_questions})
                                    </span>
                                  )}
                                  <span>{formatCompactDate(sess.created_at)}</span>
                                </div>
                              )}
                            </div>

                            {!isEditing && (
                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => onOpenSession(sess.id, false)}
                                  className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-[11px] font-medium text-foreground transition-colors hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                >
                                  <Play className="h-3 w-3" aria-hidden="true" />
                                  <span>{sess.status === "completed" ? "Revoir" : "Ouvrir"}</span>
                                </button>

                                <DropdownMenu modal={false}>
                                  <DropdownMenuTrigger asChild>
                                    <button
                                      type="button"
                                      aria-label={`Options pour ${sess.custom_title}`}
                                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                    >
                                      <MoreHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end" className="w-44">
                                    <DropdownMenuItem
                                      onSelect={() => onOpenSession(sess.id, true)}
                                      className="cursor-pointer gap-2 text-xs"
                                    >
                                      <RotateCcw className="h-3.5 w-3.5 text-muted-foreground" />
                                      <span>Rejouer à zéro</span>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      onSelect={() => {
                                        setRenameDraft(sess.custom_title);
                                        setEditingSessionId(sess.id);
                                      }}
                                      className="cursor-pointer gap-2 text-xs"
                                    >
                                      <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                                      <span>Renommer</span>
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      onSelect={() => void onDeleteSession(sess.id)}
                                      className="cursor-pointer gap-2 text-xs text-rose-700 focus:bg-rose-500/10 focus:text-rose-800 dark:text-rose-400"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                      <span>Supprimer</span>
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
