import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  Bell,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  useGenerationTracker,
  type GenerationJobKind,
  type TrackedGenerationJob,
} from "@/contexts/GenerationTrackerContext";
import {
  DomainCircularGauge,
  type GaugeVisualState,
} from "@/components/generation/gauges/DomainCircularGauge";
import { ORB_ENGINE_PRESETS } from "@/components/generation/orbPresets";
import { cn } from "@/lib/utils";

function resolveVisualState(job: TrackedGenerationJob): GaugeVisualState {
  if (job.status === "completed") return "completed";
  if (job.status === "error") return "error";
  if (job.status === "paused") return "paused";
  return "running";
}

function inferKindForPath(pathname: string): GenerationJobKind | null {
  if (/^\/(qcm|constructeur-qcm|quiz|create-quiz)/i.test(pathname)) return "qcm";
  if (/^\/(generate-summary|summaries|summary)/i.test(pathname)) return "summary";
  if (/^\/(examen-blanc|examens-blancs|exam)/i.test(pathname)) return "exam";
  if (/^\/smart-flashcards/i.test(pathname)) return "smart_flashcards";
  if (/^\/(flashcards|review)/i.test(pathname)) return "flashcards";
  return null;
}

export const LiveGenerationOrb: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const reducedMotion = Boolean(useReducedMotion());

  const {
    jobs,
    runningJobs,
    soundEnabled,
    setSoundEnabled,
    pauseJob,
    resumeJob,
    cancelJob,
    retryJob,
    dismissJob,
    clearFinished,
    requestNotificationPermission,
  } = useGenerationTracker();

  const [expanded, setExpanded] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Ouverture directe au clic sur une Notification OS
  useEffect(() => {
    const onOpenGenerated = (e: Event) => {
      const detail = (
        e as CustomEvent<{
          id?: string;
          route?: string;
          state?: Record<string, unknown>;
        }>
      ).detail;
      if (!detail?.route) return;
      navigate(detail.route, detail.state ? { state: detail.state } : undefined);
      if (detail.id) dismissJob(detail.id);
      setExpanded(false);
    };
    window.addEventListener("dawjang-open-generated-job", onOpenGenerated);
    return () =>
      window.removeEventListener("dawjang-open-generated-job", onOpenGenerated);
  }, [dismissJob, navigate]);

  useEffect(() => {
    if (jobs.length === 0) {
      setExpanded(false);
      setHovered(false);
      setSelectedJobId(null);
      setConfirmCancelId(null);
    }
  }, [jobs.length]);

  // Repli instantané au clic n'importe où hors du micro-dock (sans bloquer la page) + Échap
  useEffect(() => {
    if (!expanded) return;

    const collapse = () => {
      setExpanded(false);
      setConfirmCancelId(null);
      if (runningJobs.length === 0) clearFinished();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        collapse();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") collapse();
    };

    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [expanded, runningJobs.length, clearFinished]);

  useEffect(() => {
    if (!confirmCancelId) return;
    const timer = setTimeout(() => setConfirmCancelId(null), 3000);
    return () => clearTimeout(timer);
  }, [confirmCancelId]);

  useEffect(() => {
    const completedOnCurrentRoute = jobs.filter(
      (j) => j.status === "completed" && location.pathname === j.targetRoute
    );
    if (completedOnCurrentRoute.length === 0) return;
    const timer = setTimeout(() => {
      completedOnCurrentRoute.forEach((j) => dismissJob(j.id));
    }, 1800);
    return () => clearTimeout(timer);
  }, [jobs, location.pathname, dismissJob]);

  if (jobs.length === 0) return null;

  // Priorité : sélection manuelle > job correspondant à la page courante > premier job actif
  const pageKind = inferKindForPath(location.pathname);
  const pageMatchingJob = pageKind
    ? runningJobs.find((j) => j.kind === pageKind) ||
      jobs.find((j) => j.kind === pageKind)
    : undefined;

  const activeJob: TrackedGenerationJob =
    jobs.find((j) => j.id === selectedJobId) ||
    pageMatchingJob ||
    runningJobs[0] ||
    jobs[0];

  const preset = ORB_ENGINE_PRESETS[activeJob.kind];
  const visualState = resolveVisualState(activeJob);
  const isRunning = activeJob.status === "running";
  const isPaused = activeJob.status === "paused";
  const isActive = isRunning || isPaused;
  const isCompleted = activeJob.status === "completed";
  const isError = activeJob.status === "error";

  const canPause = isRunning && Boolean(activeJob.onPause);
  const canResume = isPaused && Boolean(activeJob.onResume);
  const canCancel = isActive && Boolean(activeJob.onCancel);
  const canRetry = isError && Boolean(activeJob.onRetry);
  const canOpenEarly =
    isActive && activeJob.kind === "qcm" && (activeJob.readyCount ?? 0) > 0;
  const isConfirmingCancel = confirmCancelId === activeJob.id;

  const notifDefault =
    typeof window !== "undefined" &&
    "Notification" in window &&
    Notification.permission === "default";

  const handleOpenJob = (job: TrackedGenerationJob) => {
    navigate(job.targetRoute, job.targetState ? { state: job.targetState } : undefined);
    if (job.status !== "running" && job.status !== "paused") {
      dismissJob(job.id);
    }
    setExpanded(false);
  };

  const handleCancelClick = () => {
    if (!isConfirmingCancel) {
      setConfirmCancelId(activeJob.id);
      return;
    }
    setConfirmCancelId(null);
    cancelJob(activeJob.id);
  };

  const hasActions =
    canPause || canResume || canCancel || canRetry || isCompleted || canOpenEarly;

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={`Suivi ${preset.shortLabel} en temps réel`}
      aria-live="polite"
      className="fixed bottom-[calc(var(--mobile-dock-offset,4.5rem)+0.75rem)] right-3.5 md:bottom-[86px] md:right-5 z-40 hidden md:flex items-end justify-end"
    >
      <AnimatePresence mode="wait" initial={false}>
        {!expanded ? (
          /* ── ÉTAT REPLIÉ : Instrument circulaire 60×60px propre au moteur actif ── */
          <motion.div
            key={`orb-${activeJob.kind}`}
            initial={reducedMotion ? { opacity: 0 } : { scale: 0.78, opacity: 0 }}
            animate={reducedMotion ? { opacity: 1 } : { scale: 1, opacity: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { scale: 0.78, opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="relative flex items-center"
          >
            {/* Aperçu 1 ligne au survol desktop */}
            <AnimatePresence>
              {hovered && (
                <motion.div
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 8, scale: 0.96 }}
                  animate={reducedMotion ? { opacity: 1 } : { opacity: 1, x: 0, scale: 1 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 6, scale: 0.96 }}
                  transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                  className="pointer-events-none mr-2.5 hidden sm:flex items-center gap-1.5 rounded-full border border-border/85 bg-card/95 px-2.5 py-1 text-[11px] font-medium text-foreground shadow-[0_8px_22px_-8px_rgba(15,15,18,0.28)] backdrop-blur-md whitespace-nowrap"
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: isCompleted ? preset.completedHex : preset.accentHex }}
                    aria-hidden="true"
                  />
                  <span>{preset.shortLabel}</span>
                  {isActive &&
                    activeJob.etaSeconds !== undefined &&
                    activeJob.etaSeconds > 0 && (
                      <span className="font-mono text-[10.5px] tabular-nums text-muted-foreground">
                        ~{activeJob.etaSeconds}s
                      </span>
                    )}
                  {isCompleted && (
                    <span className="text-emerald-600 dark:text-emerald-400">Prêt</span>
                  )}
                  {isError && <span className="text-destructive">Interrompu</span>}
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="button"
              onMouseEnter={() => setHovered(true)}
              onMouseLeave={() => setHovered(false)}
              onClick={() => {
                setHovered(false);
                if (isCompleted && location.pathname !== activeJob.targetRoute) {
                  handleOpenJob(activeJob);
                } else {
                  setExpanded(true);
                }
              }}
              aria-label={
                isActive
                  ? `${preset.shortLabel} : ${activeJob.pct} %. Ouvrir les contrôles`
                  : isCompleted
                  ? `${activeJob.stepLabel}. ${preset.doneCtaLabel}`
                  : `${preset.shortLabel} interrompu. Ouvrir les contrôles`
              }
              aria-expanded={false}
              className={cn(
                "relative flex h-[60px] w-[60px] items-center justify-center rounded-full border bg-card/95 backdrop-blur-xl shadow-[0_12px_30px_-10px_rgba(15,15,18,0.32)] transition-[transform,border-color,box-shadow] duration-150 hover:scale-[1.05] active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isCompleted
                  ? "border-emerald-500/50"
                  : isError
                  ? "border-destructive/50"
                  : cn("border-border/90", preset.hoverBorderClass)
              )}
            >
              <DomainCircularGauge
                kind={activeJob.kind}
                pct={activeJob.pct}
                state={visualState}
                size="orb"
                hasEarlyReady={canOpenEarly}
              />

              {jobs.length > 1 && (
                <span
                  aria-hidden="true"
                  className="absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full border border-background bg-foreground px-1 font-mono text-[9.5px] font-bold tabular-nums text-background"
                >
                  {jobs.length}
                </span>
              )}
            </button>
          </motion.div>
        ) : (
          /* ── ÉTAT DÉPLIÉ : Micro-dock compact personnalisé (l'orbe disparaît) ── */
          <motion.section
            key="micro-dock"
            aria-label={`Contrôle ${preset.shortLabel}`}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 8 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="w-[min(calc(100vw-1.75rem),296px)] overflow-hidden rounded-2xl border border-border/90 bg-card/95 p-2.5 shadow-[0_18px_44px_-14px_rgba(15,15,18,0.36)] backdrop-blur-xl"
          >
            {/* Sélecteur multi-jobs avec pastille chromatique propre à chaque moteur */}
            {jobs.length > 1 && (
              <div className="mb-2 flex items-center gap-1 overflow-x-auto pb-0.5">
                {jobs.map((job) => {
                  const selected = job.id === activeJob.id;
                  const jobPreset = ORB_ENGINE_PRESETS[job.kind];
                  return (
                    <button
                      key={job.id}
                      type="button"
                      onClick={() => {
                        setSelectedJobId(job.id);
                        setConfirmCancelId(null);
                      }}
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-0.5 text-[10.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        selected
                          ? "bg-foreground text-background"
                          : "bg-secondary/75 text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: jobPreset.accentHex }}
                        aria-hidden="true"
                      />
                      <span>{jobPreset.shortLabel}</span>
                      <span className="font-mono tabular-nums opacity-80">
                        {job.status === "completed" ? "100%" : `${job.pct}%`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Ligne dense : Instrument 40px (clic pour replier) + Infos + Son */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setExpanded(false)}
                title="Replier en orbe"
                aria-label="Replier en orbe"
                className="shrink-0 rounded-full transition-transform duration-150 hover:scale-[1.04] active:scale-[0.95] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <DomainCircularGauge
                  kind={activeJob.kind}
                  pct={activeJob.pct}
                  state={visualState}
                  size="compact"
                  hasEarlyReady={canOpenEarly}
                />
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[10.5px] leading-none text-muted-foreground">
                  <span
                    className={cn(
                      "font-semibold uppercase tracking-wider",
                      isCompleted
                        ? "text-emerald-600 dark:text-emerald-400"
                        : isError
                        ? "text-destructive"
                        : preset.badgeTextClass
                    )}
                  >
                    {preset.shortLabel}
                  </span>
                  {isActive &&
                    activeJob.etaSeconds !== undefined &&
                    activeJob.etaSeconds > 0 && (
                      <span className="font-mono tabular-nums">
                        · ~{activeJob.etaSeconds}s
                      </span>
                    )}
                  {isActive &&
                    activeJob.readyCount !== undefined &&
                    activeJob.targetCount !== undefined &&
                    activeJob.targetCount > 0 && (
                      <span className="font-mono tabular-nums">
                        · {activeJob.readyCount}/{activeJob.targetCount}
                      </span>
                    )}
                </div>

                <p className="mt-1 truncate text-[12.5px] font-semibold leading-tight text-foreground">
                  {activeJob.title}
                </p>

                <p className="mt-0.5 truncate text-[11px] leading-tight text-muted-foreground">
                  {isError
                    ? activeJob.errorMessage || activeJob.stepLabel
                    : activeJob.stepLabel}
                </p>
              </div>

              <div className="flex shrink-0 flex-col items-center gap-0.5 self-start">
                <button
                  type="button"
                  onClick={() => setSoundEnabled(!soundEnabled)}
                  aria-label={soundEnabled ? "Couper le son" : "Activer le son"}
                  title={soundEnabled ? "Son actif" : "Muet"}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {soundEnabled ? (
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>

                {notifDefault && (
                  <button
                    type="button"
                    onClick={requestNotificationPermission}
                    aria-label="Activer les alertes bureau"
                    title="Alertes bureau"
                    className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Bell className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Micro-frise 3 jalons (spécifique Résumé : Source · Plan · Synthèse) */}
            {preset.milestones && isActive && (
              <div className="mt-2 grid grid-cols-3 gap-1">
                {preset.milestones.map((label, idx) => {
                  const thresholds = [10, 48, 84];
                  const reached = activeJob.pct >= thresholds[idx];
                  return (
                    <div key={label} className="space-y-0.5">
                      <div
                        className="h-[2.5px] w-full rounded-full transition-colors duration-300"
                        style={{
                          backgroundColor: reached
                            ? preset.accentHex
                            : "hsl(var(--border))",
                        }}
                      />
                      <span
                        className={cn(
                          "block text-[9.5px] font-medium leading-none",
                          reached ? "text-foreground/80" : "text-muted-foreground/60"
                        )}
                      >
                        {label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Rangée d'actions serrée et métier */}
            {hasActions && (
              <div className="mt-2.5 flex items-center gap-1.5">
                {canPause && (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmCancelId(null);
                      pauseJob(activeJob.id);
                    }}
                    className="inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-lg bg-secondary px-2.5 text-[11.5px] font-medium text-foreground transition-colors hover:bg-secondary/80 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Pause className="h-3 w-3" aria-hidden="true" />
                    <span>Pause</span>
                  </button>
                )}

                {canResume && (
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmCancelId(null);
                      resumeJob(activeJob.id);
                    }}
                    className="inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-lg bg-foreground px-2.5 text-[11.5px] font-medium text-background transition-opacity hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Play className="h-3 w-3" aria-hidden="true" />
                    <span>Continuer</span>
                  </button>
                )}

                {canCancel && (
                  <button
                    type="button"
                    onClick={handleCancelClick}
                    className={cn(
                      "inline-flex h-7 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[11.5px] font-medium transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      !canPause && !canResume && !canOpenEarly && "flex-1",
                      isConfirmingCancel
                        ? "bg-destructive text-destructive-foreground"
                        : "bg-secondary/75 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    )}
                  >
                    <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                    <span>{isConfirmingCancel ? "Confirmer ?" : "Interrompre"}</span>
                  </button>
                )}

                {canRetry && (
                  <button
                    type="button"
                    onClick={() => retryJob(activeJob.id)}
                    className="inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-lg bg-foreground px-2.5 text-[11.5px] font-medium text-background transition-opacity hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Réessayer</span>
                  </button>
                )}

                {(isCompleted || canOpenEarly) && (
                  <button
                    type="button"
                    onClick={() => handleOpenJob(activeJob)}
                    style={{
                      backgroundColor: isCompleted
                        ? preset.completedCtaHex
                        : preset.ctaBgHex,
                    }}
                    className="inline-flex h-7 flex-1 items-center justify-center gap-1 rounded-lg px-2.5 text-[11.5px] font-semibold text-white transition-opacity hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span>
                      {isCompleted
                        ? preset.doneCtaLabel
                        : `${preset.earlyCtaLabel || "Commencer"} (${activeJob.readyCount})`}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
};

export default LiveGenerationOrb;
