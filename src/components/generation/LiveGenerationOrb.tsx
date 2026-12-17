import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Bell,
  Check,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  useGenerationTracker,
  type TrackedGenerationJob,
} from "@/contexts/GenerationTrackerContext";
import { useGamification } from "@/hooks/useGamification";
import { DawJangDragonMascot } from "@/components/mascot/DawJangDragonMascot";
import { cn } from "@/lib/utils";

/**
 * Jauge circulaire flottante persistante ("Le train est en marche") :
 * - Visible sur toutes les pages et à n'importe quelle position de scroll
 * - Ancrée proprement au-dessus du bouton MOR (bottom-[88px] right-5) sans collision
 * - Héberge la mascotte Dragon DawJang en état de forge (pendant génération) ou célébration (terminé)
 */
export const LiveGenerationOrb: React.FC = () => {
  const navigate = useNavigate();
  const { level } = useGamification();
  const {
    jobs,
    runningJobs,
    soundEnabled,
    setSoundEnabled,
    cancelJob,
    dismissJob,
    requestNotificationPermission,
  } = useGenerationTracker();

  const [expanded, setExpanded] = useState(false);

  // Permet au clic sur une Notification OS d'ouvrir directement le QCM ou le Résumé généré
  useEffect(() => {
    const onOpenGenerated = (e: Event) => {
      const detail = (e as CustomEvent<{ id?: string; route?: string; state?: Record<string, unknown> }>).detail;
      if (!detail?.route) return;
      navigate(detail.route, detail.state ? { state: detail.state } : undefined);
      if (detail.id) dismissJob(detail.id);
      setExpanded(false);
    };
    window.addEventListener("dawjang-open-generated-job", onOpenGenerated);
    return () => window.removeEventListener("dawjang-open-generated-job", onOpenGenerated);
  }, [dismissJob, navigate]);

  // Ouvre brièvement la carte dès qu'un job passe à "completed" si l'utilisateur est dans l'app
  const latestCompletedId = jobs.find((j) => j.status === "completed")?.id;
  useEffect(() => {
    if (latestCompletedId) {
      setExpanded(true);
    }
  }, [latestCompletedId]);

  if (jobs.length === 0) return null;

  const primaryJob: TrackedGenerationJob = runningJobs[0] || jobs[0];
  const isRunning = runningJobs.length > 0;
  const isCompleted = !isRunning && primaryJob.status === "completed";
  const isError = !isRunning && primaryJob.status === "error";

  const pct = isRunning
    ? primaryJob.pct
    : isCompleted
    ? 100
    : Math.max(0, primaryJob.pct);

  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - Math.max(0, Math.min(100, pct)) / 100);

  const ringStroke = isError
    ? "hsl(var(--destructive))"
    : isCompleted
    ? "#16A34A"
    : "hsl(var(--primary))";

  const mascotMood = isRunning
    ? "forging"
    : isCompleted
    ? "celebrate"
    : "encourage";

  const notifStatus =
    typeof window !== "undefined" && "Notification" in window
      ? Notification.permission
      : "denied";

  const handleOpenJob = (job: TrackedGenerationJob) => {
    navigate(job.targetRoute, job.targetState ? { state: job.targetState } : undefined);
    if (job.status !== "running") {
      dismissJob(job.id);
    }
    setExpanded(false);
  };

  return (
    <div
      role="region"
      aria-label="Suivi de génération en temps réel"
      aria-live="polite"
      className="fixed bottom-[88px] right-5 z-40 flex flex-col items-end gap-2.5"
    >
      {/* Carte dépliable détaillée */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="w-[min(92vw,344px)] overflow-hidden rounded-2xl border border-border/90 bg-card/98 shadow-[0_22px_52px_-16px_rgba(15,15,18,0.30)] backdrop-blur-xl"
          >
            {/* En-tête */}
            <div className="flex items-center justify-between gap-2 border-b border-border/75 px-4 py-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <DawJangDragonMascot
                  level={level}
                  mood={mascotMood}
                  size="xs"
                />
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-foreground truncate">
                    {isRunning
                      ? "Forge en cours"
                      : isCompleted
                      ? "Génération terminée"
                      : "Génération interrompue"}
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {isRunning
                      ? "Vous pouvez naviguer librement"
                      : "Prêt à ouvrir en un clic"}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Réduire le suivi"
                className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Liste des tâches suivies */}
            <ul className="max-h-[260px] divide-y divide-border/65 overflow-y-auto">
              {jobs.map((job) => {
                const jobRunning = job.status === "running";
                const jobDone = job.status === "completed";
                const jobFailed = job.status === "error";
                const canOpenEarly =
                  jobRunning &&
                  job.kind === "qcm" &&
                  (job.readyCount ?? 0) > 0;

                return (
                  <li key={job.id} className="space-y-2.5 px-4 py-3">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                          <span
                            className={cn(
                              "font-semibold",
                              jobDone
                                ? "text-emerald-600 dark:text-emerald-400"
                                : jobFailed
                                ? "text-destructive"
                                : "text-primary"
                            )}
                          >
                            {job.kind === "qcm" ? "QCM" : "Résumé"}
                          </span>
                          <span className="font-mono tabular-nums">
                            {jobDone ? "100%" : `${job.pct}%`}
                          </span>
                          {jobRunning &&
                            job.etaSeconds !== undefined &&
                            job.etaSeconds > 0 && (
                              <span className="font-mono tabular-nums">
                                ~{job.etaSeconds} s
                              </span>
                            )}
                        </div>
                        <p className="text-[13px] font-medium text-foreground truncate">
                          {job.title}
                        </p>
                        <p className="text-[11.5px] leading-snug text-muted-foreground line-clamp-2">
                          {jobFailed ? job.errorMessage || job.stepLabel : job.stepLabel}
                        </p>
                      </div>

                      {!jobRunning && (
                        <button
                          type="button"
                          onClick={() => dismissJob(job.id)}
                          aria-label="Retirer de la liste"
                          className="p-1 text-muted-foreground hover:text-foreground"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    {/* Barre fine de progression GPU (scaleX, zéro reflow) */}
                    {jobRunning && (
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full w-full origin-left rounded-full bg-primary transition-transform duration-300"
                          style={{ transform: `scaleX(${Math.max(0.06, job.pct / 100)})` }}
                        />
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2">
                      {jobRunning && job.onCancel && (
                        <button
                          type="button"
                          onClick={() => cancelJob(job.id)}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-border px-2.5 text-[11.5px] font-medium text-muted-foreground transition-colors hover:border-destructive/50 hover:text-destructive"
                        >
                          Annuler
                        </button>
                      )}

                      {(jobDone || canOpenEarly) && (
                        <button
                          type="button"
                          onClick={() => handleOpenJob(job)}
                          className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-primary px-3 text-[11.5px] font-semibold text-primary-foreground transition-opacity hover:opacity-90"
                        >
                          <span>{jobDone ? "Ouvrir" : "Commencer"}</span>
                          <ArrowRight className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Pied discret : contrôle carillon sonore & alertes hors-onglet */}
            <div className="flex items-center justify-between gap-2 border-t border-border/75 bg-secondary/35 px-3.5 py-2 text-[11px] text-muted-foreground">
              <button
                type="button"
                onClick={() => setSoundEnabled(!soundEnabled)}
                className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 transition-colors hover:bg-secondary hover:text-foreground"
              >
                {soundEnabled ? (
                  <Volume2 className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{soundEnabled ? "Carillon activé" : "Silencieux"}</span>
              </button>

              {notifStatus === "default" ? (
                <button
                  type="button"
                  onClick={requestNotificationPermission}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-medium text-foreground transition-colors hover:bg-secondary"
                >
                  <Bell className="h-3 w-3 text-primary" aria-hidden="true" />
                  <span>Alerte hors-onglet</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 px-1.5">
                  <Bell className="h-3 w-3 opacity-70" aria-hidden="true" />
                  <span>
                    {notifStatus === "granted" ? "Alertes OS actives" : "Alertes onglet"}
                  </span>
                </span>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Orbe circulaire flottante avec anneau de progression SVG + Dragon DawJang */}
      <motion.button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        initial={{ scale: 0.75, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.75, opacity: 0 }}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.96 }}
        aria-label={
          isRunning
            ? `Génération en cours : ${pct} %. Ouvrir le détail`
            : isCompleted
            ? "Génération terminée. Ouvrir le résultat"
            : "Erreur de génération. Ouvrir le détail"
        }
        aria-expanded={expanded}
        className="group relative flex h-14 w-14 items-center justify-center rounded-full bg-card shadow-[0_10px_30px_-8px_rgba(15,15,18,0.26)] ring-1 ring-border/90 transition-shadow hover:shadow-[0_14px_34px_-8px_rgba(15,15,18,0.32)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {/* Anneau circulaire SVG */}
        <svg
          viewBox="0 0 56 56"
          className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
          aria-hidden="true"
        >
          <circle
            cx="28"
            cy="28"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="3.2"
            className="text-border/80"
          />
          <circle
            cx="28"
            cy="28"
            r={radius}
            fill="none"
            stroke={ringStroke}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset,stroke] duration-300 ease-out"
          />
        </svg>

        {/* Mascotte Dragon vivante au centre de l'anneau */}
        <DawJangDragonMascot level={level} mood={mascotMood} size="xs" />

        {/* Pastille de statut nette en haut à droite */}
        <span
          className={cn(
            "absolute -top-1 -right-1 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1 font-mono text-[10px] font-bold shadow-sm ring-2 ring-background tabular-nums",
            isCompleted
              ? "bg-emerald-600 text-white"
              : isError
              ? "bg-destructive text-destructive-foreground"
              : "bg-primary text-primary-foreground"
          )}
        >
          {isCompleted ? (
            <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
          ) : isError ? (
            <AlertCircle className="h-3 w-3" aria-hidden="true" />
          ) : (
            `${pct}%`
          )}
        </span>
      </motion.button>
    </div>
  );
};

export default LiveGenerationOrb;
