// src/lib/dragonAudio.ts
// Chaîne Web Audio API chaleureuse (compresseur + filtre passe-bas 4200 Hz + double oscillateur
// harmonique + impulsion foley filtrée) avec déblocage propre sur geste utilisateur (iOS/Safari).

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

let sharedCtx: AudioContext | null = null;
let masterBus: {
  filter: BiquadFilterNode;
  comp: DynamicsCompressorNode;
  gain: GainNode;
} | null = null;
let noiseBuffer: AudioBuffer | null = null;

export function isDragonSoundEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const saved = window.localStorage.getItem(DRAGON_SOUND_STORAGE_KEY);
    return saved !== "false" && saved !== "0";
  } catch {
    return true;
  }
}

export function setDragonSoundEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      DRAGON_SOUND_STORAGE_KEY,
      enabled ? "true" : "false"
    );
    window.dispatchEvent(
      new CustomEvent(DRAGON_SOUND_CHANGED_EVENT, { detail: { enabled } })
    );
  } catch {
    // Ignore storage quota errors
  }
}

function ensureAudioGraph(): { ctx: AudioContext; out: AudioNode } | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;

  if (!sharedCtx) {
    try {
      sharedCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === "suspended") {
    sharedCtx.resume().catch(() => {});
  }
  if (!masterBus) {
    const filter = sharedCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 4200;
    filter.Q.value = 0.7;

    const comp = sharedCtx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 18;
    comp.ratio.value = 4;

    const gain = sharedCtx.createGain();
    gain.gain.value = 0.9;

    filter.connect(comp);
    comp.connect(gain);
    gain.connect(sharedCtx.destination);
    masterBus = { filter, comp, gain };
  }
  return { ctx: sharedCtx, out: masterBus.filter };
}

/** À appeler une fois sur le premier pointerdown/keydown pour débloquer iOS/Safari. */
export function unlockDragonAudio(): void {
  ensureAudioGraph();
}

function playWarmNote(
  ctx: AudioContext,
  out: AudioNode,
  freq: number,
  startOffset: number,
  duration: number,
  gainPeak: number,
  options?: { freqEnd?: number; shimmer?: boolean }
) {
  const t0 = ctx.currentTime + 0.01 + startOffset;
  const oscMain = ctx.createOscillator();
  const oscSub = ctx.createOscillator();
  const env = ctx.createGain();

  oscMain.type = "triangle";
  oscSub.type = "sine";
  oscMain.frequency.setValueAtTime(freq, t0);
  oscSub.frequency.setValueAtTime(
    options?.shimmer ? freq * 2 : freq * 1.004,
    t0
  );

  if (options?.freqEnd) {
    const target = Math.max(45, options.freqEnd);
    oscMain.frequency.exponentialRampToValueAtTime(target, t0 + duration);
    oscSub.frequency.exponentialRampToValueAtTime(
      options?.shimmer ? target * 2 : target * 1.004,
      t0 + duration
    );
  }

  const subGain = ctx.createGain();
  subGain.gain.value = options?.shimmer ? 0.22 : 0.45;

  const peak = Math.max(0.004, Math.min(0.22, gainPeak));
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(peak, t0 + 0.014);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  oscMain.connect(env);
  oscSub.connect(subGain);
  subGain.connect(env);
  env.connect(out);

  oscMain.start(t0);
  oscSub.start(t0);
  oscMain.stop(t0 + duration + 0.03);
  oscSub.stop(t0 + duration + 0.03);
}

function playNoisePop(
  ctx: AudioContext,
  out: AudioNode,
  startOffset: number,
  duration: number,
  cutoffHz: number,
  gainPeak: number
) {
  if (!noiseBuffer) {
    noiseBuffer = ctx.createBuffer(
      1,
      Math.floor(ctx.sampleRate * 0.2),
      ctx.sampleRate
    );
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;

  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = cutoffHz;
  bp.Q.value = 1.6;

  const env = ctx.createGain();
  const t0 = ctx.currentTime + 0.01 + startOffset;
  env.gain.setValueAtTime(gainPeak, t0);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

  src.connect(bp);
  bp.connect(env);
  env.connect(out);

  src.start(t0);
  src.stop(t0 + duration + 0.02);
}

export function playDragonSound(
  cue: DragonSoundCue,
  options?: { comboStep?: number; force?: boolean }
): boolean {
  if (!options?.force && !isDragonSoundEnabled()) return false;
  const graph = ensureAudioGraph();
  if (!graph) return false;
  const { ctx, out } = graph;

  try {
    switch (cue) {
      case "tap":
        playWarmNote(ctx, out, 440, 0, 0.08, 0.09, { freqEnd: 660 });
        break;
      case "click":
        playNoisePop(ctx, out, 0, 0.035, 1600, 0.05);
        playWarmNote(ctx, out, 520, 0, 0.05, 0.04, { freqEnd: 360 });
        break;
      case "xp":
        playWarmNote(ctx, out, 523.25, 0, 0.13, 0.09);
        playWarmNote(ctx, out, 783.99, 0.065, 0.24, 0.11, { shimmer: true });
        break;
      case "combo": {
        const semitones = Math.max(0, Math.min(10, (options?.comboStep || 3) - 3));
        const mul = Math.pow(2, semitones / 12);
        playWarmNote(ctx, out, 587.33 * mul, 0, 0.11, 0.09);
        playWarmNote(ctx, out, 739.99 * mul, 0.055, 0.14, 0.1);
        playWarmNote(ctx, out, 880 * mul, 0.11, 0.28, 0.12, { shimmer: true });
        break;
      }
      case "session":
        playWarmNote(ctx, out, 523.25, 0, 0.15, 0.09);
        playWarmNote(ctx, out, 659.25, 0.08, 0.17, 0.1);
        playWarmNote(ctx, out, 783.99, 0.16, 0.2, 0.11);
        playWarmNote(ctx, out, 1046.5, 0.24, 0.42, 0.13, { shimmer: true });
        playNoisePop(ctx, out, 0.22, 0.09, 2600, 0.045);
        break;
      case "badge":
        playWarmNote(ctx, out, 587.33, 0, 0.16, 0.09);
        playWarmNote(ctx, out, 880, 0.09, 0.22, 0.11);
        playWarmNote(ctx, out, 1174.66, 0.18, 0.5, 0.13, { shimmer: true });
        playNoisePop(ctx, out, 0.17, 0.12, 3200, 0.055);
        break;
      case "levelUp":
      case "evolution": {
        const notes =
          cue === "evolution"
            ? [261.63, 392, 523.25, 659.25, 783.99, 1046.5, 1318.5]
            : [392, 523.25, 659.25, 783.99, 1046.5];
        notes.forEach((n, idx) => {
          playWarmNote(
            ctx,
            out,
            n,
            idx * 0.075,
            idx === notes.length - 1 ? 0.65 : 0.22,
            0.09 + idx * 0.008,
            { shimmer: idx >= notes.length - 2 }
          );
        });
        playNoisePop(ctx, out, (notes.length - 1) * 0.075, 0.16, 2900, 0.06);
        break;
      }
      case "juryStamp":
        playNoisePop(ctx, out, 0, 0.07, 420, 0.14);
        playWarmNote(ctx, out, 146.83, 0, 0.22, 0.14, { freqEnd: 68 });
        playWarmNote(ctx, out, 523.25, 0.15, 0.24, 0.09);
        playWarmNote(ctx, out, 783.99, 0.23, 0.45, 0.11, { shimmer: true });
        break;
      case "clash":
        playNoisePop(ctx, out, 0, 0.08, 1900, 0.1);
        playWarmNote(ctx, out, 220, 0, 0.18, 0.12, { freqEnd: 98 });
        playWarmNote(ctx, out, 659.25, 0.08, 0.34, 0.11, { shimmer: true });
        break;
      case "encourage":
        playWarmNote(ctx, out, 392, 0, 0.15, 0.065);
        playWarmNote(ctx, out, 349.23, 0.11, 0.22, 0.055);
        break;
      case "skeptical":
        playWarmNote(ctx, out, 392, 0, 0.14, 0.06, { freqEnd: 330 });
        break;
      case "proud":
        playWarmNote(ctx, out, 440, 0, 0.13, 0.08);
        playWarmNote(ctx, out, 554.37, 0.07, 0.24, 0.09, { shimmer: true });
        break;
    }
    return true;
  } catch {
    return false;
  }
}
