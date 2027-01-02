// src/components/AppSidebar.tsx
import React, { useEffect, useRef, useState } from "react";
import { NavLink, Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Award,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  GraduationCap,
  Home,
  Layers,
  MessageSquare,
  MoreHorizontal,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  SIDEBAR_TOOLTIP_CLASS,
} from "@/components/ui/tooltip";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useTheme } from "@/components/ThemeProvider";
import { STUDIO_THEMES } from "@/lib/studioThemes";
import { NotificationsDropdown } from "@/components/NotificationsDropdown";
import { UserAvatar } from "@/components/UserAvatar";
import {
  DawJangDragonIcon,
  DawJangWordmark,
} from "@/components/landing/HippocampusLogo";
import { useGamification } from "@/hooks/useGamification";
import { useNotifications } from "@/hooks/useNotifications";
import { BadgeDisplayModal } from "@/components/gamification/BadgeDisplay";
import {
  DawJangDragonMascot,
  getDragonStageForLevel,
} from "@/components/mascot/DawJangDragonMascot";
import { DragonCompanionMedallion } from "@/components/mascot/DragonCompanionMedallion";
import { cn } from "@/lib/utils";

interface NavItem {
  title: string;
  url: string;
  matchPrefixes?: string[];
  icon: React.ElementType;
}

const FICHES_SUBITEMS: NavItem[] = [
  {
    title: "Flashcards",
    url: "/flashcards",
    matchPrefixes: ["/review"],
    icon: Layers,
  },
  {
    title: "Smart Flashcards",
    url: "/smart-flashcards",
    icon: Sparkles,
  },
];

const SECONDARY_NAV_ITEMS: NavItem[] = [
  { title: "Agenda", url: "/planning", icon: CalendarDays },
  { title: "Progrès", url: "/stats", matchPrefixes: ["/statistics"], icon: TrendingUp },
  { title: "Ciblage", url: "/predictions", icon: Target },
  { title: "Duels", url: "/duels", matchPrefixes: ["/duel"], icon: Swords },
  { title: "Communauté", url: "/community", icon: MessageSquare },
];

function isRouteActive(pathname: string, item: NavItem): boolean {
  if (pathname === item.url || pathname.startsWith(`${item.url}/`)) return true;
  if (item.matchPrefixes) {
    return item.matchPrefixes.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );
  }
  return false;
}

const EASE_OUT_SNAP = [0.23, 1, 0.32, 1] as const;

export function AppSidebar() {
  const { isMobile } = useSidebar();
  if (isMobile) return null;
  return <DesktopAppSidebar />;
}

function DesktopAppSidebar() {
  const { state, toggleSidebar, isMobile, setOpenMobile } = useSidebar();
  const { studioTheme, setStudioTheme, resolvedMode } = useTheme();
  const collapsed = state === "collapsed" && !isMobile;
  const location = useLocation();
  const reducedMotion = useReducedMotion();
  const { unreadCount } = useNotifications();
  const {
    level,
    rankTitle,
    totalXp,
    levelProgressPercent,
    streakDays,
    badges,
    unlockedBadges,
    totalBadgesCount,
  } = useGamification();

  const isOnFichesRoute = FICHES_SUBITEMS.some((item) =>
    isRouteActive(location.pathname, item)
  );
  const isOnSecondaryRoute = SECONDARY_NAV_ITEMS.some((item) =>
    isRouteActive(location.pathname, item)
  );

  const [fichesOpen, setFichesOpen] = useState<boolean>(isOnFichesRoute);
  const [collapsedFichesOpen, setCollapsedFichesOpen] = useState<boolean>(false);
  const [moreExpanded, setMoreExpanded] = useState<boolean>(isOnSecondaryRoute);
  const [collapsedMoreOpen, setCollapsedMoreOpen] = useState<boolean>(false);
  const [collapsedPaletteOpen, setCollapsedPaletteOpen] = useState<boolean>(false);
  const [utilityRibbonOpen, setUtilityRibbonOpen] = useState<boolean>(false);
  const [isBadgeVaultOpen, setIsBadgeVaultOpen] = useState<boolean>(false);
  const [badgeVaultSection, setBadgeVaultSection] = useState<"dragon" | "distinctions">("distinctions");
  const utilityRibbonRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOnFichesRoute) setFichesOpen(true);
  }, [isOnFichesRoute]);

  useEffect(() => {
    if (isOnSecondaryRoute) setMoreExpanded(true);
  }, [isOnSecondaryRoute]);

  useEffect(() => {
    if (!utilityRibbonOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setUtilityRibbonOpen(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (utilityRibbonRef.current?.contains(target)) return;
      if (target.closest("[data-radix-popper-content-wrapper]")) return;
      if (target.closest("[role='dialog']")) return;
      setUtilityRibbonOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [utilityRibbonOpen]);

  const dragonStage = getDragonStageForLevel(level);

  const handleMobileNavClick = () => {
    if (isMobile) {
      setOpenMobile(false);
    }
  };

  const renderStandardNavItem = (item: NavItem) => {
    const Icon = item.icon;
    const active = isRouteActive(location.pathname, item);
    return (
      <SidebarMenuItem key={item.url}>
        <SidebarMenuButton asChild isActive={active}>
          <NavLink
            to={item.url}
            onClick={handleMobileNavClick}
            className={cn(
              "group/nav relative flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px] transition-[color,transform] duration-150 ease-out active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "text-foreground font-semibold"
                : "text-foreground/75 hover:text-foreground font-medium"
            )}
          >
            {active && (
              <motion.span
                layoutId="dawjangSidebarActivePill"
                transition={
                  reducedMotion
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 440, damping: 34 }
                }
                className="pointer-events-none absolute inset-0 rounded-xl bg-card shadow-[0_2px_10px_-4px_rgba(18,22,20,0.12)] ring-1 ring-border/90"
              />
            )}
            {active && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-0 top-2.5 bottom-2.5 z-10 w-[3px] rounded-r-full bg-primary"
              />
            )}
            <Icon
              className={cn(
                "relative z-10 h-[17px] w-[17px] shrink-0 transition-transform duration-150 ease-out group-hover/nav:translate-x-[1px]",
                active
                  ? "text-primary"
                  : "text-muted-foreground group-hover/nav:text-foreground"
              )}
              strokeWidth={active ? 2.1 : 1.8}
              aria-hidden="true"
            />
            <span className="relative z-10 truncate">{item.title}</span>
          </NavLink>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };

  const renderCollapsedLink = (item: NavItem) => {
    const Icon = item.icon;
    const active = isRouteActive(location.pathname, item);
    return (
      <SidebarMenuItem key={item.url} className="flex w-full justify-center">
        <Tooltip>
          <TooltipTrigger asChild>
            <NavLink
              to={item.url}
              aria-label={item.title}
              className={cn(
                "group/rail relative flex h-10 w-10 items-center justify-center rounded-full transition-[background-color,color,transform] duration-150 ease-out active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active
                  ? "bg-primary/12 text-primary"
                  : "text-foreground/75 hover:bg-foreground/[0.07] hover:text-foreground"
              )}
            >
              <Icon
                className="h-[19px] w-[19px] shrink-0 transition-transform duration-150 group-hover/rail:scale-105"
                strokeWidth={active ? 2.1 : 1.8}
                aria-hidden="true"
              />
            </NavLink>
          </TooltipTrigger>
          <TooltipContent
            side="right"
            sideOffset={12}
            className={SIDEBAR_TOOLTIP_CLASS}
          >
            {item.title}
          </TooltipContent>
        </Tooltip>
      </SidebarMenuItem>
    );
  };

  const navTop: NavItem[] = [
    { title: "Accueil", url: "/dashboard", icon: Home },
    { title: "Cours", url: "/library", matchPrefixes: ["/courses"], icon: BookOpen },
    {
      title: "QCM",
      url: "/qcm",
      matchPrefixes: ["/quiz", "/constructeur-qcm", "/create-quiz"],
      icon: CheckCircle2,
    },
    {
      title: "Résumés",
      url: "/summaries",
      matchPrefixes: ["/summary", "/generate-summary"],
      icon: FileText,
    },
  ];

  const examensItem: NavItem = {
    title: "Examens",
    url: "/examen-blanc",
    matchPrefixes: ["/exams", "/examens-blancs"],
    icon: GraduationCap,
  };

  return (
    <>
      <Sidebar
        collapsible="icon"
        data-collapsed-style={collapsed ? "seamless" : "panel"}
        style={
          {
            "--sidebar-width": "13.5rem",
            "--sidebar-width-icon": "4rem",
          } as React.CSSProperties
        }
        className={cn(
          "select-none transition-[width,background-color,border-color] duration-200",
          collapsed
            ? "border-r-0 border-transparent bg-transparent shadow-none"
            : "border-r border-sidebar-border bg-sidebar"
        )}
      >
        {/* 1. EN-TÊTE : DAWJANG + « STUDIO ACADÉMIQUE » (DÉPLIÉ) / LOGO ↔ OUVERTURE GEMINI (COMPRESSÉ) */}
        <SidebarHeader
          className={cn(
            "shrink-0",
            collapsed ? "px-0 pt-3 pb-2 items-center" : "pt-3.5 pb-2.5 px-3"
          )}
        >
          {!collapsed ? (
            <div className="flex items-center justify-between gap-1 px-0.5">
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    to="/"
                    onClick={handleMobileNavClick}
                    className="group/brand flex items-center gap-2 min-w-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <DawJangDragonIcon className="h-7 w-7 text-foreground shrink-0 transition-transform duration-200 ease-out group-hover/brand:scale-105" />
                    <div className="flex flex-col min-w-0">
                      <DawJangWordmark size="sm" />
                      <span className="text-[10px] font-medium tracking-[0.015em] text-muted-foreground leading-none mt-0.5 truncate">
                        Studio Académique
                      </span>
                    </div>
                  </Link>
                </TooltipTrigger>
                <TooltipContent
                  side="bottom"
                  sideOffset={8}
                  className={SIDEBAR_TOOLTIP_CLASS}
                >
                  Page d'accueil DawJang
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={toggleSidebar}
                    aria-label="Replier la barre latérale"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                  </button>
                </TooltipTrigger>
                <TooltipContent
                  side="right"
                  sideOffset={10}
                  className={SIDEBAR_TOOLTIP_CLASS}
                >
                  {isMobile ? "Fermer le menu" : "Replier (⌘B)"}
                </TooltipContent>
              </Tooltip>
            </div>
          ) : (
            <div className="flex flex-col items-center w-full">
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={toggleSidebar}
                    aria-label="Ouvrir la barre latérale"
                    className="group/expand relative flex h-11 w-11 items-center justify-center rounded-full text-foreground transition-colors duration-200 hover:bg-foreground/[0.08] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <DawJangDragonIcon
                      className="h-8 w-8 text-current transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] opacity-100 scale-100 rotate-0 group-hover/expand:opacity-0 group-hover/expand:scale-75 group-hover/expand:-rotate-6 group-focus-visible/expand:opacity-0 group-focus-visible/expand:scale-75"
                      aria-hidden="true"
                    />
                    <PanelLeftOpen
                      className="pointer-events-none absolute h-[23px] w-[23px] text-current transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] opacity-0 scale-75 rotate-6 group-hover/expand:opacity-100 group-hover/expand:scale-100 group-hover/expand:rotate-0 group-focus-visible/expand:opacity-100 group-focus-visible/expand:scale-100 group-focus-visible/expand:rotate-0"
                      strokeWidth={1.85}
                      aria-hidden="true"
                    />
                  </button>
                </TooltipTrigger>
                <TooltipContent
                  side="right"
                  sideOffset={12}
                  className={SIDEBAR_TOOLTIP_CLASS}
                >
                  Ouvrir la barre latérale
                </TooltipContent>
              </Tooltip>
            </div>
          )}
        </SidebarHeader>

        {/* 2. CORPS : 6 ESSENTIELS (DONT MENU DÉROULANT FICHES) + TIROIR « PLUS » */}
        <SidebarContent
          className={cn(
            "py-1.5 flex-1 min-h-0 flex flex-col overflow-y-auto overscroll-contain scrollbar-none",
            collapsed ? "px-1" : "px-2.5"
          )}
        >
          {!collapsed ? (
            <div className="flex flex-col gap-0.5">
              <SidebarMenu className="space-y-0.5">
                {navTop.map(renderStandardNavItem)}

                {/* MENU DÉROULANT « FICHES » (Flashcards + Smart Flashcards) */}
                <SidebarMenuItem>
                  <button
                    type="button"
                    onClick={() => setFichesOpen((v) => !v)}
                    aria-expanded={fichesOpen}
                    className={cn(
                      "group/fiches relative flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[13.5px] transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isOnFichesRoute
                        ? "bg-card/85 text-foreground font-semibold ring-1 ring-border/80"
                        : "text-foreground/75 hover:bg-card/55 hover:text-foreground font-medium"
                    )}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Layers
                        className={cn(
                          "h-[17px] w-[17px] shrink-0 transition-transform duration-150 group-hover/fiches:translate-x-[1px]",
                          isOnFichesRoute
                            ? "text-primary"
                            : "text-muted-foreground group-hover/fiches:text-foreground"
                        )}
                        strokeWidth={isOnFichesRoute ? 2.1 : 1.8}
                        aria-hidden="true"
                      />
                      <span className="truncate">Fiches</span>
                    </span>
                    <ChevronDown
                      className={cn(
                        "h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform duration-200 ease-out",
                        fichesOpen && "rotate-180 text-foreground"
                      )}
                      aria-hidden="true"
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {fichesOpen && (
                      <motion.div
                        initial={reducedMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                        transition={{ duration: 0.19, ease: EASE_OUT_SNAP }}
                        className="overflow-hidden"
                      >
                        <div className="mt-1 ml-3.5 pl-2.5 border-l border-border/80 space-y-0.5 py-0.5">
                          {FICHES_SUBITEMS.map((sub, idx) => {
                            const SubIcon = sub.icon;
                            const subActive = isRouteActive(location.pathname, sub);
                            return (
                              <motion.div
                                key={sub.url}
                                initial={reducedMotion ? false : { opacity: 0, x: -4 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{
                                  duration: 0.16,
                                  delay: reducedMotion ? 0 : idx * 0.04,
                                  ease: EASE_OUT_SNAP,
                                }}
                              >
                                <NavLink
                                  to={sub.url}
                                  onClick={handleMobileNavClick}
                                  className={cn(
                                    "flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                    subActive
                                      ? "bg-card text-foreground font-semibold shadow-2xs ring-1 ring-border/80"
                                      : "text-muted-foreground hover:bg-card/60 hover:text-foreground font-medium"
                                  )}
                                >
                                  <SubIcon
                                    className={cn(
                                      "h-3.5 w-3.5 shrink-0",
                                      subActive
                                        ? "text-primary"
                                        : "text-muted-foreground"
                                    )}
                                    strokeWidth={1.85}
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">{sub.title}</span>
                                </NavLink>
                              </motion.div>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </SidebarMenuItem>

                {renderStandardNavItem(examensItem)}
              </SidebarMenu>

              {/* TIROIR DISCRET « PLUS » */}
              <div className="mt-2 pt-2 border-t border-border/65">
                <button
                  type="button"
                  onClick={() => setMoreExpanded((v) => !v)}
                  aria-expanded={moreExpanded}
                  className="flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-card/55 hover:text-foreground active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="inline-flex items-center gap-2">
                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                    <span>Plus</span>
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-3.5 w-3.5 transition-transform duration-200 ease-out",
                      moreExpanded && "rotate-180"
                    )}
                    aria-hidden="true"
                  />
                </button>

                <AnimatePresence initial={false}>
                  {moreExpanded && (
                    <motion.div
                      initial={reducedMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      transition={{ duration: 0.2, ease: EASE_OUT_SNAP }}
                      className="overflow-hidden"
                    >
                      <SidebarMenu className="mt-1 space-y-0.5 pl-1">
                        {SECONDARY_NAV_ITEMS.map((item) => {
                          const Icon = item.icon;
                          const active = isRouteActive(location.pathname, item);
                          return (
                            <SidebarMenuItem key={item.url}>
                              <SidebarMenuButton asChild isActive={active}>
                                <NavLink
                                  to={item.url}
                                  onClick={handleMobileNavClick}
                                  className={cn(
                                    "flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                    active
                                      ? "bg-card text-foreground font-semibold shadow-2xs ring-1 ring-border/80"
                                      : "text-muted-foreground hover:bg-card/60 hover:text-foreground font-medium"
                                  )}
                                >
                                  <Icon
                                    className={cn(
                                      "h-3.5 w-3.5 shrink-0",
                                      active
                                        ? "text-primary"
                                        : "text-muted-foreground"
                                    )}
                                    strokeWidth={1.8}
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">{item.title}</span>
                                </NavLink>
                              </SidebarMenuButton>
                            </SidebarMenuItem>
                          );
                        })}
                      </SidebarMenu>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          ) : (
            /* RAIL COMPRESSÉ : 6 ESSENTIELS (FICHES EN POPOVER FLASHCARDS / SMART FLASHCARDS) + PLUS */
            <SidebarMenu className="items-center space-y-1 py-0.5">
              {navTop.map(renderCollapsedLink)}

              {/* Fiches Popover en mode compressé */}
              <SidebarMenuItem className="flex w-full justify-center">
                <Popover
                  open={collapsedFichesOpen}
                  onOpenChange={setCollapsedFichesOpen}
                >
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          aria-label="Fiches (Flashcards & Smart Flashcards)"
                          className={cn(
                            "flex h-10 w-10 items-center justify-center rounded-full transition-colors duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isOnFichesRoute
                              ? "bg-primary/12 text-primary"
                              : "text-foreground/75 hover:bg-foreground/[0.07] hover:text-foreground"
                          )}
                        >
                          <Layers
                            className="h-[19px] w-[19px]"
                            strokeWidth={isOnFichesRoute ? 2.1 : 1.8}
                            aria-hidden="true"
                          />
                        </button>
                      </PopoverTrigger>
                    </TooltipTrigger>
                    {!collapsedFichesOpen && (
                      <TooltipContent
                        side="right"
                        sideOffset={12}
                        className={SIDEBAR_TOOLTIP_CLASS}
                      >
                        Fiches
                      </TooltipContent>
                    )}
                  </Tooltip>

                  <PopoverContent
                    side="right"
                    align="start"
                    sideOffset={12}
                    className="w-52 rounded-2xl border border-border/90 bg-card/98 p-1.5 shadow-xl backdrop-blur-xl z-[80]"
                  >
                    <div className="space-y-0.5">
                      {FICHES_SUBITEMS.map((sub) => {
                        const SubIcon = sub.icon;
                        const active = isRouteActive(location.pathname, sub);
                        return (
                          <NavLink
                            key={sub.url}
                            to={sub.url}
                            onClick={() => setCollapsedFichesOpen(false)}
                            className={cn(
                              "flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors",
                              active
                                ? "bg-secondary text-foreground font-semibold"
                                : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                            )}
                          >
                            <SubIcon
                              className={cn(
                                "h-4 w-4 shrink-0",
                                active && "text-primary"
                              )}
                              strokeWidth={1.8}
                              aria-hidden="true"
                            />
                            <span>{sub.title}</span>
                          </NavLink>
                        );
                      })}
                    </div>
                  </PopoverContent>
                </Popover>
              </SidebarMenuItem>

              {renderCollapsedLink(examensItem)}

              {/* Popover discret « Plus » en mode compressé */}
              <SidebarMenuItem className="flex w-full justify-center pt-0.5">
                <Popover
                  open={collapsedMoreOpen}
                  onOpenChange={setCollapsedMoreOpen}
                >
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          aria-label="Plus d'outils"
                          className={cn(
                            "flex h-10 w-10 items-center justify-center rounded-full transition-colors duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            isOnSecondaryRoute
                              ? "bg-primary/12 text-primary"
                              : "text-foreground/70 hover:bg-foreground/[0.07] hover:text-foreground"
                          )}
                        >
                          <MoreHorizontal
                            className="h-[19px] w-[19px]"
                            strokeWidth={1.8}
                            aria-hidden="true"
                          />
                        </button>
                      </PopoverTrigger>
                    </TooltipTrigger>
                    {!collapsedMoreOpen && (
                      <TooltipContent
                        side="right"
                        sideOffset={12}
                        className={SIDEBAR_TOOLTIP_CLASS}
                      >
                        Plus d'outils
                      </TooltipContent>
                    )}
                  </Tooltip>

                  <PopoverContent
                    side="right"
                    align="start"
                    sideOffset={12}
                    className="w-48 rounded-2xl border border-border/90 bg-card/98 p-1.5 shadow-xl backdrop-blur-xl z-[80]"
                  >
                    <div className="space-y-0.5">
                      {SECONDARY_NAV_ITEMS.map((item) => {
                        const Icon = item.icon;
                        const active = isRouteActive(location.pathname, item);
                        return (
                          <NavLink
                            key={item.url}
                            to={item.url}
                            onClick={() => setCollapsedMoreOpen(false)}
                            className={cn(
                              "flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] font-medium transition-colors",
                              active
                                ? "bg-secondary text-foreground font-semibold"
                                : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                            )}
                          >
                            <Icon
                              className={cn(
                                "h-4 w-4 shrink-0",
                                active && "text-primary"
                              )}
                              strokeWidth={1.8}
                              aria-hidden="true"
                            />
                            <span>{item.title}</span>
                          </NavLink>
                        );
                      })}
                    </div>
                  </PopoverContent>
                </Popover>
              </SidebarMenuItem>
            </SidebarMenu>
          )}
        </SidebarContent>

        {/* 3. PIED DE SIDEBAR : BANDEROLE UTILITAIRE DÉROULANTE VERS LE HAUT + COMPAGNON DRAGON + PROFIL */}
        <SidebarFooter
          className={cn(
            "shrink-0 relative",
            collapsed
              ? "border-t-0 px-0 pt-2 pb-3.5 items-center gap-1.5"
              : "border-t border-border/70 p-2.5 space-y-2"
          )}
        >
          {!collapsed ? (
            <>
              {/* Compagnon Dragon évolutif compact */}
              <button
                type="button"
                onClick={() => {
                  setBadgeVaultSection("dragon");
                  setIsBadgeVaultOpen(true);
                }}
                style={{ borderColor: `${dragonStage.accentHex}45` }}
                className="group flex w-full items-center gap-2 rounded-xl border bg-card/90 px-2 py-1.5 text-left transition-colors hover:border-foreground/25 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <DawJangDragonMascot
                  level={level}
                  mood={
                    /^\/(quiz|flashcards|examen-blanc|examens-blancs|exams|cas-clinique|daily-case|duel|infini)/i.test(
                      location.pathname
                    )
                      ? "focus"
                      : streakDays >= 3
                      ? "streak"
                      : "idle"
                  }
                  listenToLiveEvents
                  size="xs"
                  showStageCrest
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-1.5 text-[11px]">
                    <span className="font-semibold text-foreground truncate">
                      {dragonStage.shortName}
                    </span>
                    <span
                      style={{ color: dragonStage.badgeTextHex }}
                      className="font-mono text-[10px] font-semibold tabular-nums shrink-0"
                    >
                      LV.{level}
                    </span>
                  </div>
                  <div className="h-1 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full w-full origin-left rounded-full transition-transform duration-300"
                      style={{
                        backgroundColor: dragonStage.accentHex,
                        transform: `scaleX(${Math.max(0.06, levelProgressPercent / 100)})`,
                      }}
                    />
                  </div>
                </div>
              </button>

              {/* Banderole utilitaire qui se déroule vers le haut sans décaler la sidebar */}
              <div ref={utilityRibbonRef} className="relative">
                <AnimatePresence>
                  {utilityRibbonOpen && (
                    <motion.div
                      initial={
                        reducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, y: 12, scaleY: 0.88 }
                      }
                      animate={{ opacity: 1, y: 0, scaleY: 1 }}
                      exit={
                        reducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, y: 10, scaleY: 0.9 }
                      }
                      transition={{ duration: 0.2, ease: EASE_OUT_SNAP }}
                      style={{ transformOrigin: "bottom center" }}
                      className="absolute bottom-full left-0 right-0 z-40 mb-2 rounded-xl border border-border/95 bg-card/98 p-1.5 shadow-[0_-14px_34px_-12px_rgba(18,22,20,0.24)] backdrop-blur-xl space-y-0.5"
                    >
                      <motion.div
                        initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.16, delay: 0.03 }}
                        className="flex items-center justify-between rounded-lg px-2 py-1 hover:bg-secondary/60 transition-colors"
                      >
                        <span className="text-[12px] font-medium text-foreground">
                          Notifications
                        </span>
                        <NotificationsDropdown collapsed={false} />
                      </motion.div>

                      <motion.div
                        initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.16, delay: 0.06 }}
                        className="flex items-center justify-between rounded-lg px-2 py-1 hover:bg-secondary/60 transition-colors"
                      >
                        <span className="text-[12px] font-medium text-foreground">
                          Apparence
                        </span>
                        <ThemeToggle />
                      </motion.div>

                      <motion.div
                        initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.16, delay: 0.08 }}
                        className="rounded-lg px-2 py-1.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-medium text-muted-foreground">
                            Thème du Studio
                          </span>
                          <span className="text-[10px] font-medium text-foreground truncate max-w-[90px]">
                            {STUDIO_THEMES.find((t) => t.id === studioTheme)?.name.split(" ")[0]}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-1">
                          {STUDIO_THEMES.map((item) => {
                            const selected = studioTheme === item.id;
                            const dotColor =
                              resolvedMode === "dark"
                                ? item.previewDark[3]
                                : item.previewLight[3];
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => setStudioTheme(item.id)}
                                title={item.name}
                                aria-label={`Activer le thème ${item.name}`}
                                aria-pressed={selected}
                                className={cn(
                                  "relative flex h-5 w-5 items-center justify-center rounded-full transition-transform duration-150 hover:scale-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                  selected &&
                                    "ring-2 ring-foreground ring-offset-2 ring-offset-card scale-105"
                                )}
                                style={{ backgroundColor: dotColor }}
                              />
                            );
                          })}
                        </div>
                      </motion.div>

                      <motion.div
                        initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.16, delay: 0.1 }}
                      >
                        <NavLink
                          to="/settings"
                          onClick={() => {
                            setUtilityRibbonOpen(false);
                            handleMobileNavClick();
                          }}
                          className="flex items-center justify-between rounded-lg px-2 py-1.5 text-[12px] font-medium text-foreground hover:bg-secondary/60 transition-colors"
                        >
                          <span>Paramètres</span>
                          <Settings className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                        </NavLink>
                      </motion.div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Profil + Bouton déclencheur de la banderole vers le haut */}
                <div className="flex items-center justify-between rounded-xl border border-border/80 bg-card/90 px-2 py-1 w-full overflow-hidden">
                  <UserAvatar
                    collapsed={false}
                    hideNotifications={true}
                    extraActions={
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            onClick={() => setUtilityRibbonOpen((v) => !v)}
                            aria-expanded={utilityRibbonOpen}
                            aria-label="Afficher Notifications, Thème et Paramètres"
                            className={cn(
                              "relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              utilityRibbonOpen
                                ? "bg-foreground text-background"
                                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                            )}
                          >
                            {utilityRibbonOpen ? (
                              <ChevronUp className="h-3.5 w-3.5 rotate-180 transition-transform" aria-hidden="true" />
                            ) : (
                              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            {unreadCount > 0 && !utilityRibbonOpen && (
                              <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-primary" />
                            )}
                          </button>
                        </TooltipTrigger>
                        <TooltipContent
                          side="top"
                          sideOffset={6}
                          className={SIDEBAR_TOOLTIP_CLASS}
                        >
                          Notifications · Thème · Paramètres
                        </TooltipContent>
                      </Tooltip>
                    }
                  />
                </div>
              </div>
            </>
          ) : (
            /* MODE COMPRESSÉ : BANDEROLE UTILITAIRE DÉROULANTE VERS LE HAUT + AVATAR */
            <div ref={utilityRibbonRef} className="relative flex flex-col items-center gap-1.5 w-full">
              <AnimatePresence>
                {utilityRibbonOpen && (
                  <motion.div
                    initial={
                      reducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, y: 14, scale: 0.9 }
                    }
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={
                      reducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, y: 10, scale: 0.9 }
                    }
                    transition={{ duration: 0.2, ease: EASE_OUT_SNAP }}
                    style={{ transformOrigin: "bottom center" }}
                    className="absolute bottom-full left-1/2 -translate-x-1/2 z-40 mb-2 flex flex-col items-center gap-1 rounded-full border border-border/90 bg-card/95 py-1.5 px-1 shadow-[0_-12px_30px_-10px_rgba(18,22,20,0.24)] backdrop-blur-xl"
                  >
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          onClick={() => {
                            setUtilityRibbonOpen(false);
                            setBadgeVaultSection("distinctions");
                            setIsBadgeVaultOpen(true);
                          }}
                          aria-label={`${dragonStage.name} · LV.${level}`}
                          className="flex h-9 w-9 items-center justify-center rounded-full text-foreground/75 transition-colors hover:bg-foreground/[0.07] hover:text-foreground"
                        >
                          <Award className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent
                        side="right"
                        sideOffset={12}
                        className={SIDEBAR_TOOLTIP_CLASS}
                      >
                        Distinctions ({unlockedBadges.length}/{totalBadgesCount})
                      </TooltipContent>
                    </Tooltip>

                    <NotificationsDropdown collapsed={true} />

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <ThemeToggle minimal hideNativeTitle className="h-9 w-9" />
                      </TooltipTrigger>
                      <TooltipContent
                        side="right"
                        sideOffset={12}
                        className={SIDEBAR_TOOLTIP_CLASS}
                      >
                        Mode clair / sombre
                      </TooltipContent>
                    </Tooltip>

                    <Popover
                      open={collapsedPaletteOpen}
                      onOpenChange={setCollapsedPaletteOpen}
                    >
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <PopoverTrigger asChild>
                            <button
                              type="button"
                              aria-label="Couleur du Studio"
                              className="flex h-9 w-9 items-center justify-center rounded-full text-foreground/75 transition-colors hover:bg-foreground/[0.07] hover:text-foreground"
                            >
                              <Palette
                                className="h-[18px] w-[18px] text-primary"
                                strokeWidth={1.85}
                                aria-hidden="true"
                              />
                            </button>
                          </PopoverTrigger>
                        </TooltipTrigger>
                        {!collapsedPaletteOpen && (
                          <TooltipContent
                            side="right"
                            sideOffset={12}
                            className={SIDEBAR_TOOLTIP_CLASS}
                          >
                            Thème de couleur
                          </TooltipContent>
                        )}
                      </Tooltip>

                      <PopoverContent
                        side="right"
                        align="end"
                        sideOffset={12}
                        className="w-56 rounded-2xl border border-border bg-card/98 p-2 shadow-xl backdrop-blur-xl z-[85]"
                      >
                        <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Thème du Studio
                        </p>
                        <div className="space-y-0.5">
                          {STUDIO_THEMES.map((item) => {
                            const selected = studioTheme === item.id;
                            const dotColor =
                              resolvedMode === "dark"
                                ? item.previewDark[3]
                                : item.previewLight[3];
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  setStudioTheme(item.id);
                                  setCollapsedPaletteOpen(false);
                                }}
                                className={cn(
                                  "flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-left text-[12.5px] transition-colors",
                                  selected
                                    ? "bg-primary/12 text-foreground font-semibold"
                                    : "text-muted-foreground hover:bg-secondary hover:text-foreground font-medium"
                                )}
                              >
                                <span
                                  className={cn(
                                    "h-3.5 w-3.5 rounded-full shrink-0 border border-black/10 dark:border-white/20",
                                    selected && "ring-2 ring-primary ring-offset-1 ring-offset-card"
                                  )}
                                  style={{ backgroundColor: dotColor }}
                                />
                                <span className="truncate">{item.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </PopoverContent>
                    </Popover>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <NavLink
                          to="/settings"
                          onClick={() => setUtilityRibbonOpen(false)}
                          aria-label="Paramètres"
                          className={cn(
                            "flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            location.pathname === "/settings"
                              ? "bg-primary/12 text-primary"
                              : "text-foreground/75 hover:bg-foreground/[0.07] hover:text-foreground"
                          )}
                        >
                          <Settings className="h-[18px] w-[18px]" strokeWidth={1.8} />
                        </NavLink>
                      </TooltipTrigger>
                      <TooltipContent
                        side="right"
                        sideOffset={12}
                        className={SIDEBAR_TOOLTIP_CLASS}
                      >
                        Paramètres
                      </TooltipContent>
                    </Tooltip>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Trace Compagnon Persistante en sidebar repliée (Dragon + anneau XP circulaire + flamme) */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <div>
                    <DragonCompanionMedallion
                      level={level}
                      levelProgressPercent={levelProgressPercent}
                      streakDays={streakDays}
                      size="md"
                      onClick={() => {
                        setUtilityRibbonOpen(false);
                        setBadgeVaultSection("dragon");
                        setIsBadgeVaultOpen(true);
                      }}
                    />
                  </div>
                </TooltipTrigger>
                <TooltipContent
                  side="right"
                  sideOffset={12}
                  className={SIDEBAR_TOOLTIP_CLASS}
                >
                  {dragonStage.name} · LV.{level} ({levelProgressPercent}%)
                </TooltipContent>
              </Tooltip>

              {/* Déclencheur circulaire de la banderole vers le haut */}
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => setUtilityRibbonOpen((v) => !v)}
                    aria-expanded={utilityRibbonOpen}
                    aria-label="Ouvrir Notifications, Thème et Paramètres"
                    className={cn(
                      "relative flex h-10 w-10 items-center justify-center rounded-full transition-[background-color,color,transform] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      utilityRibbonOpen
                        ? "bg-foreground text-background"
                        : "text-foreground/75 hover:bg-foreground/[0.07] hover:text-foreground"
                    )}
                  >
                    <ChevronUp
                      className={cn(
                        "h-[19px] w-[19px] transition-transform duration-200 ease-out",
                        utilityRibbonOpen && "rotate-180"
                      )}
                      strokeWidth={1.9}
                      aria-hidden="true"
                    />
                    {unreadCount > 0 && !utilityRibbonOpen && (
                      <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-primary ring-2 ring-background" />
                    )}
                  </button>
                </TooltipTrigger>
                {!utilityRibbonOpen && (
                  <TooltipContent
                    side="right"
                    sideOffset={12}
                    className={SIDEBAR_TOOLTIP_CLASS}
                  >
                    Notifications · Thème · Paramètres
                  </TooltipContent>
                )}
              </Tooltip>

              <UserAvatar collapsed={true} hideNotifications={true} />
            </div>
          )}
        </SidebarFooter>
      </Sidebar>

      <BadgeDisplayModal
        isOpen={isBadgeVaultOpen}
        onClose={() => setIsBadgeVaultOpen(false)}
        initialSection={badgeVaultSection}
      />
    </>
  );
}

export default AppSidebar;
