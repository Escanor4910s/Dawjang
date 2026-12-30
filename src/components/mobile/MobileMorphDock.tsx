import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  CreditCard,
  FileText,
  GraduationCap,
  Home,
  Layers,
  LayoutGrid,
  Menu,
  MessageSquare,
  Plus,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  useMobileChrome,
  useMobileMorphDockSlot,
} from "@/contexts/MobileChromeContext";
import { useGenerationTracker } from "@/contexts/GenerationTrackerContext";
import { DomainCircularGauge } from "@/components/generation/gauges/DomainCircularGauge";
import { ORB_ENGINE_PRESETS } from "@/components/generation/orbPresets";
import { MobileControlsDrawerContent } from "@/components/mobile/MobileControlsDrawerContent";
import { useNotifications } from "@/hooks/useNotifications";
import {
  SPRING_FLUID,
  SPRING_SNAPPY,
  TAP_SCALE,
  TAP_STRONG,
  triggerHaptic,
} from "@/lib/mobileMotion";
import { cn } from "@/lib/utils";

const FOCUS_ROUTE_PREFIXES = [
  "/duel/",
  "/exam/",
  "/quiz/",
  "/quiz-infini/",
];

const STUDIO_TILES = [
  { label: "Cours", route: "/library", icon: BookOpen },
  { label: "QCM", route: "/qcm", icon: CheckCircle2 },
  { label: "Résumés", route: "/summaries", icon: FileText },
  { label: "Flashcards", route: "/flashcards", icon: Layers },
  { label: "Smart Cards", route: "/smart-flashcards", icon: Sparkles },
  { label: "Examen blanc", route: "/examen-blanc", icon: GraduationCap },
];

const QUICK_CREATE_TILES = [
  { label: "Importer un cours", route: "/library", icon: BookOpen },
  { label: "Nouveau QCM", route: "/qcm", icon: CheckCircle2 },
  { label: "Nouveau résumé", route: "/summaries/new", icon: FileText },
  { label: "Lancer un Duel", route: "/duels", icon: Swords },
];

const MENU_PRIMARY_ITEMS = [
  {
    label: "Examen blanc",
    sub: "Épreuve chronométrée et corrigé",
    route: "/examen-blanc",
    icon: GraduationCap,
  },
  {
    label: "Duels en direct",
    sub: "Défier un camarade",
    route: "/duels",
    icon: Swords,
  },
  {
    label: "Ciblage",
    sub: "Priorités et prédictions d'examen",
    route: "/predictions",
    icon: Target,
  },
  {
    label: "Progrès",
    sub: "Scores et lacunes",
    route: "/stats",
    icon: TrendingUp,
  },
  {
    label: "Agenda",
    sub: "Révisions FSRS sur 7 jours",
    route: "/planning",
    icon: CalendarDays,
  },
  {
    label: "Communauté",
    sub: "Annonces et entraide promo",
    route: "/community",
    icon: MessageSquare,
  },
];

const MENU_UTILITY_ITEMS = [
  { label: "Abonnement", route: "/subscription", icon: CreditCard },
  { label: "Paramètres", route: "/settings", icon: Settings },
];

type ActiveSheetMode = "studio" | "create" | "menu" | "controls";
type DockSheetMode = ActiveSheetMode | null;

export const MobileMorphDock: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const reducedMotion = Boolean(useReducedMotion());
  const { isFocusMode, setFocusRouteHidden } = useMobileChrome();
  const { node: dockSlot, progressPct: dockProgressPct } = useMobileMorphDockSlot();
  const { jobs, runningJobs, dismissJob } = useGenerationTracker();
  const { unreadCount } = useNotifications();

  const [sheet, setSheet] = useState<DockSheetMode>(null);
  const [sheetMounted, setSheetMounted] = useState(false);
  const [renderedSheet, setRenderedSheet] = useState<ActiveSheetMode>("studio");
  const [controlsHeading, setControlsHeading] = useState<string>("Contrôles");
  const sheetRef = useRef<DockSheetMode>(sheet);
  sheetRef.current = sheet;
  const dockRef = useRef<HTMLDivElement | null>(null);
  const lastTriggerRef = useRef<HTMLElement | null>(null);
  const restoreRafRef = useRef<number | null>(null);

  const pathname = location.pathname;
  const isFocusRoute = FOCUS_ROUTE_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  useEffect(() => {
    setFocusRouteHidden(isFocusRoute);
    return () => setFocusRouteHidden(false);
  }, [isFocusRoute, setFocusRouteHidden]);

  const activeJob = runningJobs[0] || jobs[0] || null;
  const activePreset = activeJob ? ORB_ENGINE_PRESETS[activeJob.kind] : null;

  const activeTab = pathname.startsWith("/dashboard")
    ? "home"
    : pathname.startsWith("/library") ||
      pathname.startsWith("/courses") ||
      pathname.startsWith("/qcm") ||
      pathname.startsWith("/quiz") ||
      pathname.startsWith("/summaries") ||
      pathname.startsWith("/summary") ||
      pathname.startsWith("/generate-summary") ||
      pathname.startsWith("/flashcards") ||
      pathname.startsWith("/review") ||
      pathname.startsWith("/smart-flashcards")
    ? "studio"
    : pathname.startsWith("/examen-blanc") ||
      pathname.startsWith("/examens-blancs") ||
      pathname.startsWith("/exams") ||
      pathname.startsWith("/duels") ||
      pathname.startsWith("/duel") ||
      pathname.startsWith("/predictions") ||
      pathname.startsWith("/stats") ||
      pathname.startsWith("/statistics") ||
      pathname.startsWith("/gaps-report") ||
      pathname.startsWith("/planning") ||
      pathname.startsWith("/review-planner") ||
      pathname.startsWith("/community") ||
      pathname.startsWith("/subscription") ||
      pathname.startsWith("/my-plan")
    ? "menu"
    : pathname.startsWith("/settings")
    ? "controls"
    : "other";

  const cancelScheduledRestore = () => {
    if (restoreRafRef.current !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(restoreRafRef.current);
      restoreRafRef.current = null;
    }
  };

  // Rend le dock inerte AVANT que Radix/Vaul ne pose aria-hidden="true" sur les éléments d'arrière-plan,
  // ce qui évacue immédiatement tout focus descendant sans déclencher l'erreur Chrome "Blocked aria-hidden".
  useLayoutEffect(() => {
    const dockEl = dockRef.current as (HTMLDivElement & { inert: boolean }) | null;
    if (dockEl) {
      dockEl.inert = sheet !== null;
    }
    if (sheet !== null && typeof document !== "undefined") {
      cancelScheduledRestore();
      const active = document.activeElement;
      if (active instanceof HTMLElement && dockEl?.contains(active)) {
        active.blur();
      }
    }
  }, [sheet]);

  useEffect(() => cancelScheduledRestore, []);

  // Garantit le démontage complet du DrawerContent après fermeture (et la levée d'aria-hidden
  // par Radix hideOthers) : immédiat en reducedMotion, ou après la fin d'animation sinon.
  useEffect(() => {
    if (sheet !== null) {
      setSheetMounted(true);
      return;
    }
    if (!sheetMounted) return;
    if (reducedMotion) {
      setSheetMounted(false);
      return;
    }
    const timer = window.setTimeout(() => {
      if (sheetRef.current === null) {
        setSheetMounted(false);
      }
    }, 550);
    return () => window.clearTimeout(timer);
  }, [sheet, sheetMounted, reducedMotion]);

  const restoreTriggerFocus = () => {
    cancelScheduledRestore();
    const trigger = lastTriggerRef.current;
    if (!trigger || !trigger.isConnected) {
      lastTriggerRef.current = null;
      return;
    }

    let attempts = 0;
    const tryFocus = () => {
      restoreRafRef.current = null;
      if (sheetRef.current !== null || !trigger.isConnected) return;
      const dockEl = dockRef.current as (HTMLDivElement & { inert: boolean }) | null;
      const blockedByAriaHidden = Boolean(trigger.closest('[aria-hidden="true"]'));
      if (blockedByAriaHidden || dockEl?.inert) {
        if (attempts < 40 && typeof requestAnimationFrame === "function") {
          attempts += 1;
          restoreRafRef.current = requestAnimationFrame(tryFocus);
        }
        return;
      }
      lastTriggerRef.current = null;
      trigger.focus();
    };

    tryFocus();
  };

  // Une fois le tiroir totalement démonté (aria-hidden retiré), restaure le focus sur le déclencheur
  useEffect(() => {
    if (sheet === null && !sheetMounted && lastTriggerRef.current) {
      restoreTriggerFocus();
    }
  }, [sheet, sheetMounted]);

  const go = (route: string) => {
    triggerHaptic("light");
    cancelScheduledRestore();
    lastTriggerRef.current = null;
    setSheet(null);
    navigate(route);
  };

  const openSheetSafely = (next: ActiveSheetMode) => {
    cancelScheduledRestore();
    if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
      lastTriggerRef.current = document.activeElement;
      document.activeElement.blur();
    } else {
      lastTriggerRef.current = null;
    }
    if (next === "controls") {
      setControlsHeading("Contrôles");
    }
    setSheetMounted(true);
    setRenderedSheet(next);
    setSheet(next);
  };

  // Un seul onglet possède layoutId="dawjangMorphDockPill" à la fois (zéro collision Framer Motion)
  const activeDockKey = sheet ?? activeTab;

  // Masqué uniquement si Focus actif (ou route plein écran) SANS dockSlot
  const hideCapsule = (isFocusMode || isFocusRoute) && !dockSlot;

  const sheetTitle =
    renderedSheet === "studio"
      ? "Studio"
      : renderedSheet === "create"
      ? "Démarrer"
      : renderedSheet === "menu"
      ? "Menu"
      : controlsHeading;

  const sheetDescription =
    renderedSheet === "controls"
      ? "Notifications, mode clair ou sombre, thème de couleur du Studio et paramètres"
      : "Accès rapide aux outils et espaces d'étude DawJang";

  return (
    <>
      <div
        ref={dockRef}
        data-mobile-morph-dock="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex flex-col items-center gap-2 px-3 pb-[calc(0.65rem+env(safe-area-inset-bottom,0px))] md:hidden print:hidden"
      >
        {/* 1. DYNAMIC ISLAND DE GÉNÉRATION IA */}
        <AnimatePresence>
          {activeJob && activePreset && (
            <motion.button
              key={`island-${activeJob.id}`}
              type="button"
              layout
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.92 }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.92 }}
              transition={SPRING_SNAPPY}
              whileTap={reducedMotion ? undefined : TAP_SCALE}
              onClick={() => {
                triggerHaptic("light");
                if (activeJob.status === "completed") {
                  navigate(
                    activeJob.targetRoute,
                    activeJob.targetState ? { state: activeJob.targetState } : undefined
                  );
                  dismissJob(activeJob.id);
                } else {
                  navigate(activeJob.targetRoute);
                }
              }}
              className="pointer-events-auto flex max-w-[340px] items-center gap-2.5 rounded-full border border-border/90 bg-card/95 pl-1.5 pr-3.5 py-1 shadow-[0_12px_30px_-10px_rgba(0,0,0,0.28)] backdrop-blur-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <DomainCircularGauge
                kind={activeJob.kind}
                pct={activeJob.pct}
                state={
                  activeJob.status === "completed"
                    ? "completed"
                    : activeJob.status === "error"
                    ? "error"
                    : activeJob.status === "paused"
                    ? "paused"
                    : "running"
                }
                size="compact"
                className="h-7 w-7"
              />
              <div className="min-w-0 text-left">
                <p className="truncate text-[11.5px] font-semibold leading-tight text-foreground">
                  {activeJob.status === "completed"
                    ? `${activePreset.shortLabel} prêt`
                    : activeJob.title}
                </p>
                <p className="truncate text-[10px] text-muted-foreground">
                  {activeJob.status === "completed"
                    ? activePreset.doneCtaLabel
                    : activeJob.stepLabel}
                </p>
              </div>
              {activeJob.status === "completed" && (
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
              )}
            </motion.button>
          )}
        </AnimatePresence>

        {/* 2. CAPSULE FLOTTANTE MORPHING (NAVIGATION <-> CONTRÔLES DE SESSION) */}
        <AnimatePresence mode="wait">
          {!hideCapsule && (
            <motion.div
              key={dockSlot ? "morph-session" : "morph-nav"}
              layout
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.96 }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.96 }}
              transition={reducedMotion ? { duration: 0.01 } : SPRING_FLUID}
              className={cn(
                "pointer-events-auto relative w-full max-w-[420px] overflow-hidden rounded-[24px] border border-border/80 bg-card/95 shadow-[0_16px_42px_-12px_rgba(0,0,0,0.28)] dark:shadow-[0_18px_46px_-10px_rgba(0,0,0,0.72)] backdrop-blur-2xl"
              )}
            >
              {/* Filet de progression 2px intégré à la courbure haute en session */}
              {dockSlot && typeof dockProgressPct === "number" && (
                <div
                  aria-hidden="true"
                  className="absolute inset-x-4 top-0 h-[2px] overflow-hidden rounded-full bg-secondary/70"
                >
                  <div
                    className="h-full w-full origin-left bg-primary transition-transform duration-300"
                    style={{
                      transform: `scaleX(${Math.max(0, Math.min(1, dockProgressPct / 100))})`,
                    }}
                  />
                </div>
              )}

              {dockSlot ? (
                <div
                  data-mobile-session-dock="true"
                  className="flex items-center justify-between gap-2 px-2.5 py-2"
                >
                  {dockSlot}
                </div>
              ) : (
                <nav
                  aria-label="Navigation principale"
                  className="grid h-[60px] grid-cols-5 items-center px-1.5"
                >
                  <DockNavItem
                    label="Accueil"
                    icon={Home}
                    active={activeDockKey === "home"}
                    reducedMotion={reducedMotion}
                    onClick={() => go("/dashboard")}
                  />

                  <DockNavItem
                    label="Studio"
                    icon={LayoutGrid}
                    active={activeDockKey === "studio"}
                    reducedMotion={reducedMotion}
                    onClick={() => {
                      triggerHaptic("light");
                      openSheetSafely("studio");
                    }}
                  />

                  <div className="flex items-center justify-center">
                    <motion.button
                      type="button"
                      whileTap={reducedMotion ? undefined : TAP_STRONG}
                      onClick={() => {
                        triggerHaptic("medium");
                        openSheetSafely("create");
                      }}
                      aria-label="Créer ou importer"
                      className="flex h-11 w-11 items-center justify-center rounded-[18px] bg-foreground text-background shadow-[0_6px_16px_-4px_rgba(0,0,0,0.4)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Plus className="h-5 w-5 stroke-[2.4]" aria-hidden="true" />
                    </motion.button>
                  </div>

                  <DockNavItem
                    label="Menu"
                    icon={Menu}
                    active={activeDockKey === "menu"}
                    reducedMotion={reducedMotion}
                    onClick={() => {
                      triggerHaptic("light");
                      openSheetSafely("menu");
                    }}
                  />

                  <DockNavItem
                    label="Contrôles"
                    ariaLabel="Contrôles, notifications et apparence"
                    icon={SlidersHorizontal}
                    active={activeDockKey === "controls"}
                    badgeDot={unreadCount > 0}
                    reducedMotion={reducedMotion}
                    onClick={() => {
                      triggerHaptic("light");
                      openSheetSafely("controls");
                    }}
                  />
                </nav>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* SHEET UNIQUE ADAPTATIF (Studio / Créer / Menu / Contrôles) */}
      <Drawer
        open={sheet !== null}
        onOpenChange={(o) => !o && setSheet(null)}
        onAnimationEnd={(open) => {
          if (!open && sheetRef.current === null) {
            setSheetMounted(false);
          }
        }}
      >
        {sheetMounted && (
        <DrawerContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
          }}
          className="rounded-t-[26px] border-border/90 bg-card pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]"
        >
          <DrawerHeader className="pb-2.5 pt-3 text-left">
            <DrawerTitle className="font-display text-[15px] font-semibold">
              {sheetTitle}
            </DrawerTitle>
            <DrawerDescription className="sr-only">
              {sheetDescription}
            </DrawerDescription>
          </DrawerHeader>

          {renderedSheet === "studio" && (
            <div className="grid grid-cols-3 gap-2 px-4">
              {STUDIO_TILES.map((item) => {
                const Icon = item.icon;
                const isCurrent = pathname.startsWith(item.route);
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => go(item.route)}
                    className={cn(
                      "flex min-h-[76px] flex-col items-center justify-center gap-2 rounded-2xl border py-3.5 px-2 text-center transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isCurrent
                        ? "border-primary/45 bg-primary/10 text-foreground"
                        : "border-border/75 bg-secondary/35 text-foreground"
                    )}
                  >
                    <Icon
                      className={cn("h-5 w-5", isCurrent ? "text-primary" : "text-foreground/80")}
                      strokeWidth={1.9}
                      aria-hidden="true"
                    />
                    <span className="text-[12px] font-semibold leading-none">{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {renderedSheet === "create" && (
            <div className="grid grid-cols-2 gap-2.5 px-4">
              {QUICK_CREATE_TILES.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.route}
                    type="button"
                    onClick={() => go(act.route)}
                    className="flex min-h-[56px] items-center gap-3 rounded-2xl border border-border/80 bg-secondary/40 p-3.5 text-left transition-transform duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-foreground text-background">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="text-[13px] font-semibold leading-snug text-foreground">
                      {act.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {renderedSheet === "menu" && (
            <div className="px-4 space-y-3">
              {/* Liste unifiée à filets fins : zéro cartes empilées, zéro bruit visuel */}
              <div className="divide-y divide-border/60 overflow-hidden rounded-2xl border border-border/80 bg-secondary/25">
                {MENU_PRIMARY_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isCurrent = pathname.startsWith(item.route);
                  return (
                    <button
                      key={item.route}
                      type="button"
                      onClick={() => go(item.route)}
                      className={cn(
                        "flex min-h-[54px] w-full items-center gap-3.5 px-3.5 py-2.5 text-left transition-colors active:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                        isCurrent && "bg-primary/10"
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-[18px] w-[18px] shrink-0",
                          isCurrent ? "text-primary" : "text-foreground/75"
                        )}
                        strokeWidth={1.85}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13.5px] font-semibold text-foreground leading-tight">
                          {item.label}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-muted-foreground leading-tight">
                          {item.sub}
                        </p>
                      </div>
                      <ArrowUpRight
                        className="h-3.5 w-3.5 shrink-0 text-muted-foreground/75"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>

              {/* Liens secondaires discrets : Abonnement & Paramètres */}
              <div className="grid grid-cols-2 gap-2">
                {MENU_UTILITY_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isCurrent = pathname.startsWith(item.route);
                  return (
                    <button
                      key={item.route}
                      type="button"
                      onClick={() => go(item.route)}
                      className={cn(
                        "flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 text-[13px] font-medium transition-colors active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isCurrent
                          ? "border-primary/45 bg-primary/10 text-foreground"
                          : "border-border/75 bg-card text-foreground/80 hover:bg-secondary/40"
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0",
                          isCurrent ? "text-primary" : "text-muted-foreground"
                        )}
                        strokeWidth={1.85}
                        aria-hidden="true"
                      />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {renderedSheet === "controls" && (
            <MobileControlsDrawerContent
              open={sheet === "controls"}
              onNavigate={go}
              onClose={() => setSheet(null)}
              onHeadingChange={setControlsHeading}
            />
          )}
        </DrawerContent>
        )}
      </Drawer>
    </>
  );
};

const DockNavItem: React.FC<{
  label: string;
  ariaLabel?: string;
  icon: React.ElementType;
  active: boolean;
  badgeDot?: boolean;
  reducedMotion: boolean;
  onClick: () => void;
}> = ({ label, ariaLabel, icon: Icon, active, badgeDot = false, reducedMotion, onClick }) => (
  <motion.button
    type="button"
    aria-label={ariaLabel}
    whileTap={reducedMotion ? undefined : TAP_SCALE}
    onClick={onClick}
    className={cn(
      "relative flex h-12 flex-col items-center justify-center gap-1 rounded-[18px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      active ? "text-foreground" : "text-muted-foreground"
    )}
  >
    {active && (
      <motion.span
        data-dock-active-pill="true"
        layoutId="dawjangMorphDockPill"
        transition={reducedMotion ? { duration: 0 } : SPRING_SNAPPY}
        className="pointer-events-none absolute inset-1 rounded-[16px] bg-secondary"
      />
    )}
    <span className="relative z-10">
      <Icon
        className={cn("h-[18px] w-[18px]", active && "text-primary")}
        strokeWidth={active ? 2.2 : 1.8}
        aria-hidden="true"
      />
      {badgeDot && (
        <span
          data-unread-dot="true"
          aria-hidden="true"
          className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-primary ring-2 ring-card"
        />
      )}
    </span>
    <span className="relative z-10 text-[10px] font-medium leading-none">{label}</span>
  </motion.button>
);
