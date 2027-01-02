// src/gamification/mascot/dragonCustomizationStore.ts
// Persistance locale & synchronisation temps réel des équipements 3D et de la finition d'aura du Dragon.

import { useCallback, useEffect, useState } from "react";
import {
  getEquippedSlotsForLevel,
  type DragonEquipmentSlotId,
} from "@/gamification/mascot/dragonStageManifest";

export type DragonAuraFinishId = "emerald" | "amber" | "sapphire" | "imperial";

export interface DragonAuraFinishSpec {
  id: DragonAuraFinishId;
  label: string;
  swatchHex: string;
  gemHex: string;
  rimHex: string;
  glowHex: string;
  particleHex: string;
}

export const DRAGON_AURA_FINISHES: readonly DragonAuraFinishSpec[] = [
  {
    id: "emerald",
    label: "Émeraude",
    swatchHex: "#2BB67D",
    gemHex: "#34D399",
    rimHex: "#6EE7B7",
    glowHex: "#10B981",
    particleHex: "#FDE68A",
  },
  {
    id: "amber",
    label: "Ambre Solaire",
    swatchHex: "#E36B42",
    gemHex: "#F59E0B",
    rimHex: "#FDBA74",
    glowHex: "#E36B42",
    particleHex: "#FCD34D",
  },
  {
    id: "sapphire",
    label: "Saphir Nocturne",
    swatchHex: "#3B82F6",
    gemHex: "#60A5FA",
    rimHex: "#93C5FD",
    glowHex: "#2563EB",
    particleHex: "#BAE6FD",
  },
  {
    id: "imperial",
    label: "Or Impérial",
    swatchHex: "#F5BD41",
    gemHex: "#FBBF24",
    rimHex: "#FEF08A",
    glowHex: "#D97706",
    particleHex: "#FEF3C7",
  },
] as const;

export function getAuraFinishSpec(id: DragonAuraFinishId): DragonAuraFinishSpec {
  return (
    DRAGON_AURA_FINISHES.find((item) => item.id === id) ?? DRAGON_AURA_FINISHES[0]
  );
}

export interface DragonCustomizationState {
  /** Emplacements débloqués volontairement retirés par l'étudiant dans le Nid */
  disabledSlots: DragonEquipmentSlotId[];
  /** Finition chromatique de la gemme, des reflets et de l'aura 3D */
  auraFinish: DragonAuraFinishId;
}

const STORAGE_KEY = "dawjang_dragon_customization_v1";
export const DRAGON_CUSTOMIZATION_CHANGED_EVENT =
  "dawjang-dragon-customization-changed";

const VALID_SLOTS = new Set<DragonEquipmentSlotId>([
  "gem",
  "scarf",
  "crown",
  "halo",
]);
const VALID_AURAS = new Set<DragonAuraFinishId>([
  "emerald",
  "amber",
  "sapphire",
  "imperial",
]);

const DEFAULT_STATE: DragonCustomizationState = {
  disabledSlots: [],
  auraFinish: "emerald",
};

export function getDragonCustomization(): DragonCustomizationState {
  if (typeof window === "undefined") return DEFAULT_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<DragonCustomizationState>;
    const disabledSlots = Array.isArray(parsed.disabledSlots)
      ? parsed.disabledSlots.filter((s): s is DragonEquipmentSlotId =>
          VALID_SLOTS.has(s as DragonEquipmentSlotId)
        )
      : [];
    const auraFinish: DragonAuraFinishId = VALID_AURAS.has(
      parsed.auraFinish as DragonAuraFinishId
    )
      ? (parsed.auraFinish as DragonAuraFinishId)
      : "emerald";
    return { disabledSlots, auraFinish };
  } catch {
    return DEFAULT_STATE;
  }
}

function saveDragonCustomization(next: DragonCustomizationState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Quota ou mode privé : on propage quand même l'événement en mémoire
  }
  window.dispatchEvent(
    new CustomEvent<DragonCustomizationState>(
      DRAGON_CUSTOMIZATION_CHANGED_EVENT,
      { detail: next }
    )
  );
}

export function toggleDragonEquipmentSlot(
  slotId: DragonEquipmentSlotId
): DragonCustomizationState {
  const current = getDragonCustomization();
  const isDisabled = current.disabledSlots.includes(slotId);
  const next: DragonCustomizationState = {
    ...current,
    disabledSlots: isDisabled
      ? current.disabledSlots.filter((id) => id !== slotId)
      : [...current.disabledSlots, slotId],
  };
  saveDragonCustomization(next);
  return next;
}

export function setDragonAuraFinish(
  auraFinish: DragonAuraFinishId
): DragonCustomizationState {
  const current = getDragonCustomization();
  if (current.auraFinish === auraFinish) return current;
  const next: DragonCustomizationState = {
    ...current,
    auraFinish,
  };
  saveDragonCustomization(next);
  return next;
}

export function resolveActiveEquippedSlots(
  level: number,
  customization: DragonCustomizationState
): DragonEquipmentSlotId[] {
  const unlocked = getEquippedSlotsForLevel(level);
  if (!customization.disabledSlots.length) return unlocked;
  return unlocked.filter((slot) => !customization.disabledSlots.includes(slot));
}

export function useDragonCustomization(level = 1) {
  const [state, setState] = useState<DragonCustomizationState>(() =>
    getDragonCustomization()
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleSync = (event: Event) => {
      const custom = event as CustomEvent<DragonCustomizationState | undefined>;
      if (custom.detail) {
        setState(custom.detail);
      } else {
        setState(getDragonCustomization());
      }
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) {
        setState(getDragonCustomization());
      }
    };
    window.addEventListener(DRAGON_CUSTOMIZATION_CHANGED_EVENT, handleSync);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(
        DRAGON_CUSTOMIZATION_CHANGED_EVENT,
        handleSync
      );
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const toggleSlot = useCallback((slotId: DragonEquipmentSlotId) => {
    setState(toggleDragonEquipmentSlot(slotId));
  }, []);

  const setAuraFinish = useCallback((aura: DragonAuraFinishId) => {
    setState(setDragonAuraFinish(aura));
  }, []);

  const unlockedSlots = getEquippedSlotsForLevel(level);
  const activeEquippedSlots = resolveActiveEquippedSlots(level, state);

  return {
    customization: state,
    unlockedSlots,
    activeEquippedSlots,
    auraSpec: getAuraFinishSpec(state.auraFinish),
    toggleSlot,
    setAuraFinish,
  };
}
