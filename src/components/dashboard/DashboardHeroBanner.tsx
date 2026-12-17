import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Award,
  BookOpen,
  CalendarDays,
  Check,
  FileText,
  Flame,
  GraduationCap,
  Layers,
  MessageSquare,
  MoreHorizontal,
  Palette,
  Plus,
  RotateCcw,
  Settings,
  Swords,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { PlanTierIconBadge, type PlanBadgeTier } from "@/components/UserAvatar";
import {
  DawJangDragonMascot,
  getDragonStageForLevel,
  type MascotMood,
} from "@/components/mascot/DawJangDragonMascot";
import { useGenerationTracker } from "@/contexts/GenerationTrackerContext";
import { useTheme } from "@/components/ThemeProvider";
import { STUDIO_THEMES, STUDIO_THEME_MAP } from "@/lib/studioThemes";
import { XP_ORB_LANDED_EVENT } from "@/components/mascot/XpOrbFlightLayer";
import { cn } from "@/lib/utils";

export type BannerThemeId = "studio" | "botanical" | "terracotta" | "mineral";

const BANNER_THEME_STORAGE_KEY = "dawjang_dashboard_banner_theme_v2";
export const DASHBOARD_GREETING_SESSION_KEY = "dawjang_dragon_greeted_session_v1";

interface BannerPalette {
  id: BannerThemeId;
  label: string;
  swatch: string;
  isAdaptiveLight?: boolean;
  bgStops: [string, string];
  tileRgb: string;
  waveStrokes: [string, string, string, string];
  accentGlow: string;
}

const BANNER_THEMES: Record<Exclude<BannerThemeId, "studio">, BannerPalette> = {
  botanical: {
    id: "botanical",
    label: "Forêt botanique",
    swatch: "#14533E",
    bgStops: ["#0F221C", "#16352A"],
    tileRgb: "194, 228, 211",
    waveStrokes: [
      "rgba(194, 228, 211, 0.24)",
      "rgba(232, 185, 132, 0.22)",
      "rgba(130, 198, 168, 0.18)",
      "rgba(255, 255, 255, 0.12)",
    ],
    accentGlow: "rgba(116, 198, 157, 0.14)",
  },
  terracotta: {
    id: "terracotta",
    label: "Encre terracotta",
    swatch: "#C96442",
    bgStops: ["#1C1513", "#2B1D18"],
    tileRgb: "238, 188, 162",
    waveStrokes: [
      "rgba(232, 152, 118, 0.28)",
      "rgba(244, 214, 184, 0.20)",
      "rgba(201, 100, 66, 0.24)",
      "rgba(255, 255, 255, 0.11)",
    ],
    accentGlow: "rgba(217, 107, 67, 0.16)",
  },
  mineral: {
    id: "mineral",
    label: "Papier minéral",
    swatch: "#D8D0C2",
    isAdaptiveLight: true,
    bgStops: ["#F1ECE2", "#EAE3D6"],
    tileRgb: "20, 83, 62",
    waveStrokes: [
      "rgba(20, 83, 62, 0.20)",
      "rgba(194, 96, 60, 0.18)",
      "rgba(24, 24, 27, 0.10)",
      "rgba(20, 83, 62, 0.11)",
    ],
    accentGlow: "rgba(20, 83, 62, 0.08)",
  },
};

export interface DashboardHeroBannerProps {
  fullName: string;
  avatarUrl: string | null;
  studyLevel: string;
  university: string;
  planTier: PlanBadgeTier;
  planName: string;
  dueFsrsCount: number;
  level: number;
  rankTitle: string;
  xpInCurrentLevel: number;
  xpRequiredForNextLevel: number;
  levelProgressPercent: number;
  streakDays: number;
  unlockedBadgesCount: number;
  totalBadgesCount?: number;
  onOpenBadges: (section?: "dragon" | "distinctions") => void;
  onStartFsrs: () => void;
}

function getTimeAwareGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return "Bonjour";
  if (hour >= 12 && hour < 18) return "Bon après-midi";
  return "Bonsoir";
}

function getFirstName(fullName: string): string {
  const cleaned = fullName.trim();
  if (!cleaned) return "Étudiant";
  return cleaned.split(/\s+/)[0];
}

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "DJ";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export const DashboardHeroBanner: React.FC<DashboardHeroBannerProps> = ({
  fullName,
  avatarUrl,
  studyLevel,
  university,
  planTier,
  planName,
  dueFsrsCount,
  level,
  rankTitle,
  xpInCurrentLevel,
  xpRequiredForNextLevel,
  levelProgressPercent,
  streakDays,
  unlockedBadgesCount,
  totalBadgesCount = 48,
  onOpenBadges,
  onStartFsrs,
}) => {
  const navigate = useNavigate();
  const { studioTheme, setStudioTheme, resolvedMode } = useTheme();
  const { hasActiveGeneration } = useGenerationTracker();
  const sectionRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: 0.72, y: 0.5, active: false });

  const [menuOpen, setMenuOpen] = useState(false);
  const [dragonPoke, setDragonPoke] = useState(false);
  const [absorbPulse, setAbsorbPulse] = useState(false);
  const [sessionGreeting, setSessionGreeting] = useState<boolean>(() => {
    if (typeof sessionStorage === "undefined") return false;
    try {
      return !sessionStorage.getItem(DASHBOARD_GREETING_SESSION_KEY);
    } catch {
      return false;
    }
  });
  const [liveQuip, setLiveQuip] = useState<string | null>(null);
  const pokeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [bannerTheme, setBannerTheme] = useState<BannerThemeId>(() => {
    try {
      const saved = localStorage.getItem(BANNER_THEME_STORAGE_KEY);
      if (
        saved === "studio" ||
        saved === "botanical" ||
        saved === "terracotta" ||
        saved === "mineral"
      ) {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return "studio";
  });

  const handleThemeSelect = (next: BannerThemeId) => {
    setBannerTheme(next);
    try {
      localStorage.setItem(BANNER_THEME_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const handleDragonClick = () => {
    setDragonPoke(true);
    if (pokeTimerRef.current) clearTimeout(pokeTimerRef.current);
    pokeTimerRef.current = setTimeout(() => setDragonPoke(false), 1800);
    onOpenBadges("dragon");
  };

  // Accueil vivant à la première arrivée de session (salut corps entier "greeting" pendant 3.4 s)
  useEffect(() => {
    if (!sessionGreeting) return;
    try {
      sessionStorage.setItem(DASHBOARD_GREETING_SESSION_KEY, "1");
    } catch {
      // ignore storage errors
    }
    const timer = setTimeout(() => setSessionGreeting(false), 3400);
    return () => clearTimeout(timer);
  }, [sessionGreeting]);

  // Micro-rebond d'absorption lorsqu'un orbe XP atterrit sur la barre de progression du Dragon
  useEffect(() => {
    if (typeof window === "undefined") return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onOrbLanded = () => {
      setAbsorbPulse(true);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setAbsorbPulse(false), 340);
    };
    window.addEventListener(XP_ORB_LANDED_EVENT, onOrbLanded);
    return () => {
      window.removeEventListener(XP_ORB_LANDED_EVENT, onOrbLanded);
      if (timer) clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (pokeTimerRef.current) clearTimeout(pokeTimerRef.current);
    };
  }, []);

  const dragonStage = getDragonStageForLevel(level);
  const hour = new Date().getHours();
  const dragonMood: MascotMood = hasActiveGeneration
    ? "forging"
    : sessionGreeting
    ? "greeting"
    : dragonPoke
    ? "celebrate"
    : dueFsrsCount > 0
    ? "encourage"
    : streakDays >= 3
    ? "streak"
    : hour >= 22 || hour < 5
    ? "resting"
    : "idle";

  const greetingLine = dueFsrsCount > 0
    ? `${dueFsrsCount} carte${dueFsrsCount > 1 ? "s" : ""} FSRS t'attendent — on les verrouille ?`
    : streakDays >= 3
    ? `Flamme de ${streakDays} jours intacte ! Prêt pour la garde ?`
    : `Bon retour ${getFirstName(fullName)} ! Prêt à décrocher des points ?`;

  // Animated woven mosaic + harmonic contour waves on lightweight 2D canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    const host = sectionRef.current;
    if (!canvas || !host) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let width = 0;
    let height = 0;
    let rafId = 0;
    let isVisible = true;
    let startTime = performance.now();

    const resize = () => {
      const rect = host.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (now: number) => {
      const t = reducedMotion ? 1.4 : (now - startTime) * 0.00055;
      const isDocDark = document.documentElement.classList.contains("dark");

      let bgStops: [string, string];
      let tileRgb: string;
      let waveStrokes: [string, string, string, string];
      let accentGlow: string;
      let isAdaptiveLight = false;

      if (bannerTheme === "studio") {
        const stBanner = STUDIO_THEME_MAP[studioTheme].banner;
        isAdaptiveLight = Boolean(stBanner.isAdaptiveLight);
        bgStops = isDocDark ? stBanner.bgStopsDark : stBanner.bgStopsLight;
        tileRgb = isDocDark ? stBanner.tileRgbDark : stBanner.tileRgbLight;
        waveStrokes = isDocDark ? stBanner.waveStrokesDark : stBanner.waveStrokesLight;
        accentGlow = isDocDark ? stBanner.accentGlowDark : stBanner.accentGlowLight;
      } else {
        const palette = BANNER_THEMES[bannerTheme];
        isAdaptiveLight = Boolean(palette.isAdaptiveLight);
        const useDarkMineral = isAdaptiveLight && isDocDark;
        bgStops = useDarkMineral ? ["#191816", "#141312"] : palette.bgStops;
        tileRgb = useDarkMineral ? "220, 228, 222" : palette.tileRgb;
        waveStrokes = useDarkMineral
          ? [
              "rgba(180, 218, 198, 0.18)",
              "rgba(224, 152, 120, 0.16)",
              "rgba(255, 255, 255, 0.08)",
              "rgba(180, 218, 198, 0.10)",
            ]
          : palette.waveStrokes;
        accentGlow = useDarkMineral ? "rgba(116, 198, 157, 0.09)" : palette.accentGlow;
      }

      const useLightSurface = isAdaptiveLight && !isDocDark;

      ctx.clearRect(0, 0, width, height);

      const bgGrad = ctx.createLinearGradient(0, 0, width, height);
      bgGrad.addColorStop(0, bgStops[0]);
      bgGrad.addColorStop(1, bgStops[1]);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      const glowX = width * (pointerRef.current.active ? 0.58 + pointerRef.current.x * 0.28 : 0.78);
      const glowY = height * (pointerRef.current.active ? 0.25 + pointerRef.current.y * 0.5 : 0.42);
      const rad = Math.max(width * 0.36, 220);
      const radGrad = ctx.createRadialGradient(glowX, glowY, 10, glowX, glowY, rad);
      radGrad.addColorStop(0, accentGlow);
      radGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = radGrad;
      ctx.fillRect(0, 0, width, height);

      const step = width < 520 ? 18 : 20;
      const tileSize = 5;
      const startCol = Math.floor((width * 0.22) / step);
      const cols = Math.ceil(width / step);
      const rows = Math.ceil(height / step);

      for (let c = startCol; c < cols; c++) {
        const x = c * step + 6;
        const horizontalWeight = Math.min(1, Math.max(0, (x - width * 0.24) / (width * 0.52)));
        for (let r = 0; r < rows; r++) {
          const y = r * step + 6;
          const waveField =
            Math.sin(c * 0.36 - t * 2.1 + Math.cos(r * 0.42 + t * 0.9)) * 0.5 + 0.5;
          const secondaryField =
            Math.cos((c - r) * 0.24 + t * 1.4) * 0.5 + 0.5;
          const combined = waveField * 0.65 + secondaryField * 0.35;

          if (combined < 0.42) continue;

          const baseAlpha = useLightSurface ? 0.14 : 0.19;
          const alpha = (combined - 0.42) * 1.7 * baseAlpha * horizontalWeight;
          if (alpha < 0.015) continue;

          ctx.fillStyle = `rgba(${tileRgb}, ${alpha.toFixed(3)})`;
          const s = tileSize + (combined - 0.5) * 2.2;
          ctx.beginPath();
          if (typeof ctx.roundRect === "function") {
            ctx.roundRect(x, y, s, s, 1.5);
          } else {
            ctx.rect(x, y, s, s);
          }
          ctx.fill();
        }
      }

      const px = pointerRef.current.x * width;
      const py = pointerRef.current.y * height;

      waveStrokes.forEach((stroke, idx) => {
        ctx.beginPath();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = idx === 0 ? 1.5 : 1.1;

        const baseY = height * (0.28 + idx * 0.16);
        const amp = height * 0.11 + idx * 4;
        const freq = 0.0055 + idx * 0.0014;
        const phase = t * (1.35 + idx * 0.28) + idx * 1.3;
        const segment = 14;

        for (let x = 0; x <= width + segment; x += segment) {
          let y =
            baseY +
            Math.sin(x * freq + phase) * amp +
            Math.cos(x * freq * 1.7 - phase * 0.65) * (amp * 0.36);

          if (pointerRef.current.active) {
            const dx = x - px;
            const dy = y - py;
            const distSq = dx * dx + dy * dy;
            if (distSq < 26000) {
              const pull = (1 - distSq / 26000) * 14;
              y += dy >= 0 ? pull : -pull;
            }
          }

          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });
    };

    resize();
    drawFrame(performance.now());

    const ro = new ResizeObserver(() => {
      resize();
      if (reducedMotion) drawFrame(performance.now());
    });
    ro.observe(host);

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(host);

    const mo = new MutationObserver(() => {
      drawFrame(performance.now());
    });
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-studio-theme"],
    });

    if (!reducedMotion) {
      startTime = performance.now();
      const loop = (now: number) => {
        if (isVisible && !document.hidden) {
          drawFrame(now);
        }
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      mo.disconnect();
    };
  }, [bannerTheme, studioTheme, resolvedMode]);

  const activeStudioBanner = STUDIO_THEME_MAP[studioTheme].banner;
  const isAdaptiveBanner =
    bannerTheme === "mineral" ||
    (bannerTheme === "studio" && Boolean(activeStudioBanner.isAdaptiveLight));
  const isLightBanner = isAdaptiveBanner && resolvedMode !== "dark";
  const firstName = getFirstName(fullName);
  const initials = getInitials(fullName);
  const greeting = getTimeAwareGreeting();

  // Outils harmonisés avec la sidebar (zéro Mode Infini, Flashcards & Smart Flashcards)
  const studioShortcuts = [
    { label: "Cours", route: "/library", icon: BookOpen },
    { label: "Nouveau résumé", route: "/summaries/new", icon: FileText },
    { label: "Flashcards", route: "/flashcards", icon: Layers },
    { label: "Smart Flashcards", route: "/smart-flashcards", icon: Layers },
    { label: "Examens", route: "/examen-blanc", icon: GraduationCap },
    { label: "Agenda", route: "/planning", icon: CalendarDays },
    { label: "Progrès", route: "/stats", icon: TrendingUp },
    { label: "Ciblage", route: "/predictions", icon: Target },
    { label: "Duels", route: "/duels", icon: Swords },
    { label: "Communauté", route: "/community", icon: MessageSquare },
  ];

  return (
    <section
      ref={sectionRef}
      aria-label="En-tête personnalisé du studio"
      onPointerMove={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          pointerRef.current = {
            x: (e.clientX - rect.left) / rect.width,
            y: (e.clientY - rect.top) / rect.height,
            active: true,
          };
        }
      }}
      onPointerLeave={() => {
        pointerRef.current.active = false;
      }}
      className={cn(
        "relative overflow-hidden rounded-[22px] border transition-colors",
        isLightBanner
          ? "border-border text-foreground"
          : "border-white/10 text-white shadow-[0_18px_42px_-24px_rgba(12,18,24,0.52)]"
      )}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0",
          isLightBanner
            ? "bg-gradient-to-r from-background/65 via-background/25 to-transparent"
            : "bg-gradient-to-r from-black/28 via-black/10 to-transparent"
        )}
      />

      <div className="relative z-10 flex flex-col gap-5 px-5 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-7 sm:py-7">
        {/* Gauche : Avatar utilisateur + Salut personnalisé + État réel FSRS-6 */}
        <div className="flex items-center gap-4 min-w-0">
          <button
            type="button"
            onClick={() => navigate("/settings")}
            aria-label="Modifier votre profil et votre avatar"
            className="group relative shrink-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-transparent"
          >
            <div
              className={cn(
                "flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center overflow-hidden rounded-2xl border font-semibold text-base transition-transform duration-200 group-hover:scale-[1.03]",
                isLightBanner
                  ? "border-border bg-foreground text-background"
                  : "border-white/25 bg-white/12 text-white backdrop-blur-xs"
              )}
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={fullName}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{initials}</span>
              )}
            </div>

            <PlanTierIconBadge
              tier={planTier}
              size="xs"
              className={cn(
                "absolute -bottom-1 -right-1 ring-2",
                isLightBanner ? "ring-background" : "ring-black/45"
              )}
            />
          </button>

          <div className="min-w-0 space-y-1">
            <h1 className="font-serif text-[26px] sm:text-[32px] font-normal leading-[1.12] tracking-[-0.02em] truncate">
              {greeting}, {firstName}
            </h1>
            <p
              className={cn(
                "flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] leading-snug",
                isLightBanner
                  ? "text-muted-foreground"
                  : "text-white/75"
              )}
            >
              <span className="font-medium">
                {studyLevel}
                {university ? `, ${university}` : ""}
              </span>
              <span
                className={cn(
                  "tabular-nums",
                  dueFsrsCount > 0
                    ? isLightBanner
                      ? "font-semibold text-primary"
                      : "font-medium text-amber-200"
                    : ""
                )}
              >
                {dueFsrsCount > 0
                  ? `${dueFsrsCount} révision${dueFsrsCount > 1 ? "s" : ""} FSRS-6 en attente`
                  : "Révisions FSRS-6 à jour"}
              </span>
            </p>
          </div>
        </div>

        {/* Droite : Scène libre Dragon vivant (96–112 px, micro-comportements actifs) + Action principale + Menu ••• */}
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {/* Compagnon Dragon libre sans découpe circulaire + bulle d'accueil vivante */}
          <div className="relative flex items-center gap-2.5">
            {(sessionGreeting || liveQuip) && (
              <div
                role="status"
                className={cn(
                  "pointer-events-none hidden sm:block max-w-[215px] rounded-2xl border px-3 py-1.5 text-[11.5px] font-medium leading-snug shadow-md backdrop-blur-md transition-opacity duration-200",
                  isLightBanner
                    ? "border-border bg-card/95 text-foreground"
                    : "border-white/20 bg-black/45 text-white"
                )}
              >
                {liveQuip || greetingLine}
              </div>
            )}

            <div className="relative -my-3 flex items-center gap-2">
              <div className="h-24 w-24 sm:h-28 sm:w-28 shrink-0 drop-shadow-[0_12px_22px_rgba(10,20,16,0.28)]">
                <DawJangDragonMascot
                  level={level}
                  mood={dragonMood}
                  prop={streakDays >= 5 ? "fireTorch" : "none"}
                  isSpeaking={sessionGreeting || Boolean(liveQuip)}
                  size="lg"
                  className="h-24 w-24 sm:h-28 sm:w-28"
                  interactive
                  onQuip={(text) => {
                    setLiveQuip(text);
                    if (pokeTimerRef.current) clearTimeout(pokeTimerRef.current);
                    pokeTimerRef.current = setTimeout(() => setLiveQuip(null), 2800);
                  }}
                />
              </div>

              <button
                type="button"
                onClick={handleDragonClick}
                data-dragon-xp-target="true"
                aria-label={`${dragonStage.name}, stade ${dragonStage.stage} sur 5, niveau ${level}. Ouvrir Mon Dragon`}
                className={cn(
                  "inline-flex flex-col items-start rounded-xl border px-2.5 py-1.5 text-left leading-tight transition-[background-color,border-color,transform] duration-150 hover:-translate-y-[1px] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  absorbPulse && "scale-105 ring-2 ring-emerald-400/75",
                  isLightBanner
                    ? "border-border bg-card/90 hover:bg-card"
                    : "border-white/15 bg-white/10 hover:bg-white/15"
                )}
              >
                <span className="text-[11.5px] sm:text-[12px] font-semibold">
                  {dragonStage.shortName}
                </span>
                <span
                  className={cn(
                    "font-mono text-[10px] tabular-nums",
                    isLightBanner ? "text-muted-foreground" : "text-white/75"
                  )}
                >
                  St.{dragonStage.stage}/5 · LV.{level}
                </span>
                <span className="mt-1 h-1 w-16 overflow-hidden rounded-full bg-black/15 dark:bg-white/15">
                  <span
                    className="block h-full origin-left rounded-full bg-emerald-400 transition-transform duration-300"
                    style={{ transform: `scaleX(${Math.max(0.08, levelProgressPercent / 100)})` }}
                  />
                </span>
              </button>
            </div>
          </div>

          {dueFsrsCount > 0 ? (
            <>
              <button
                type="button"
                onClick={onStartFsrs}
                className={cn(
                  "inline-flex h-10 items-center gap-2 rounded-xl border-b-[3px] px-4 text-[13.5px] font-semibold transition-[opacity,transform] duration-100 active:translate-y-[2px] active:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isLightBanner
                    ? "border-black/20 bg-primary text-primary-foreground hover:opacity-90 shadow-sm"
                    : "border-zinc-300 bg-white text-zinc-950 hover:bg-white/90 shadow-sm"
                )}
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Réviser ({dueFsrsCount})</span>
              </button>
              <button
                type="button"
                onClick={() => navigate("/qcm")}
                className={cn(
                  "hidden sm:inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isLightBanner
                    ? "border-border bg-card/85 text-foreground hover:bg-card"
                    : "border-white/20 bg-white/10 text-white hover:bg-white/15"
                )}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>QCM</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => navigate("/qcm")}
              className={cn(
                "inline-flex h-10 items-center gap-2 rounded-xl border-b-[3px] px-4 text-[13.5px] font-semibold transition-[opacity,transform] duration-100 active:translate-y-[2px] active:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isLightBanner
                  ? "border-black/20 bg-primary text-primary-foreground hover:opacity-90 shadow-sm"
                  : "border-zinc-300 bg-white text-zinc-950 hover:bg-white/90 shadow-sm"
              )}
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Nouveau QCM</span>
            </button>
          )}

          {/* Menu discret ••• : Évolution du Dragon, outils complémentaires et thèmes */}
          <Popover open={menuOpen} onOpenChange={setMenuOpen}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label="Plus d'outils et options du tableau de bord"
                className={cn(
                  "inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  isLightBanner
                    ? "border-border bg-card/85 text-foreground hover:bg-card"
                    : "border-white/20 bg-white/10 text-white hover:bg-white/20"
                )}
              >
                <MoreHorizontal className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>
            </PopoverTrigger>

            <PopoverContent
              align="end"
              sideOffset={10}
              className="w-[min(92vw,348px)] rounded-2xl border border-border/90 bg-card/95 p-3 shadow-[0_22px_50px_-16px_rgba(15,15,18,0.28)] backdrop-blur-xl z-[70]"
            >
              <div className="space-y-3">
                {/* 1. Évolution du Dragon & Distinctions */}
                <div className="rounded-xl border border-border/75 bg-secondary/45 p-3 space-y-2.5">
                  <div className="flex items-center gap-3">
                    <DawJangDragonMascot
                      level={level}
                      mood={dragonMood}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[12.5px] font-semibold text-foreground truncate">
                          {dragonStage.name}
                        </p>
                        <span className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-foreground tabular-nums shrink-0">
                          <Flame className="h-3 w-3 text-primary" aria-hidden="true" />
                          {streakDays} j
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground truncate">
                        LV.{level} · {rankTitle} · {planName}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-border/80">
                      <div
                        className="h-full w-full origin-left rounded-full bg-primary transition-transform duration-300"
                        style={{
                          transform: `scaleX(${Math.max(0.04, Math.min(1, levelProgressPercent / 100))})`,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10.5px] text-muted-foreground font-mono tabular-nums">
                      <span>
                        {xpInCurrentLevel.toLocaleString("fr-FR")} /{" "}
                        {xpRequiredForNextLevel.toLocaleString("fr-FR")} XP
                      </span>
                      <span>
                        {dragonStage.nextLevel
                          ? `Stade ${dragonStage.stage + 1} au LV.${dragonStage.nextLevel}`
                          : "Stade maximal"}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenBadges("distinctions");
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-[12px] font-medium text-foreground transition-colors hover:bg-card"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Award className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      <span>Panthéon des distinctions</span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground tabular-nums">
                      {unlockedBadgesCount}/{totalBadgesCount}
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </span>
                  </button>
                </div>

                {/* 2. Accès rapide aux outils */}
                <div className="space-y-1.5">
                  <p className="px-1 text-[11px] font-medium text-muted-foreground">
                    Raccourcis de l'atelier
                  </p>
                  <div className="grid grid-cols-2 gap-1">
                    {studioShortcuts.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.route}
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            navigate(item.route);
                          }}
                          className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] font-medium text-foreground/90 transition-colors hover:bg-secondary hover:text-foreground"
                        >
                          <Icon
                            className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                            strokeWidth={1.85}
                            aria-hidden="true"
                          />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Palette de couleur du Studio (7 thèmes) */}
                <div className="border-t border-border/75 pt-2.5 space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                      <Palette className="h-3 w-3 text-primary" aria-hidden="true" />
                      Thème du Studio
                    </span>
                    <span className="text-[11px] font-medium text-foreground">
                      {STUDIO_THEME_MAP[studioTheme].name}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1.5 px-1">
                    {STUDIO_THEMES.map((item) => {
                      const active = studioTheme === item.id;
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
                            handleThemeSelect("studio");
                          }}
                          title={item.name}
                          aria-label={`Activer le thème ${item.name}`}
                          aria-pressed={active}
                          className={cn(
                            "flex h-6 w-6 items-center justify-center rounded-full border border-black/15 dark:border-white/20 transition-transform duration-150 hover:scale-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            active &&
                              "ring-2 ring-foreground ring-offset-2 ring-offset-card scale-105"
                          )}
                          style={{ backgroundColor: dotColor }}
                        >
                          {active && (
                            <Check
                              className={cn(
                                "h-3 w-3 stroke-[3]",
                                item.id === "vercel" && resolvedMode === "dark"
                                  ? "text-zinc-950"
                                  : "text-white"
                              )}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 4. Profil & Apparence */}
                <div className="border-t border-border/75 pt-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate("/settings?section=appearance");
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  >
                    <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Tous les thèmes et paramètres</span>
                  </button>
                </div>
              </div>
            </PopoverContent>
          </Popover>
        </div>
      </div>
    </section>
  );
};

export default DashboardHeroBanner;
