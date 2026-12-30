import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  FileText,
  GraduationCap,
  Home,
  Layers,
  LayoutGrid,
  Menu,
  MessageSquare,
  Plus,
  Sparkles,
  Swords,
  TrendingUp,
} from "lucide-react";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useSidebar } from "@/components/ui/sidebar";
import { useMobileChrome } from "@/contexts/MobileChromeContext";
import { useNotifications } from "@/hooks/useNotifications";
import { cn } from "@/lib/utils";

const FOCUS_ROUTE_PREFIXES = ["/duel/", "/daily-case", "/exam/"];

const STUDIO_MODULES = [
  { label: "Cours", sub: "Polycopiés & PDF", route: "/library", icon: BookOpen },
  { label: "QCM", sub: "Entraînement & Concours", route: "/qcm", icon: CheckCircle2 },
  { label: "Résumés", sub: "Objectifs & Annales", route: "/summaries", icon: FileText },
  { label: "Flashcards", sub: "FSRS-6 adaptatif", route: "/flashcards", icon: Layers },
  { label: "Smart Cards", sub: "8 formats actifs", route: "/smart-flashcards", icon: Sparkles },
  { label: "Examens", sub: "Épreuve blanche", route: "/examen-blanc", icon: GraduationCap },
];

const QUICK_CREATE_ACTIONS = [
  { label: "Importer un cours", sub: "PDF, PPTX, Word", route: "/library", icon: BookOpen },
  { label: "Nouveau QCM", sub: "Chapitre ou Concours", route: "/qcm", icon: CheckCircle2 },
  { label: "Nouvelle synthèse", sub: "Objectifs ou Annales", route: "/summaries/new", icon: FileText },
  { label: "Lancer un Duel", sub: "Défi en direct", route: "/duels", icon: Swords },
];

const ARENA_ITEMS = [
  { label: "Arène des Duels", sub: "Affronter un camarade ou Chrono", route: "/duels", icon: Swords },
  { label: "Communauté", sub: "Mises à jour & annonces promo", route: "/community", icon: MessageSquare },
  { label: "Cas du jour", sub: "Défi clinique chronométré", route: "/daily-case", icon: Activity },
  { label: "Progrès & Lacunes", sub: "Précision & points à revoir", route: "/stats", icon: TrendingUp },
  { label: "Agenda FSRS", sub: "Charge des 7 prochains jours", route: "/planning", icon: CalendarDays },
];

export const MobileBottomNav: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const reducedMotion = Boolean(useReducedMotion());
  const { setOpenMobile } = useSidebar();
  const { isBottomNavHidden, setFocusRouteHidden } = useMobileChrome();
  const { unreadCount } = useNotifications();

  const [studioOpen, setStudioOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [arenaOpen, setArenaOpen] = useState(false);

  const isFocusRoute = FOCUS_ROUTE_PREFIXES.some((p) =>
    location.pathname.startsWith(p)
  );
  const shouldHide = isFocusRoute || isBottomNavHidden;

  useEffect(() => {
    setFocusRouteHidden(isFocusRoute);
    return () => setFocusRouteHidden(false);
  }, [isFocusRoute, setFocusRouteHidden]);

  const pathname = location.pathname;
  const activeTab =
    pathname.startsWith("/dashboard")
      ? "home"
      : pathname.startsWith("/library") ||
        pathname.startsWith("/courses") ||
        pathname.startsWith("/qcm") ||
        pathname.startsWith("/quiz") ||
        pathname.startsWith("/summaries") ||
        pathname.startsWith("/summary") ||
        pathname.startsWith("/generate-summary") ||
        pathname.startsWith("/flashcards") ||
        pathname.startsWith("/smart-flashcards") ||
        pathname.startsWith("/examen-blanc") ||
        pathname.startsWith("/exams")
      ? "studio"
      : pathname.startsWith("/duels") ||
        pathname.startsWith("/community") ||
        pathname.startsWith("/stats") ||
        pathname.startsWith("/planning") ||
        pathname.startsWith("/predictions")
      ? "arena"
      : "other";

  const go = (route: string) => {
    setStudioOpen(false);
    setCreateOpen(false);
    setArenaOpen(false);
    navigate(route);
  };

  return (
    <>
      <AnimatePresence>
        {!shouldHide && (
          <motion.nav
            key="mobile-bottom-nav"
            aria-label="Navigation mobile principale"
            initial={reducedMotion ? { opacity: 0 } : { y: "100%", opacity: 0 }}
            animate={reducedMotion ? { opacity: 1 } : { y: 0, opacity: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { y: "100%", opacity: 0 }}
            transition={
              reducedMotion
                ? { duration: 0.01 }
                : { type: "spring", stiffness: 420, damping: 36, mass: 0.85 }
            }
            className="fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-background/95 backdrop-blur-xl md:hidden pb-[env(safe-area-inset-bottom,0px)] print:hidden"
          >
            <div className="mx-auto grid h-16 max-w-md grid-cols-5 items-center px-1.5">
              <NavTabButton
                label="Accueil"
                icon={Home}
                active={activeTab === "home"}
                reducedMotion={reducedMotion}
                onClick={() => go("/dashboard")}
              />

              <NavTabButton
                label="Studio"
                icon={LayoutGrid}
                active={activeTab === "studio" || studioOpen}
                reducedMotion={reducedMotion}
                onClick={() => setStudioOpen(true)}
              />

              <div className="flex items-center justify-center">
                <motion.button
                  type="button"
                  whileTap={reducedMotion ? undefined : { scale: 0.9 }}
                  onClick={() => setCreateOpen(true)}
                  aria-label="Créer ou importer"
                  className="flex h-11 w-11 items-center justify-center rounded-2xl bg-foreground text-background shadow-[0_8px_20px_-6px_rgba(0,0,0,0.42)] transition-opacity active:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Plus className="h-5 w-5 stroke-[2.4]" aria-hidden="true" />
                </motion.button>
              </div>

              <NavTabButton
                label="Arène"
                icon={Swords}
                active={activeTab === "arena" || arenaOpen}
                reducedMotion={reducedMotion}
                onClick={() => setArenaOpen(true)}
              />

              <NavTabButton
                label="Menu"
                icon={Menu}
                active={false}
                badgeDot={unreadCount > 0}
                reducedMotion={reducedMotion}
                onClick={() => setOpenMobile(true)}
              />
            </div>
          </motion.nav>
        )}
      </AnimatePresence>

      {/* Tiroir 1 : Hub Studio */}
      <Drawer open={studioOpen} onOpenChange={setStudioOpen}>
        <DrawerContent className="rounded-t-[24px] border-border/90 bg-card pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
          <DrawerHeader className="pb-2 pt-3 text-left">
            <DrawerTitle className="font-display text-[15px] font-semibold">
              Studio
            </DrawerTitle>
            <DrawerDescription className="sr-only">
              Accès rapide aux ateliers d&apos;étude DawJang.
            </DrawerDescription>
          </DrawerHeader>
          <div className="grid grid-cols-2 gap-2.5 px-4">
            {STUDIO_MODULES.map((item) => {
              const Icon = item.icon;
              const isCurrent = pathname.startsWith(item.route);
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => go(item.route)}
                  className={cn(
                    "flex items-center gap-3 rounded-2xl border p-3 text-left transition-transform active:scale-[0.97]",
                    isCurrent
                      ? "border-primary/45 bg-primary/10 text-foreground"
                      : "border-border/80 bg-secondary/40 text-foreground"
                  )}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-card">
                    <Icon
                      className={cn(
                        "h-4 w-4",
                        isCurrent ? "text-primary" : "text-foreground/80"
                      )}
                      aria-hidden="true"
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-semibold leading-tight">
                      {item.label}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                      {item.sub}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </DrawerContent>
      </Drawer>

      {/* Tiroir 2 : Création rapide (+) */}
      <Drawer open={createOpen} onOpenChange={setCreateOpen}>
        <DrawerContent className="rounded-t-[24px] border-border/90 bg-card pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
          <DrawerHeader className="pb-2 pt-3 text-left">
            <DrawerTitle className="font-display text-[15px] font-semibold">
              Démarrer
            </DrawerTitle>
            <DrawerDescription className="sr-only">
              Actions de création et d&apos;importation rapide.
            </DrawerDescription>
          </DrawerHeader>
          <div className="grid grid-cols-2 gap-2.5 px-4">
            {QUICK_CREATE_ACTIONS.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.route}
                  type="button"
                  onClick={() => go(act.route)}
                  className="flex flex-col items-start gap-2 rounded-2xl border border-border/80 bg-secondary/45 p-3.5 text-left transition-transform active:scale-[0.97]"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-foreground text-background">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold leading-tight text-foreground">
                      {act.label}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {act.sub}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </DrawerContent>
      </Drawer>

      {/* Tiroir 3 : Arène, Communauté & Suivi */}
      <Drawer open={arenaOpen} onOpenChange={setArenaOpen}>
        <DrawerContent className="rounded-t-[24px] border-border/90 bg-card pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]">
          <DrawerHeader className="pb-2 pt-3 text-left">
            <DrawerTitle className="font-display text-[15px] font-semibold">
              Arène & Suivi
            </DrawerTitle>
            <DrawerDescription className="sr-only">
              Duels, communauté, cas du jour, progrès et agenda.
            </DrawerDescription>
          </DrawerHeader>
          <div className="space-y-2 px-4">
            {ARENA_ITEMS.map((item) => {
              const Icon = item.icon;
              const isCurrent = pathname.startsWith(item.route);
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => go(item.route)}
                  className={cn(
                    "flex w-full items-center gap-3.5 rounded-2xl border p-3 text-left transition-transform active:scale-[0.98]",
                    isCurrent
                      ? "border-primary/45 bg-primary/10"
                      : "border-border/80 bg-secondary/40"
                  )}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-card">
                    <Icon
                      className={cn("h-4 w-4", isCurrent ? "text-primary" : "text-foreground/80")}
                      aria-hidden="true"
                    />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-foreground leading-tight">
                      {item.label}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                      {item.sub}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
};

interface NavTabButtonProps {
  label: string;
  icon: React.ElementType;
  active: boolean;
  badgeDot?: boolean;
  reducedMotion: boolean;
  onClick: () => void;
}

const NavTabButton: React.FC<NavTabButtonProps> = ({
  label,
  icon: Icon,
  active,
  badgeDot = false,
  reducedMotion,
  onClick,
}) => (
  <motion.button
    type="button"
    whileTap={reducedMotion ? undefined : { scale: 0.93 }}
    onClick={onClick}
    className={cn(
      "relative flex h-12 flex-col items-center justify-center gap-1 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
      active ? "text-foreground" : "text-muted-foreground"
    )}
  >
    <AnimatePresence>
      {active && (
        <motion.span
          layoutId="dawjangMobileTabPill"
          transition={
            reducedMotion
              ? { duration: 0 }
              : { type: "spring", stiffness: 420, damping: 32 }
          }
          className="pointer-events-none absolute inset-x-1.5 inset-y-1 rounded-xl bg-secondary/85"
        />
      )}
    </AnimatePresence>
    <span className="relative z-10">
      <Icon
        className={cn("h-[19px] w-[19px]", active && "text-primary")}
        strokeWidth={active ? 2.2 : 1.8}
        aria-hidden="true"
      />
      {badgeDot && (
        <span className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-primary ring-2 ring-background" />
      )}
    </span>
    <span className="relative z-10 text-[10px] font-medium leading-none">
      {label}
    </span>
  </motion.button>
);
