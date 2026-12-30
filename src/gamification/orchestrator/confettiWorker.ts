// src/gamification/orchestrator/confettiWorker.ts
// Déporte la physique des particules canvas-confetti sur un Web Worker dédié (zéro frame drop mobile).

import confetti, { type CreateTypes, type Options as ConfettiOptions } from "canvas-confetti";

export interface ScheduledConfettiBurst {
  delayMs: number;
  options: ConfettiOptions;
}

let workerCanvas: HTMLCanvasElement | null = null;
let workerInstance: CreateTypes | null = null;
const activeTimers = new Set<ReturnType<typeof setTimeout>>();

function getOffscreenConfetti(): CreateTypes | null {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return null;
  }
  if (workerInstance) return workerInstance;
  try {
    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    canvas.style.cssText =
      "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:95;";
    document.body.appendChild(canvas);
    try {
      workerInstance = confetti.create(canvas, { resize: true, useWorker: true });
      workerCanvas = canvas;
      return workerInstance;
    } catch {
      canvas.remove();
      return null;
    }
  } catch {
    workerCanvas?.remove();
    workerCanvas = null;
    return null;
  }
}

export function fireStudioConfetti(
  bursts: ScheduledConfettiBurst[],
  options?: { reducedMotion?: boolean; emitter?: (opts: ConfettiOptions) => void }
): () => void {
  const reduced =
    options?.reducedMotion ??
    (typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  if (reduced) {
    return () => {};
  }

  const fire = options?.emitter ?? getOffscreenConfetti();
  if (!fire) return () => {};

  const localTimers: Array<ReturnType<typeof setTimeout>> = [];
  let cancelled = false;

  for (const b of bursts) {
    if (b.delayMs <= 0) {
      try {
        void fire({ ...b.options, disableForReducedMotion: true });
      } catch {
        // Ignore en environnement headless sans canvas 2D
      }
    } else {
      const id = setTimeout(() => {
        activeTimers.delete(id);
        if (!cancelled) {
          try {
            void fire({ ...b.options, disableForReducedMotion: true });
          } catch {
            // Ignore en environnement headless sans canvas 2D
          }
        }
      }, b.delayMs);
      localTimers.push(id);
      activeTimers.add(id);
    }
  }

  return () => {
    cancelled = true;
    localTimers.forEach((id) => {
      clearTimeout(id);
      activeTimers.delete(id);
    });
    localTimers.length = 0;
  };
}

export function disposeConfettiWorker(): void {
  activeTimers.forEach((id) => clearTimeout(id));
  activeTimers.clear();
  try {
    workerInstance?.reset();
  } catch {
    // Ignore si le worker est déjà terminé
  }
  workerCanvas?.remove();
  workerCanvas = null;
  workerInstance = null;
}
