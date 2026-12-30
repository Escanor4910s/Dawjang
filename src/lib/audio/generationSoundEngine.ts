import type { GenerationJobKind } from "@/contexts/GenerationTrackerContext";

type GenerationSoundCue = "complete" | "pause" | "resume" | "cancel" | "error";

const COMPLETE_CHORDS: Record<
  GenerationJobKind,
  Array<{ freq: number; delay: number; peak: number; decay: number; type: OscillatorType }>
> = {
  qcm: [
    { freq: 698.46, delay: 0, peak: 0.052, decay: 0.42, type: "sine" },
    { freq: 1046.5, delay: 0.085, peak: 0.048, decay: 0.56, type: "sine" },
  ],
  summary: [
    { freq: 587.33, delay: 0, peak: 0.048, decay: 0.62, type: "sine" },
    { freq: 880.0, delay: 0.11, peak: 0.04, decay: 0.78, type: "sine" },
  ],
  exam: [
    { freq: 659.25, delay: 0, peak: 0.055, decay: 0.52, type: "triangle" },
    { freq: 987.77, delay: 0.09, peak: 0.045, decay: 0.72, type: "sine" },
  ],
  flashcards: [
    { freq: 783.99, delay: 0, peak: 0.046, decay: 0.36, type: "sine" },
    { freq: 1174.66, delay: 0.075, peak: 0.04, decay: 0.5, type: "sine" },
  ],
  smart_flashcards: [
    { freq: 783.99, delay: 0, peak: 0.048, decay: 0.34, type: "sine" },
    { freq: 987.77, delay: 0.065, peak: 0.042, decay: 0.4, type: "sine" },
    { freq: 1174.66, delay: 0.13, peak: 0.038, decay: 0.52, type: "sine" },
  ],
};

class GenerationSoundEngine {
  private ctx: AudioContext | null = null;
  private unlocked = false;

  constructor() {
    if (typeof window !== "undefined") {
      const unlock = () => {
        this.ensureContext(true);
        if (this.unlocked) {
          window.removeEventListener("pointerdown", unlock);
          window.removeEventListener("keydown", unlock);
        }
      };
      window.addEventListener("pointerdown", unlock, { passive: true });
      window.addEventListener("keydown", unlock, { passive: true });
    }
  }

  private ensureContext(fromGesture = false): AudioContext | null {
    if (typeof window === "undefined") return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended" && fromGesture) {
        void this.ctx.resume().then(() => {
          this.unlocked = true;
        });
      } else if (this.ctx.state === "running") {
        this.unlocked = true;
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public play(cue: GenerationSoundCue, kind: GenerationJobKind = "qcm") {
    const ctx = this.ensureContext(false);
    if (!ctx) return;
    if (ctx.state === "suspended") {
      ctx.resume().then(() => this.trigger(ctx, cue, kind)).catch(() => {});
      return;
    }
    this.trigger(ctx, cue, kind);
  }

  private trigger(ctx: AudioContext, cue: GenerationSoundCue, kind: GenerationJobKind) {
    if (cue === "complete") {
      this.playChord(ctx, COMPLETE_CHORDS[kind] || COMPLETE_CHORDS.qcm);
    } else if (cue === "pause") {
      this.playTick(ctx, 420, 300);
    } else if (cue === "resume") {
      this.playTick(ctx, 320, 480);
    } else if (cue === "cancel") {
      this.playTick(ctx, 340, 210);
    } else if (cue === "error") {
      this.playError(ctx);
    }
  }

  private playChord(
    ctx: AudioContext,
    notes: Array<{ freq: number; delay: number; peak: number; decay: number; type: OscillatorType }>
  ) {
    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2600, now);
    filter.frequency.exponentialRampToValueAtTime(920, now + 0.85);
    filter.connect(ctx.destination);

    for (const n of notes) {
      const start = now + n.delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = n.type;
      osc.frequency.setValueAtTime(n.freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(n.peak, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + n.decay);
      osc.connect(gain);
      gain.connect(filter);
      osc.start(start);
      osc.stop(start + n.decay + 0.03);
    }
  }

  private playTick(ctx: AudioContext, startHz: number, endHz: number) {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(endHz, now + 0.045);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.036, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  private playError(ctx: AudioContext) {
    const now = ctx.currentTime;
    [246.94, 196.0].forEach((freq, i) => {
      const start = now + i * 0.1;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.04, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.16);
    });
  }
}

export const generationSound = new GenerationSoundEngine();
