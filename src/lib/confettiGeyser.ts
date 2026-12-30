// src/lib/confettiGeyser.ts
// Façade rétrocompatible Geyser de Confettis multi-salves :
// Délègue toute la physique particulaire à confettiWorker.ts (Web Worker off-main-thread, 60 FPS).

import type { Options as ConfettiOptions } from "canvas-confetti";
import {
  disposeConfettiWorker,
  fireStudioConfetti,
  type ScheduledConfettiBurst,
} from "@/gamification/orchestrator/confettiWorker";

export type ConfettiGeyserPreset =
  | "levelUp"
  | "evolution"
  | "combo"
  | "comboMajor"
  | "duelVictory"
  | "examHonors"
  | "examAdmis"
  | "badgeUnlock"
  | "badgeRare";

export type ConfettiEmitterFn = (options: ConfettiOptions) => void;

export interface ConfettiGeyserOptions {
  colors?: string[];
  reducedMotion?: boolean;
  /** Permet l'injection d'un émetteur factice dans les tests unitaires */
  emitter?: ConfettiEmitterFn;
}

const DEFAULT_STUDIO_COLORS = ["#28BE80", "#F5BD41", "#E36B42", "#52DA9F", "#FFF1B8"];
const DUEL_ARENA_COLORS = ["#F5BD41", "#E36B42", "#28BE80", "#F97316", "#FEF08A"];
const EXAM_HONORS_COLORS = ["#14533E", "#28BE80", "#F5BD41", "#FDE68A", "#FFFFFF"];

function buildBurstsForPreset(
  preset: ConfettiGeyserPreset,
  customColors?: string[]
): ScheduledConfettiBurst[] {
  const baseZ = 95;
  const studioColors =
    customColors && customColors.length > 0 ? customColors : DEFAULT_STUDIO_COLORS;

  switch (preset) {
    case "evolution":
    case "levelUp": {
      const isEvo = preset === "evolution";
      return [
        {
          delayMs: 0,
          options: {
            particleCount: isEvo ? 62 : 52,
            angle: 90,
            spread: 38,
            startVelocity: isEvo ? 66 : 62,
            gravity: 0.9,
            decay: 0.91,
            ticks: 240,
            scalar: 1.05,
            origin: { x: 0.5, y: 0.9 },
            colors: studioColors,
            shapes: ["square", "circle"],
            zIndex: baseZ,
          },
        },
        {
          delayMs: 170,
          options: {
            particleCount: isEvo ? 76 : 64,
            angle: 90,
            spread: 118,
            startVelocity: 44,
            gravity: 0.84,
            decay: 0.92,
            ticks: 260,
            scalar: 1.12,
            origin: { x: 0.5, y: 0.48 },
            colors: studioColors,
            shapes: ["star", "circle", "square"],
            zIndex: baseZ,
          },
        },
        {
          delayMs: 360,
          options: {
            particleCount: isEvo ? 36 : 28,
            angle: 78,
            spread: 52,
            startVelocity: 54,
            gravity: 0.92,
            ticks: 230,
            origin: { x: 0.36, y: 0.84 },
            colors: studioColors,
            shapes: ["star", "square"],
            zIndex: baseZ,
          },
        },
        {
          delayMs: 380,
          options: {
            particleCount: isEvo ? 36 : 28,
            angle: 102,
            spread: 52,
            startVelocity: 54,
            gravity: 0.92,
            ticks: 230,
            origin: { x: 0.64, y: 0.84 },
            colors: studioColors,
            shapes: ["star", "square"],
            zIndex: baseZ,
          },
        },
      ];
    }

    case "combo":
      return [
        {
          delayMs: 0,
          options: {
            particleCount: 30,
            angle: 90,
            spread: 54,
            startVelocity: 48,
            gravity: 0.95,
            ticks: 175,
            origin: { x: 0.5, y: 0.86 },
            colors: studioColors,
            zIndex: baseZ,
          },
        },
      ];

    case "comboMajor":
      return [
        {
          delayMs: 0,
          options: {
            particleCount: 44,
            angle: 90,
            spread: 44,
            startVelocity: 58,
            gravity: 0.9,
            ticks: 210,
            origin: { x: 0.5, y: 0.88 },
            colors: studioColors,
            shapes: ["star", "square", "circle"],
            zIndex: baseZ,
          },
        },
        {
          delayMs: 180,
          options: {
            particleCount: 48,
            angle: 90,
            spread: 108,
            startVelocity: 38,
            gravity: 0.86,
            ticks: 220,
            origin: { x: 0.5, y: 0.52 },
            colors: studioColors,
            zIndex: baseZ,
          },
        },
      ];

    case "duelVictory": {
      const colors =
        customColors && customColors.length > 0 ? customColors : DUEL_ARENA_COLORS;
      return [
        {
          delayMs: 0,
          options: {
            particleCount: 54,
            angle: 90,
            spread: 42,
            startVelocity: 64,
            gravity: 0.9,
            ticks: 230,
            origin: { x: 0.5, y: 0.9 },
            colors,
            shapes: ["star", "square"],
            zIndex: baseZ,
          },
        },
        {
          delayMs: 160,
          options: {
            particleCount: 42,
            angle: 68,
            spread: 58,
            startVelocity: 56,
            origin: { x: 0.28, y: 0.84 },
            colors,
            zIndex: baseZ,
          },
        },
        {
          delayMs: 220,
          options: {
            particleCount: 42,
            angle: 112,
            spread: 58,
            startVelocity: 56,
            origin: { x: 0.72, y: 0.84 },
            colors,
            zIndex: baseZ,
          },
        },
      ];
    }

    case "examHonors": {
      const colors =
        customColors && customColors.length > 0 ? customColors : EXAM_HONORS_COLORS;
      return [
        {
          delayMs: 0,
          options: {
            particleCount: 56,
            angle: 90,
            spread: 42,
            startVelocity: 62,
            gravity: 0.86,
            ticks: 250,
            origin: { x: 0.5, y: 0.9 },
            colors,
            shapes: ["star", "circle", "square"],
            zIndex: baseZ,
          },
        },
        {
          delayMs: 200,
          options: {
            particleCount: 68,
            angle: 90,
            spread: 114,
            startVelocity: 40,
            gravity: 0.82,
            ticks: 270,
            origin: { x: 0.5, y: 0.46 },
            colors,
            zIndex: baseZ,
          },
        },
      ];
    }

    case "examAdmis": {
      const colors =
        customColors && customColors.length > 0 ? customColors : EXAM_HONORS_COLORS;
      return [
        {
          delayMs: 0,
          options: {
            particleCount: 38,
            angle: 90,
            spread: 64,
            startVelocity: 48,
            gravity: 0.9,
            ticks: 210,
            origin: { x: 0.5, y: 0.82 },
            colors,
            zIndex: baseZ,
          },
        },
      ];
    }

    case "badgeRare":
      return [
        {
          delayMs: 0,
          options: {
            particleCount: 50,
            angle: 90,
            spread: 46,
            startVelocity: 58,
            gravity: 0.88,
            ticks: 230,
            origin: { x: 0.5, y: 0.88 },
            colors: studioColors,
            shapes: ["star", "circle"],
            zIndex: baseZ,
          },
        },
        {
          delayMs: 170,
          options: {
            particleCount: 58,
            angle: 90,
            spread: 120,
            startVelocity: 38,
            gravity: 0.84,
            ticks: 240,
            origin: { x: 0.5, y: 0.5 },
            colors: studioColors,
            shapes: ["star", "square"],
            zIndex: baseZ,
          },
        },
      ];

    case "badgeUnlock":
    default:
      return [
        {
          delayMs: 0,
          options: {
            particleCount: 36,
            angle: 90,
            spread: 86,
            startVelocity: 44,
            gravity: 0.9,
            ticks: 200,
            origin: { x: 0.5, y: 0.62 },
            colors: studioColors,
            shapes: ["star", "circle"],
            zIndex: baseZ,
          },
        },
      ];
  }
}

export function fireConfettiGeyser(
  preset: ConfettiGeyserPreset,
  options?: ConfettiGeyserOptions
): () => void {
  const bursts = buildBurstsForPreset(preset, options?.colors);
  return fireStudioConfetti(bursts, {
    reducedMotion: options?.reducedMotion,
    emitter: options?.emitter,
  });
}

export function cancelActiveConfettiGeysers(): void {
  disposeConfettiWorker();
}
