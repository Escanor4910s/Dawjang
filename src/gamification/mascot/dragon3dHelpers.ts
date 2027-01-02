// src/gamification/mascot/dragon3dHelpers.ts
// Constantes et résolution pure des clips squelettiques 3D (zéro dépendance WebGL pour tests Node rapides).

export type Dragon3DAction =
  | "idle"
  | "celebrate"
  | "wrong"
  | "roar"
  | "focus"
  | "sleep";

/** Chemin auto-hébergé du décodeur Draco (100 % compatible CSP strict et PWA hors-ligne). */
export const DRAGON_DRACO_DECODER_PATH = "/draco/";

/** Sélectionne le clip d'animation glTF correspondant à la posture demandée avec repli propre vers Idle. */
export function resolveAnimationClipName(
  names: readonly string[],
  action: Dragon3DAction
): string | null {
  if (!names.length) return null;
  const lower = action.toLowerCase();
  return (
    names.find((n) => n.toLowerCase().includes(lower)) ||
    names.find((n) => n.toLowerCase().includes("idle")) ||
    names[0]
  );
}
