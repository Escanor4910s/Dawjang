import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export type GenerationJobKind = "qcm" | "summary";
export type GenerationJobStatus = "running" | "completed" | "error" | "cancelled";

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
}

const SOUND_STORAGE_KEY = "dawjang_generation_sound_enabled_v1";
const ORIGINAL_TITLE =
  typeof document !== "undefined"
    ? document.title || "DawJang · Studio Académique"
    : "DawJang · Studio Académique";

type Listener = () => void;

class GenerationTrackerStore {
  private jobs: TrackedGenerationJob[] = [];
  private listeners = new Set<Listener>();
  private soundEnabled = true;
  private originalFaviconHref: string | null = null;
  private titleRestoreTimer: ReturnType<typeof setTimeout> | null = null;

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

  private emit() {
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
  }): string {
    const now = Date.now();
    this.requestNotificationPermission();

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
    };

    // Keep latest 6 jobs; replace any existing with same id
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
      >
    >
  ) {
    let changed = false;
    this.jobs = this.jobs.map((job) => {
      if (job.id !== id || job.status !== "running") return job;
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
        stepLabel:
          patch?.stepLabel ||
          (job.kind === "qcm" ? "Série QCM prête" : "Résumé complet prêt"),
        etaSeconds: 0,
        updatedAt: now,
        finishedAt: now,
        onCancel: undefined,
      };
      return completedJob;
    });

    if (completedJob) {
      this.emit();
      this.playSoftChime("success");
      this.sendOsNotification(completedJob);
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
        stepLabel: "Échec de génération",
        errorMessage,
        updatedAt: now,
        finishedAt: now,
        onCancel: undefined,
      };
      return failedJob;
    });

    if (failedJob) {
      this.emit();
      this.sendOsNotification(failedJob);
    }
  }

  cancelJob(id: string) {
    const target = this.jobs.find((j) => j.id === id);
    if (target?.onCancel) {
      try {
        target.onCancel();
      } catch {
        // ignore cancel handler error
      }
    }
    this.jobs = this.jobs.filter((j) => j.id !== id);
    this.emit();
  }

  dismissJob(id: string) {
    this.jobs = this.jobs.filter((j) => j.id !== id);
    this.emit();
  }

  clearFinished() {
    this.jobs = this.jobs.filter((j) => j.status === "running");
    this.emit();
  }

  private playSoftChime(tone: "success" | "error") {
    if (!this.soundEnabled || typeof window === "undefined") return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const notes = tone === "success" ? [523.25, 659.25, 783.99] : [330, 261.63];

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.085);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.085);
        gain.gain.exponentialRampToValueAtTime(0.055, now + idx * 0.085 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.085 + 0.34);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.085);
        osc.stop(now + idx * 0.085 + 0.36);
      });

      setTimeout(() => {
        ctx.close().catch(() => {});
      }, 900);
    } catch {
      // Browser autoplay policy blocked audio without gesture — safely ignore
    }
  }

  private sendOsNotification(job: TrackedGenerationJob) {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (!document.hidden) return;
    if (Notification.permission !== "granted") return;

    try {
      const isOk = job.status === "completed";
      const heading = isOk
        ? job.kind === "qcm"
          ? "DawJang · Série QCM prête"
          : "DawJang · Résumé terminé"
        : "DawJang · Génération interrompue";

      const body = isOk
        ? `${job.title} est disponible. Cliquez pour ouvrir.`
        : job.errorMessage || "Réessayez depuis votre atelier.";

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

  private setDynamicFavicon(pct: number | null, state: "running" | "done" | "reset") {
    if (typeof document === "undefined") return;
    let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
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

    const r = 13;
    const c = 2 * Math.PI * r;
    const offset = c * (1 - Math.max(0, Math.min(100, pct)) / 100);
    const stroke = state === "done" ? "#14533E" : "#D96B43";
    const centerMark =
      state === "done"
        ? `<path d="M11 16.5 L14.5 20 L21.5 12.5" stroke="#14533E" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`
        : `<circle cx="16" cy="16" r="4" fill="#D96B43"/>`;

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="15" fill="#FAF8F5"/><circle cx="16" cy="16" r="${r}" fill="none" stroke="#E5DEC9" stroke-width="3"/><circle cx="16" cy="16" r="${r}" fill="none" stroke="${stroke}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" transform="rotate(-90 16 16)"/>${centerMark}</svg>`;
    link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }

  private syncBrowserChrome() {
    if (typeof document === "undefined") return;
    const running = this.jobs.filter((j) => j.status === "running");

    if (running.length > 0) {
      const lead = running[0];
      const tag = lead.kind === "qcm" ? "QCM" : "Résumé";
      document.title = `[${lead.pct}%] ${tag} · DawJang`;
      this.setDynamicFavicon(lead.pct, "running");
      return;
    }

    const latestDone = this.jobs.find((j) => j.status === "completed");
    if (latestDone) {
      const tag = latestDone.kind === "qcm" ? "QCM prêt" : "Résumé prêt";
      document.title = `✓ ${tag} · DawJang`;
      this.setDynamicFavicon(100, "done");

      if (this.titleRestoreTimer) clearTimeout(this.titleRestoreTimer);
      this.titleRestoreTimer = setTimeout(() => {
        if (this.jobs.every((j) => j.status !== "running")) {
          document.title = ORIGINAL_TITLE;
          this.setDynamicFavicon(null, "reset");
        }
      }, 15000);
      return;
    }

    document.title = ORIGINAL_TITLE;
    this.setDynamicFavicon(null, "reset");
  }
}

export const generationTracker = new GenerationTrackerStore();

interface GenerationTrackerContextValue {
  jobs: TrackedGenerationJob[];
  runningJobs: TrackedGenerationJob[];
  hasActiveGeneration: boolean;
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;
  cancelJob: (id: string) => void;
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

  const cancelJob = useCallback((id: string) => {
    generationTracker.cancelJob(id);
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
    () => jobs.filter((j) => j.status === "running"),
    [jobs]
  );

  const value = useMemo<GenerationTrackerContextValue>(
    () => ({
      jobs,
      runningJobs,
      hasActiveGeneration: runningJobs.length > 0,
      soundEnabled,
      setSoundEnabled,
      cancelJob,
      dismissJob,
      clearFinished,
      requestNotificationPermission,
    }),
    [
      jobs,
      runningJobs,
      soundEnabled,
      setSoundEnabled,
      cancelJob,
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
