import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

interface DockSlotSnapshot {
  node: React.ReactNode | null;
  progressPct: number | null;
}

class DockSlotStore {
  private snapshot: DockSlotSnapshot = { node: null, progressPct: null };
  private listeners = new Set<() => void>();

  getSnapshot = (): DockSlotSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  set(node: React.ReactNode | null, progressPct: number | null = null): void {
    if (this.snapshot.node === node && this.snapshot.progressPct === progressPct) {
      return;
    }
    this.snapshot = { node, progressPct };
    this.listeners.forEach((l) => l());
  }
}

const FALLBACK_DOCK_STORE = new DockSlotStore();

interface MobileChromeContextValue {
  /** Masque la navigation principale (remplacée par le dock contextuel ou le mode plein écran) */
  isFocusMode: boolean;
  /** Alias rétrocompatible v1 -> reflète isFocusMode */
  isBottomNavHidden: boolean;
  /** Masque le header mobile global de Layout.tsx (rend 50px utiles sur les sessions actives) */
  isHeaderHidden: boolean;
  /** True si un dock contextuel mobile est actif dans la capsule ou en barre locale */
  hasActionDock: boolean;
  /** True si la route actuelle est une route plein-écran sans navigation basse */
  isFocusRouteHidden: boolean;
  /** Store externe sans re-render du provider pour le contenu morphé dans la capsule */
  dockStore: DockSlotStore;
  acquireChromeMode: (opts: { hideNav?: boolean; hideHeader?: boolean }) => () => void;
  setDockSlot: (node: React.ReactNode | null, progressPct?: number | null) => void;
  /** Alias rétrocompatibles v1 */
  acquireBottomNavHide: () => () => void;
  acquireActionDock: () => () => void;
  setFocusRouteHidden: (hidden: boolean) => void;
}

const MobileChromeContext = createContext<MobileChromeContextValue>({
  isFocusMode: false,
  isBottomNavHidden: false,
  isHeaderHidden: false,
  hasActionDock: false,
  isFocusRouteHidden: false,
  dockStore: FALLBACK_DOCK_STORE,
  acquireChromeMode: () => () => {},
  setDockSlot: () => {},
  acquireBottomNavHide: () => () => {},
  acquireActionDock: () => () => {},
  setFocusRouteHidden: () => {},
});

export const MobileChromeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [hideNavCount, setHideNavCount] = useState(0);
  const [hideHeaderCount, setHideHeaderCount] = useState(0);
  const [actionDockCount, setActionDockCount] = useState(0);
  const [hasDockSlotNode, setHasDockSlotNode] = useState(false);
  const [isFocusRouteHidden, setIsFocusRouteHidden] = useState(false);

  const dockStoreRef = useRef<DockSlotStore | null>(null);
  if (!dockStoreRef.current) {
    dockStoreRef.current = new DockSlotStore();
  }
  const dockStore = dockStoreRef.current;

  const acquireChromeMode = useCallback(
    (opts: { hideNav?: boolean; hideHeader?: boolean }) => {
      if (opts.hideNav) setHideNavCount((c) => c + 1);
      if (opts.hideHeader) setHideHeaderCount((c) => c + 1);
      let released = false;
      return () => {
        if (released) return;
        released = true;
        if (opts.hideNav) setHideNavCount((c) => Math.max(0, c - 1));
        if (opts.hideHeader) setHideHeaderCount((c) => Math.max(0, c - 1));
      };
    },
    []
  );

  const acquireBottomNavHide = useCallback(
    () => acquireChromeMode({ hideNav: true, hideHeader: true }),
    [acquireChromeMode]
  );

  const acquireActionDock = useCallback(() => {
    setActionDockCount((c) => c + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      setActionDockCount((c) => Math.max(0, c - 1));
    };
  }, []);

  // Met à jour uniquement le store externe (zéro re-render des enfants du Provider !)
  // Seul le booléen hasDockSlotNode (null <-> non-null) met à jour le Provider.
  const setDockSlot = useCallback(
    (node: React.ReactNode | null, progressPct: number | null = null) => {
      dockStore.set(node, progressPct);
      const nextHasNode = node !== null;
      setHasDockSlotNode((prev) => (prev === nextHasNode ? prev : nextHasNode));
    },
    [dockStore]
  );

  const isFocusMode = hideNavCount > 0 || hasDockSlotNode;
  const isHeaderHidden = hideHeaderCount > 0;
  const hasActionDock = actionDockCount > 0 || hasDockSlotNode;

  useEffect(() => {
    const root = document.documentElement;
    const hasBottomChrome = hasActionDock || (!isFocusMode && !isFocusRouteHidden);
    root.style.setProperty(
      "--mobile-dock-offset",
      hasBottomChrome
        ? "calc(5.25rem + env(safe-area-inset-bottom, 0px))"
        : "env(safe-area-inset-bottom, 0px)"
    );
    return () => {
      root.style.removeProperty("--mobile-dock-offset");
    };
  }, [hasActionDock, isFocusMode, isFocusRouteHidden]);

  const value = useMemo(
    () => ({
      isFocusMode,
      isBottomNavHidden: isFocusMode,
      isHeaderHidden,
      hasActionDock,
      isFocusRouteHidden,
      dockStore,
      acquireChromeMode,
      setDockSlot,
      acquireBottomNavHide,
      acquireActionDock,
      setFocusRouteHidden: setIsFocusRouteHidden,
    }),
    [
      isFocusMode,
      isHeaderHidden,
      hasActionDock,
      isFocusRouteHidden,
      dockStore,
      acquireChromeMode,
      setDockSlot,
      acquireBottomNavHide,
      acquireActionDock,
    ]
  );

  return (
    <MobileChromeContext.Provider value={value}>
      {children}
    </MobileChromeContext.Provider>
  );
};

export function useMobileChrome() {
  return useContext(MobileChromeContext);
}

/** Abonnement fin au contenu de la capsule morphée (utilisé uniquement par MobileMorphDock). */
export function useMobileMorphDockSlot(): DockSlotSnapshot {
  const { dockStore } = useContext(MobileChromeContext);
  return useSyncExternalStore(
    dockStore.subscribe,
    dockStore.getSnapshot,
    dockStore.getSnapshot
  );
}

/**
 * Active le Mode Focus mobile sur un écran d'étude/épreuve :
 * - hideHeader = true démonte le header global Layout.tsx (+50px d'écran libre)
 * - hideNav = true masque les onglets de navigation principale
 */
export function useMobileFocusChrome(
  active = true,
  options: { hideHeader?: boolean; hideNav?: boolean } = {
    hideHeader: true,
    hideNav: true,
  }
) {
  const { acquireChromeMode } = useMobileChrome();
  const hideHeader = options.hideHeader ?? true;
  const hideNav = options.hideNav ?? true;

  useEffect(() => {
    if (!active) return;
    return acquireChromeMode({ hideHeader, hideNav });
  }, [active, hideHeader, hideNav, acquireChromeMode]);
}

/**
 * Injecte directement la barre d'actions de la session dans la capsule flottante unique
 * (morphing Framer Motion fluide sans jamais empiler deux barres ni déclencher de boucle).
 */
export function useMobileMorphDock(
  node: React.ReactNode | null,
  progressPct: number | null = null,
  enabled = true
) {
  const { setDockSlot } = useMobileChrome();

  useEffect(() => {
    if (!enabled) {
      setDockSlot(null, null);
      return;
    }
    setDockSlot(node, progressPct);
  }, [enabled, node, progressPct, setDockSlot]);

  useEffect(() => {
    return () => setDockSlot(null, null);
  }, [setDockSlot]);
}

/** Alias rétrocompatible v1 : active automatiquement le Mode Focus complet (header + nav). */
export function useHideMobileBottomNav(active = true) {
  useMobileFocusChrome(active, { hideHeader: true, hideNav: true });
}

/** Alias rétrocompatible v1 : signale un dock d'action local monté hors capsule. */
export function useRegisterMobileActionDock(active = true) {
  const { acquireActionDock } = useMobileChrome();
  useEffect(() => {
    if (!active) return;
    return acquireActionDock();
  }, [active, acquireActionDock]);
}
