// src/lib/mobileMotion.ts
// Presets physiques calibrés (inspiration Linear / Family / Apple Spring) + haptique douce.

export const SPRING_SNAPPY = {
  type: "spring" as const,
  stiffness: 460,
  damping: 34,
  mass: 0.8,
};

export const SPRING_FLUID = {
  type: "spring" as const,
  stiffness: 380,
  damping: 32,
  mass: 0.9,
};

export const SPRING_SHEET = {
  type: "spring" as const,
  stiffness: 420,
  damping: 38,
  mass: 0.85,
};

export const EASE_EDITORIAL = [0.22, 1, 0.36, 1] as const;

export const TAP_SCALE = { scale: 0.96 };
export const TAP_STRONG = { scale: 0.92 };

/** Micro-retour haptique discret (Android Chrome / PWA, ignoré silencieusement sur iOS/desktop) */
export function triggerHaptic(pattern: "light" | "medium" | "success" = "light"): void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  try {
    if (pattern === "light") navigator.vibrate(8);
    else if (pattern === "medium") navigator.vibrate(14);
    else navigator.vibrate([10, 35, 16]);
  } catch {
    // ignore
  }
}
