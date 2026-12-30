// src/lib/pwaInstall.ts
// Capture globale et précoce de `beforeinstallprompt` dès le démarrage de l'application
// afin de proposer l'installation PWA pendant la navigation et de conserver l'événement sur /install.
import { useCallback, useEffect, useState } from "react";

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[];
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform?: string }>;
}

const DISMISS_STORAGE_KEY = "dawjang_pwa_install_dismissed_until";
const DISMISS_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000; // 7 jours

interface PwaInstallState {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  isIOS: boolean;
  isDismissed: boolean;
}

function detectInstalled(): boolean {
  if (typeof window === "undefined") return false;
  const standaloneMedia =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches;
  const iosStandalone =
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return standaloneMedia || iosStandalone;
}

function detectIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  const isAppleMobile =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return isAppleMobile && !detectInstalled();
}

function readIsDismissed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(DISMISS_STORAGE_KEY);
    if (!raw) return false;
    const until = Number(raw);
    return Number.isFinite(until) && until > Date.now();
  } catch {
    return false;
  }
}

let state: PwaInstallState = {
  deferredPrompt: null,
  isInstalled: detectInstalled(),
  isIOS: detectIOS(),
  isDismissed: readIsDismissed(),
};

let initialized = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((cb) => cb());
}

function handleBeforeInstallPrompt(e: Event) {
  e.preventDefault();
  state = {
    ...state,
    deferredPrompt: e as BeforeInstallPromptEvent,
    isInstalled: false,
  };
  emit();
}

function handleAppInstalled() {
  state = {
    ...state,
    deferredPrompt: null,
    isInstalled: true,
  };
  emit();
}

export function initPwaInstallCapture(): void {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  state = {
    deferredPrompt: state.deferredPrompt,
    isInstalled: detectInstalled(),
    isIOS: detectIOS(),
    isDismissed: readIsDismissed(),
  };
  window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
  window.addEventListener("appinstalled", handleAppInstalled);
}

export async function triggerPwaInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  const promptEvt = state.deferredPrompt;
  if (!promptEvt) return "unavailable";

  await promptEvt.prompt();
  const choice = await promptEvt.userChoice;
  if (choice.outcome === "accepted") {
    state = { ...state, deferredPrompt: null, isInstalled: true };
  } else {
    state = { ...state, deferredPrompt: null };
  }
  emit();
  return choice.outcome;
}

export function dismissPwaInstallBanner(): void {
  try {
    window.localStorage.setItem(
      DISMISS_STORAGE_KEY,
      String(Date.now() + DISMISS_SNOOZE_MS)
    );
  } catch {
    // Ignore storage quota / private mode
  }
  state = { ...state, isDismissed: true };
  emit();
}

/** Utilisé uniquement par les tests unitaires pour repartir d'un état propre */
export function __resetPwaInstallForTests(): void {
  if (initialized && typeof window !== "undefined") {
    window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.removeEventListener("appinstalled", handleAppInstalled);
  }
  initialized = false;
  state = {
    deferredPrompt: null,
    isInstalled: detectInstalled(),
    isIOS: detectIOS(),
    isDismissed: readIsDismissed(),
  };
  emit();
}

export function usePwaInstall() {
  const [snapshot, setSnapshot] = useState<PwaInstallState>(() => {
    initPwaInstallCapture();
    return state;
  });

  useEffect(() => {
    initPwaInstallCapture();
    const sync = () => setSnapshot({ ...state });
    listeners.add(sync);
    sync();
    return () => {
      listeners.delete(sync);
    };
  }, []);

  const install = useCallback(() => triggerPwaInstall(), []);
  const dismiss = useCallback(() => dismissPwaInstallBanner(), []);

  return {
    deferredPrompt: snapshot.deferredPrompt,
    canPromptNatively: Boolean(snapshot.deferredPrompt),
    isInstalled: snapshot.isInstalled,
    isIOS: snapshot.isIOS,
    isDismissed: snapshot.isDismissed,
    install,
    dismiss,
  };
}
