import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { generationSound } from "@/lib/audio/generationSoundEngine";
import { ORB_ENGINE_PRESETS } from "@/components/generation/orbPresets";

export type GenerationJobKind =
  | "qcm"
  | "summary"
  | "exam"
  | "flashcards"
  | "smart_flashcards";

export type GenerationJobStatus =
  | "running"
  | "paused"
  | "completed"
  | "error"
  | "cancelled";

export interface TrackedGenerationJob {
  id: string;
  kind: GenerationJobKind;
  title: string;
  stepLabel: string;
  pct: number;
  readyCount?: number;
  targetCount?: number;
  etaSeconds?: number;
  status: GenerationJobStatus;
  targetRoute: string;
  targetState?: Record<string, unknown>;
  errorMessage?: string;
  startedAt: number;
  updatedAt: number;
  finishedAt?: number;
  onCancel?: () => void;
  onPause?: () => void;
  onResume?: () => void;
  onRetry?: () => void;
}

export function getGenerationKindLabel(kind: GenerationJobKind): string {
  switch (kind) {
    case "qcm":
      return "QCM";
    case "summary":
      return "Résumé";
    case "exam":
      return "Examen";
    case "flashcards":
      return "Flashcards";
    case "smart_flashcards":
      return "Smart Cards";
  }
}

function getCompletedStepLabel(kind: GenerationJobKind): string {
  switch (kind) {
    case "qcm":
      return "Série QCM prête";
    case "summary":
      return "Résumé complet prêt";
    case "exam":
      return "Sujet d'épreuve prêt";
    case "flashcards":
      return "Fiches prêtes";
    case "smart_flashcards":
      return "Deck interactif prêt";
  }
}

const SOUND_STORAGE_KEY = "dawjang_generation_sound_enabled_v1";
export const AUTO_DISMISS_COMPLETED_MS = 3800;
export const AUTO_DISMISS_ERROR_MS = 8500;

const ORIGINAL_TITLE =
  typeof document !== "undefined" ? document.title || "DawJang" : "DawJang";

type Listener = () => void;

class GenerationTrackerStore {
  private jobs: TrackedGenerationJob[] = [];
  private listeners = new Set<Listener>();
  private soundEnabled = true;
  private originalFaviconHref: string | null = null;
  private titleRestoreTimer: ReturnType<typeof setTimeout> | null = null;
  private autoDismissTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private creepTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem(SOUND_STORAGE_KEY);
        if (saved === "false") this.soundEnabled = false;
      } catch {
        // ignore storage errors
      }
      const existingIcon = document.querySelector<HTMLLinkElement>("link[rel*='icon']");
      this.originalFaviconHref = existingIcon?.href || null;
    }
  }

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private clearAutoDismiss(id: string) {
    const existing = this.autoDismissTimers.get(id);
    if (existing) {
      clearTimeout(existing);
      this.autoDismissTimers.delete(id);
    }
  }

  private scheduleAutoDismiss(id: string, delayMs: number) {
    this.clearAutoDismiss(id);
    const timer = setTimeout(() => {
      this.autoDismissTimers.delete(id);
      this.dismissJob(id);
    }, delayMs);
    this.autoDismissTimers.set(id, timer);
  }

  /**
   * Asymptote douce anti-gel : évite qu'un appel IA long fige la jauge à 22 % pendant 20 s.
   * Ne dépasse jamais 92 % et ne bouge jamais lorsque le job est en pause.
   */
  private syncCreepTicker() {
    const hasRunning = this.jobs.some((j) => j.status === "running");
    if (hasRunning && !this.creepTimer) {
      this.creepTimer = setInterval(() => {
        const now = Date.now();
        let mutated = false;
        this.jobs = this.jobs.map((job) => {
          if (job.status !== "running") return job;
          if (job.pct >= 92 || now - job.updatedAt < 2200) return job;
          const remaining = 92 - job.pct;
          const step = remaining > 25 ? 2 : 1;
          mutated = true;
          return {
            ...job,
            pct: Math.min(92, job.pct + step),
            etaSeconds:
              job.etaSeconds !== undefined && job.etaSeconds > 2
                ? job.etaSeconds - 2
                : job.etaSeconds,
            updatedAt: now,
          };
        });
        if (mutated) this.emit();
      }, 2400);
    } else if (!hasRunning && this.creepTimer) {
      clearInterval(this.creepTimer);
      this.creepTimer = null;
    }
  }

  private emit() {
    this.syncCreepTicker();
    this.syncBrowserChrome();
    this.listeners.forEach((fn) => fn());
  }

  getSnapshot(): TrackedGenerationJob[] {
    return this.jobs;
  }

  isSoundEnabled(): boolean {
    return this.soundEnabled;
  }

  setSoundEnabled(enabled: boolean) {
    this.soundEnabled = enabled;
    try {
      localStorage.setItem(SOUND_STORAGE_KEY, String(enabled));
    } catch {
      // ignore
    }
    this.emit();
  }

  requestNotificationPermission() {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
  }

  startJob(input: {
    id: string;
    kind: GenerationJobKind;
    title: string;
    stepLabel: string;
    pct?: number;
    readyCount?: number;
    targetCount?: number;
    etaSeconds?: number;
    targetRoute: string;
    targetState?: Record<string, unknown>;
    onCancel?: () => void;
    onPause?: () => void;
    onResume?: () => void;
    onRetry?: () => void;
  }): string {
    const now = Date.now();
    this.clearAutoDismiss(input.id);

    const nextJob: TrackedGenerationJob = {
      id: input.id,
      kind: input.kind,
      title: input.title,
      stepLabel: input.stepLabel,
      pct: Math.max(4, Math.min(99, input.pct ?? 8)),
      readyCount: input.readyCount,
      targetCount: input.targetCount,
      etaSeconds: input.etaSeconds,
      status: "running",
      targetRoute: input.targetRoute,
      targetState: input.targetState,
      startedAt: now,
      updatedAt: now,
      onCancel: input.onCancel,
      onPause: input.onPause,
      onResume: input.onResume,
      onRetry: input.onRetry,
    };

    this.jobs = [nextJob, ...this.jobs.filter((j) => j.id !== input.id)].slice(0, 6);
    if (this.titleRestoreTimer) {
      clearTimeout(this.titleRestoreTimer);
      this.titleRestoreTimer = null;
    }
    this.emit();
    return input.id;
  }

  updateJob(
    id: string,
    patch: Partial<
      Pick<
        TrackedGenerationJob,
        | "title"
        | "stepLabel"
        | "pct"
        | "readyCount"
        | "targetCount"
        | "etaSeconds"
        | "targetRoute"
        | "targetState"
        | "onCancel"
        | "onPause"
        | "onResume"
        | "onRetry"
      >
    >
  ) {
    let changed = false;
    this.jobs = this.jobs.map((job) => {
      if (job.id !== id || (job.status !== "running" && job.status !== "paused")) {
        return job;
      }
      changed = true;
      return {
        ...job,
        ...patch,
        pct:
          patch.pct !== undefined
            ? Math.max(job.pct, Math.min(99, Math.round(patch.pct)))
            : job.pct,
        updatedAt: Date.now(),
      };
    });
    if (changed) this.emit();
  }

  pauseJob(id: string) {
    let paused = false;
    this.jobs = this.jobs.map((job) => {
      if (job.id !== id || job.status !== "running" || !job.onPause) return job;
      paused = true;
      try {
        job.onPause();
      } catch {
        // ignore handler error
      }
      return {
        ...job,
        status: "paused",
        stepLabel: "En pause — prêt à reprendre",
        updatedAt: Date.now(),
      };
    });
    if (paused) {
      if (this.soundEnabled) generationSound.play("pause");
      this.emit();
    }
  }

  resumeJob(id: string) {
    let resumed = false;
    this.jobs = this.jobs.map((job) => {
      if (job.id !== id || job.status !== "paused" || !job.onResume) return job;
      resumed = true;
      try {
        job.onResume();
      } catch {
        // ignore handler error
      }
      return {
        ...job,
        status: "running",
        stepLabel: "Reprise de la génération…",
        updatedAt: Date.now(),
      };
    });
    if (resumed) {
      if (this.soundEnabled) generationSound.play("resume");
      this.emit();
    }
  }

  retryJob(id: string) {
    const target = this.jobs.find((j) => j.id === id);
    if (!target?.onRetry) return;
    const handler = target.onRetry;
    this.dismissJob(id);
    try {
      handler();
    } catch {
      // ignore retry handler error
    }
  }

  completeJob(
    id: string,
    patch?: {
      title?: string;
      stepLabel?: string;
      readyCount?: number;
      targetCount?: number;
      targetRoute?: string;
      targetState?: Record<string, unknown>;
    }
  ) {
    let completedJob: TrackedGenerationJob | null = null;
    const now = Date.now();
    this.jobs = this.jobs.map((job) => {
      if (job.id !== id) return job;
      completedJob = {
        ...job,
        ...patch,
        pct: 100,
        status: "completed",
        stepLabel: patch?.stepLabel || getCompletedStepLabel(job.kind),
        etaSeconds: 0,
        updatedAt: now,
        finishedAt: now,
        onCancel: undefined,
        onPause: undefined,
        onResume: undefined,
      };
      return completedJob;
    });

    const finished = completedJob as TrackedGenerationJob | null;
    if (finished) {
      this.emit();
      if (this.soundEnabled) generationSound.play("complete", finished.kind);
      this.sendOsNotification(finished);
      this.scheduleAutoDismiss(id, AUTO_DISMISS_COMPLETED_MS);
    }
  }

  failJob(id: string, errorMessage: string) {
    let failedJob: TrackedGenerationJob | null = null;
    const now = Date.now();
    this.jobs = this.jobs.map((job) => {
      if (job.id !== id) return job;
      failedJob = {
        ...job,
        status: "error",
        stepLabel: "Génération interrompue",
        errorMessage,
        updatedAt: now,
        finishedAt: now,
        onCancel: undefined,
        onPause: undefined,
        onResume: undefined,
      };
      return failedJob;
    });

    if (failedJob) {
      this.emit();
      if (this.soundEnabled) generationSound.play("error");
      this.sendOsNotification(failedJob);
      this.scheduleAutoDismiss(id, AUTO_DISMISS_ERROR_MS);
    }
  }

  cancelJob(id: string) {
    this.clearAutoDismiss(id);
    const target = this.jobs.find((j) => j.id === id);
    if (target?.onCancel) {
      try {
        target.onCancel();
      } catch {
        // ignore cancel handler error
      }
    }
    this.jobs = this.jobs.filter((j) => j.id !== id);
    if (this.soundEnabled && target) generationSound.play("cancel");
    this.emit();
  }

  dismissJob(id: string) {
    this.clearAutoDismiss(id);
    const next = this.jobs.filter((j) => j.id !== id);
    if (next.length === this.jobs.length) return;
    this.jobs = next;
    this.emit();
  }

  clearFinished() {
    this.jobs.forEach((j) => {
      if (j.status !== "running" && j.status !== "paused") {
        this.clearAutoDismiss(j.id);
      }
    });
    this.jobs = this.jobs.filter(
      (j) => j.status === "running" || j.status === "paused"
    );
    this.emit();
  }

  private sendOsNotification(job: TrackedGenerationJob) {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (!document.hidden) return;
    if (Notification.permission !== "granted") return;

    try {
      const isOk = job.status === "completed";
      const heading = isOk
        ? `DawJang · ${getCompletedStepLabel(job.kind)}`
        : "DawJang · Génération interrompue";

      const body = isOk
        ? `${job.title} — cliquez pour ouvrir directement.`
        : job.errorMessage || "Cliquez pour revenir à l'atelier.";

      const notif = new Notification(heading, {
        body,
        tag: `dawjang-gen-${job.id}`,
        silent: !this.soundEnabled,
      });

      notif.onclick = () => {
        window.focus();
        window.dispatchEvent(
          new CustomEvent("dawjang-open-generated-job", {
            detail: {
              id: job.id,
              route: job.targetRoute,
              state: job.targetState,
            },
          })
        );
        notif.close();
      };
    } catch {
      // Ignore notification construction failure on restricted contexts
    }
  }

  private setDynamicFavicon(
    pct: number | null,
    state: "running" | "paused" | "done" | "reset",
    accentHex = "#D96B43"
  ) {
    if (typeof document === "undefined") return;
    let link = document.querySelector<HTMLLinkElement>("link[rel*='icon']");
    if (!link) {
      link = document.createElement("link");
      link.rel = "icon";
      document.head.appendChild(link);
    }

    if (state === "reset" || pct === null) {
      if (this.originalFaviconHref) {
        link.href = this.originalFaviconHref;
      }
      return;
    }

    const r = 12.5;
    const c = 2 * Math.PI * r;
    const offset = c * (1 - Math.max(0, Math.min(100, pct)) / 100);
    const stroke =
      state === "done" ? "#10B981" : state === "paused" ? "#71717A" : accentHex;
    const centerMark =
      state === "done"
        ? `<path d="M11 16.5 L14.5 20 L21.5 12.5" stroke="#10B981" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`
        : `<circle cx="16" cy="16" r="3.4" fill="${stroke}"/>`;

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="15" fill="#FAF8F5"/><circle cx="16" cy="16" r="${r}" fill="none" stroke="#E5DEC9" stroke-width="2.8"/><circle cx="16" cy="16" r="${r}" fill="none" stroke="${stroke}" stroke-width="2.8" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" transform="rotate(-90 16 16)"/>${centerMark}</svg>`;
    link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }

  private syncBrowserChrome() {
    if (typeof document === "undefined") return;
    const active = this.jobs.filter(
      (j) => j.status === "running" || j.status === "paused"
    );

    if (active.length > 0) {
      const lead = active[0];
      const tag = getGenerationKindLabel(lead.kind);
      const prefix = lead.status === "paused" ? "❚❚" : `${lead.pct}%`;
      const leadAccent = ORB_ENGINE_PRESETS[lead.kind]?.accentHex ?? "#D96B43";
      document.title = `[${prefix}] ${tag} · DawJang`;
      this.setDynamicFavicon(
        lead.pct,
        lead.status === "paused" ? "paused" : "running",
        leadAccent
      );
      return;
    }

    const latestDone = this.jobs.find((j) => j.status === "completed");
    if (latestDone) {
      const tag = getCompletedStepLabel(latestDone.kind);
      document.title = `✓ ${tag} · DawJang`;
      this.setDynamicFavicon(100, "done");

      if (this.titleRestoreTimer) clearTimeout(this.titleRestoreTimer);
      this.titleRestoreTimer = setTimeout(() => {
        if (this.jobs.every((j) => j.status !== "running" && j.status !== "paused")) {
          document.title = ORIGINAL_TITLE;
          this.setDynamicFavicon(null, "reset");
        }
      }, 4500);
      return;
    }

    document.title = ORIGINAL_TITLE;
    this.setDynamicFavicon(null, "reset");
  }
}

export const generationTracker = new GenerationTrackerStore();

/**
 * Helper léger pour ajouter une vraie pause coopérative entre lots dans les moteurs itératifs
 * (useQcmGeneration, ExamenBlanc, GenerateSummary).
 */
export function createCooperativePauseGate(signal?: AbortSignal) {
  let paused = false;
  let resumeResolver: (() => void) | null = null;

  const pause = () => {
    paused = true;
  };

  const resume = () => {
    paused = false;
    if (resumeResolver) {
      const fn = resumeResolver;
      resumeResolver = null;
      fn();
    }
  };

  const waitIfPaused = async () => {
    if (!paused || signal?.aborted) return;
    await new Promise<void>((resolve) => {
      const onAbort = () => {
        resumeResolver = null;
        resolve();
      };
      signal?.addEventListener("abort", onAbort, { once: true });
      resumeResolver = () => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      };
    });
  };

  return { pause, resume, waitIfPaused, isPaused: () => paused };
}

interface GenerationTrackerContextValue {
  jobs: TrackedGenerationJob[];
  runningJobs: TrackedGenerationJob[];
  hasActiveGeneration: boolean;
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;
  pauseJob: (id: string) => void;
  resumeJob: (id: string) => void;
  cancelJob: (id: string) => void;
  retryJob: (id: string) => void;
  dismissJob: (id: string) => void;
  clearFinished: () => void;
  requestNotificationPermission: () => void;
}

const GenerationTrackerContext = createContext<GenerationTrackerContextValue | null>(
  null
);

export const GenerationTrackerProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [jobs, setJobs] = useState<TrackedGenerationJob[]>(() =>
    generationTracker.getSnapshot()
  );
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() =>
    generationTracker.isSoundEnabled()
  );

  useEffect(() => {
    return generationTracker.subscribe(() => {
      setJobs([...generationTracker.getSnapshot()]);
      setSoundEnabledState(generationTracker.isSoundEnabled());
    });
  }, []);

  const setSoundEnabled = useCallback((enabled: boolean) => {
    generationTracker.setSoundEnabled(enabled);
  }, []);

  const pauseJob = useCallback((id: string) => {
    generationTracker.pauseJob(id);
  }, []);

  const resumeJob = useCallback((id: string) => {
    generationTracker.resumeJob(id);
  }, []);

  const cancelJob = useCallback((id: string) => {
    generationTracker.cancelJob(id);
  }, []);

  const retryJob = useCallback((id: string) => {
    generationTracker.retryJob(id);
  }, []);

  const dismissJob = useCallback((id: string) => {
    generationTracker.dismissJob(id);
  }, []);

  const clearFinished = useCallback(() => {
    generationTracker.clearFinished();
  }, []);

  const requestNotificationPermission = useCallback(() => {
    generationTracker.requestNotificationPermission();
  }, []);

  const runningJobs = useMemo(
    () => jobs.filter((j) => j.status === "running" || j.status === "paused"),
    [jobs]
  );

  const value = useMemo<GenerationTrackerContextValue>(
    () => ({
      jobs,
      runningJobs,
      hasActiveGeneration: runningJobs.some((j) => j.status === "running"),
      soundEnabled,
      setSoundEnabled,
      pauseJob,
      resumeJob,
      cancelJob,
      retryJob,
      dismissJob,
      clearFinished,
      requestNotificationPermission,
    }),
    [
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
    ]
  );

  return (
    <GenerationTrackerContext.Provider value={value}>
      {children}
    </GenerationTrackerContext.Provider>
  );
};

export function useGenerationTracker() {
  const ctx = useContext(GenerationTrackerContext);
  if (!ctx) {
    throw new Error(
      "useGenerationTracker must be used within GenerationTrackerProvider"
    );
  }
  return ctx;
}
