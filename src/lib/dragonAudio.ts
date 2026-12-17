// src/lib/dragonAudio.ts
// Synthétiseur Web Audio API sans latence (0 fichier MP3) pour la gamification Dragon DawJang.

export type DragonSoundCue =
  | "xp"
  | "combo"
  | "session"
  | "badge"
  | "levelUp"
  | "evolution"
  | "encourage"
  | "tap"
  | "click"
  | "skeptical"
  | "proud"
  | "clash"
  | "juryStamp";

export const DRAGON_SOUND_STORAGE_KEY = "dawjang_dragon_sound_enabled";
export const DRAGON_SOUND_CHANGED_EVENT = "dawjang-dragon-sound-changed";

let sharedAudioCtx: AudioContext | null = null;

export function isDragonSoundEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const saved = window.localStorage.getItem(DRAGON_SOUND_STORAGE_KEY);
    if (saved === "false" || saved === "0") return false;
    return true;
  } catch {
    return true;
  }
}

export function setDragonSoundEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DRAGON_SOUND_STORAGE_KEY, enabled ? "true" : "false");
    window.dispatchEvent(
      new CustomEvent(DRAGON_SOUND_CHANGED_EVENT, { detail: { enabled } })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === "suspended") {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

interface ToneNote {
  freq: number;
  start: number;
  duration: number;
  gain: number;
  type?: OscillatorType;
  freqEnd?: number;
}

function scheduleNotes(ctx: AudioContext, notes: ToneNote[]) {
  const baseTime = ctx.currentTime + 0.01;
  for (const n of notes) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = n.type || "triangle";
    osc.frequency.setValueAtTime(n.freq, baseTime + n.start);
    if (n.freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(40, n.freqEnd),
        baseTime + n.start + n.duration
      );
    }

    const peak = Math.max(0.002, Math.min(0.16, n.gain));
    env.gain.setValueAtTime(0.0001, baseTime + n.start);
    env.gain.linearRampToValueAtTime(peak, baseTime + n.start + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, baseTime + n.start + n.duration);

    osc.connect(env);
    env.connect(ctx.destination);

    osc.start(baseTime + n.start);
    osc.stop(baseTime + n.start + n.duration + 0.02);
  }
}

export function playDragonSound(
  cue: DragonSoundCue,
  options?: { comboStep?: number; force?: boolean }
): boolean {
  if (!options?.force && !isDragonSoundEnabled()) return false;
  const ctx = getAudioContext();
  if (!ctx) return false;

  try {
    switch (cue) {
      case "tap":
        scheduleNotes(ctx, [
          { freq: 480, freqEnd: 740, start: 0, duration: 0.085, gain: 0.065, type: "sine" },
        ]);
        break;

      case "xp":
        scheduleNotes(ctx, [
          { freq: 523.25, start: 0, duration: 0.11, gain: 0.07, type: "triangle" },
          { freq: 783.99, start: 0.07, duration: 0.17, gain: 0.08, type: "sine" },
        ]);
        break;

      case "combo": {
        const step = Math.max(0, Math.min(8, (options?.comboStep || 3) - 3));
        const ratio = Math.pow(2, step / 12);
        scheduleNotes(ctx, [
          { freq: 587.33 * ratio, start: 0, duration: 0.10, gain: 0.075, type: "triangle" },
          { freq: 739.99 * ratio, start: 0.06, duration: 0.11, gain: 0.08, type: "triangle" },
          { freq: 880.0 * ratio, start: 0.12, duration: 0.22, gain: 0.085, type: "sine" },
        ]);
        break;
      }

      case "session":
        scheduleNotes(ctx, [
          { freq: 523.25, start: 0, duration: 0.13, gain: 0.075, type: "triangle" },
          { freq: 659.25, start: 0.08, duration: 0.14, gain: 0.08, type: "triangle" },
          { freq: 783.99, start: 0.16, duration: 0.16, gain: 0.085, type: "sine" },
          { freq: 1046.5, start: 0.24, duration: 0.32, gain: 0.09, type: "sine" },
        ]);
        break;

      case "badge":
        scheduleNotes(ctx, [
          { freq: 587.33, start: 0, duration: 0.14, gain: 0.075, type: "triangle" },
          { freq: 739.99, start: 0.08, duration: 0.15, gain: 0.08, type: "triangle" },
          { freq: 880.0, start: 0.16, duration: 0.16, gain: 0.085, type: "sine" },
          { freq: 1174.66, start: 0.25, duration: 0.38, gain: 0.095, type: "sine" },
          { freq: 1760.0, start: 0.28, duration: 0.24, gain: 0.04, type: "sine" },
        ]);
        break;

      case "levelUp":
        scheduleNotes(ctx, [
          { freq: 261.63, start: 0, duration: 0.45, gain: 0.06, type: "sine" },
          { freq: 523.25, start: 0, duration: 0.14, gain: 0.08, type: "triangle" },
          { freq: 659.25, start: 0.09, duration: 0.14, gain: 0.085, type: "triangle" },
          { freq: 783.99, start: 0.18, duration: 0.16, gain: 0.09, type: "triangle" },
          { freq: 987.77, start: 0.27, duration: 0.18, gain: 0.085, type: "sine" },
          { freq: 1046.5, start: 0.36, duration: 0.52, gain: 0.105, type: "sine" },
          { freq: 1567.98, start: 0.40, duration: 0.36, gain: 0.045, type: "sine" },
        ]);
        break;

      case "evolution":
        scheduleNotes(ctx, [
          { freq: 196.0, start: 0, duration: 0.65, gain: 0.06, type: "sine" },
          { freq: 392.0, start: 0, duration: 0.15, gain: 0.075, type: "triangle" },
          { freq: 523.25, start: 0.09, duration: 0.15, gain: 0.08, type: "triangle" },
          { freq: 659.25, start: 0.18, duration: 0.15, gain: 0.085, type: "triangle" },
          { freq: 783.99, start: 0.27, duration: 0.16, gain: 0.09, type: "triangle" },
          { freq: 987.77, start: 0.36, duration: 0.18, gain: 0.09, type: "sine" },
          { freq: 1174.66, start: 0.45, duration: 0.22, gain: 0.095, type: "sine" },
          { freq: 1567.98, start: 0.54, duration: 0.62, gain: 0.105, type: "sine" },
        ]);
        break;

      case "encourage":
        scheduleNotes(ctx, [
          { freq: 349.23, start: 0, duration: 0.14, gain: 0.05, type: "sine" },
          { freq: 329.63, start: 0.11, duration: 0.18, gain: 0.045, type: "sine" },
        ]);
        break;

      case "click":
        scheduleNotes(ctx, [
          { freq: 620, freqEnd: 420, start: 0, duration: 0.075, gain: 0.045, type: "triangle" },
        ]);
        break;

      case "skeptical":
        scheduleNotes(ctx, [
          { freq: 392.0, freqEnd: 349.23, start: 0, duration: 0.12, gain: 0.045, type: "triangle" },
        ]);
        break;

      case "proud":
        scheduleNotes(ctx, [
          { freq: 440.0, start: 0, duration: 0.11, gain: 0.065, type: "triangle" },
          { freq: 554.37, start: 0.06, duration: 0.16, gain: 0.075, type: "sine" },
        ]);
        break;

      case "clash":
        scheduleNotes(ctx, [
          { freq: 185.0, freqEnd: 92.5, start: 0, duration: 0.16, gain: 0.09, type: "sawtooth" },
          { freq: 523.25, start: 0.04, duration: 0.12, gain: 0.075, type: "triangle" },
          { freq: 783.99, start: 0.09, duration: 0.24, gain: 0.085, type: "sine" },
        ]);
        break;

      case "juryStamp":
        scheduleNotes(ctx, [
          { freq: 146.83, freqEnd: 73.42, start: 0, duration: 0.19, gain: 0.10, type: "triangle" },
          { freq: 440.0, start: 0.14, duration: 0.14, gain: 0.075, type: "sine" },
          { freq: 659.25, start: 0.22, duration: 0.28, gain: 0.085, type: "sine" },
          { freq: 880.0, start: 0.30, duration: 0.34, gain: 0.07, type: "sine" },
        ]);
        break;
    }
    return true;
  } catch {
    return false;
  }
}
