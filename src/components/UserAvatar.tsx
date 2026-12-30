// src/components/UserAvatar.tsx
import React, { useEffect, useState } from "react";
import { useNavigate, useLocation, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import {
  LogOut,
  LogIn,
  CreditCard,
  Sparkles,
  Trophy,
  Award,
  Home,
  LayoutDashboard,
  Gem,
  Compass,
  User,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  SIDEBAR_TOOLTIP_CLASS,
} from "@/components/ui/tooltip";
import { getSavedStudentProfile, type StudentProfileSN } from "@/lib/studentProfile";
import { NotificationsDropdown } from "@/components/NotificationsDropdown";
import {
  getStoredUserStats,
  USER_GAMIFICATION_KEY,
  UserStatsState,
  useGamification,
} from "@/hooks/useGamification";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

export { getStoredUserStats, USER_GAMIFICATION_KEY };
export type { UserStatsState };

export type PlanBadgeTier = "STD" | "PRO" | "MAJOR";

export interface PlanBadgeInfo {
  label: string;
  tier: PlanBadgeTier;
  colorClass: string;
}

const PUBLIC_LANDING_PATHS = [
  "/",
  "/tarifs",
  "/refund",
  "/confidentialite",
  "/conditions",
];

const AUTH_STATUS_STORAGE_KEY = "dawjang_is_authenticated";

/**
 * Sceau Impérial Ciselé sur mesure pour le Plan Napoléon
 */
function NapoleonImperialSealSvg({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M12 1.5 L14.3 7.4 L20.2 3.8 L16.6 9.7 L22.5 12 L16.6 14.3 L20.2 20.2 L14.3 16.6 L12 22.5 L9.7 16.6 L3.8 20.2 L7.4 14.3 L1.5 12 L7.4 9.7 L3.8 3.8 L9.7 7.4 Z"
        fill="currentColor"
      />
      <circle cx="12" cy="12" r="3.4" fill="#141312" />
      <circle cx="12" cy="12" r="1.6" fill="currentColor" />
    </svg>
  );
}

/**
 * Emblème par Icône pure représentant le Plan choisi :
 * - STD   (Plan Initié)   : Boussole d'Argent
 * - PRO   (Plan Taoïste)  : Diamant Terracotta
 * - MAJOR (Plan Napoléon) : Sceau Étoile Impériale d'Or & Obsidienne
 */
export function PlanTierIconBadge({
  tier,
  size = "sm",
  className,
}: {
  tier: PlanBadgeTier;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  const boxSize =
    size === "xs"
      ? "h-4 w-4"
      : size === "md"
      ? "h-7 w-7"
      : size === "lg"
      ? "h-9 w-9"
      : "h-5 w-5";

  const iconSize =
    size === "xs"
      ? "h-2.5 w-2.5"
      : size === "md"
      ? "h-4 w-4"
      : size === "lg"
      ? "h-5 w-5"
      : "h-3 w-3";

  if (tier === "MAJOR") {
    return (
      <span
        title="Plan Napoléon (Sceau Impérial)"
        className={cn(
          "inline-flex items-center justify-center rounded-full border border-amber-300/60 bg-gradient-to-br from-[#1B1917] via-[#2A241E] to-[#C96442] text-amber-300 shadow-sm",
          boxSize,
          className
        )}
      >
        <NapoleonImperialSealSvg className={iconSize} />
      </span>
    );
  }

  if (tier === "PRO") {
    return (
      <span
        title="Plan Taoïste (Diamant)"
        className={cn(
          "inline-flex items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm",
          boxSize,
          className
        )}
      >
        <Gem className={cn(iconSize, "stroke-[2.3]")} />
      </span>
    );
  }

  return (
    <span
      title="Plan Initié (Boussole)"
      className={cn(
        "inline-flex items-center justify-center rounded-full border border-border bg-secondary text-foreground shadow-2xs",
        boxSize,
        className
      )}
    >
      <Compass className={cn(iconSize, "stroke-[2.1]")} />
    </span>
  );
}

const STD_BADGE: PlanBadgeInfo = {
  label: "STD",
  tier: "STD",
  colorClass: "bg-secondary text-foreground border border-border",
};

const PRO_BADGE: PlanBadgeInfo = {
  label: "PRO",
  tier: "PRO",
  colorClass: "bg-primary text-primary-foreground",
};

const MAJOR_BADGE: PlanBadgeInfo = {
  label: "MAJOR",
  tier: "MAJOR",
  colorClass: "bg-gradient-to-r from-amber-500 to-[#C96442] text-white",
};

function isPlanExpired(expiresAt?: string | null): boolean {
  if (!expiresAt || typeof expiresAt !== "string" || expiresAt.trim() === "") {
    return false;
  }
  const ms = new Date(expiresAt).getTime();
  return !Number.isNaN(ms) && ms <= Date.now();
}

function tierToPlanName(tier: PlanBadgeTier): string {
  if (tier === "MAJOR") return "Plan Napoléon";
  if (tier === "PRO") return "Plan Taoïste";
  return "Plan Initié";
}

function parsePlanTier(rawValue?: string | null): PlanBadgeTier {
  const raw = String(rawValue ?? "").trim().toUpperCase();
  if (
    !raw ||
    raw === "GRATUIT" ||
    raw === "FREE" ||
    raw === "FREEMIUM" ||
    raw === "STD" ||
    raw === "STANDARD" ||
    raw === "INITIE" ||
    raw === "INITIÉ"
  ) {
    return "STD";
  }

  if (
    raw === "MAJOR" ||
    raw === "PROF" ||
    raw.includes("MAJOR") ||
    raw.includes("NAPOLEON") ||
    raw.includes("NAPOLÉON")
  ) {
    return "MAJOR";
  }

  if (
    raw === "PRO" ||
    raw === "PREMIUM" ||
    raw.includes("TAOISTE") ||
    raw.includes("TAOÏSTE")
  ) {
    return "PRO";
  }

  return "STD";
}

export function resolveUserPlanBadge(
  stats?: UserStatsState | null,
  dbPlan?: string | null,
  dbPlanExpiresAt?: string | null
): PlanBadgeInfo {
  // Priorité absolue à l'expiration serveur (profiles.plan_expires_at)
  if (isPlanExpired(dbPlanExpiresAt)) {
    return STD_BADGE;
  }

  // Si la valeur Supabase `profiles.plan` est fournie (même `null`), elle fait toujours foi
  // (aucune clé localStorage ne peut jamais surcharger le plan serveur)
  if (dbPlan !== undefined) {
    const tier = parsePlanTier(dbPlan);
    if (tier === "MAJOR") return MAJOR_BADGE;
    if (tier === "PRO") return PRO_BADGE;
    return STD_BADGE;
  }

  // Fallback uniquement sur l'objet stats synchronisé depuis Supabase (JAMAIS PRO par défaut)
  if (!stats || stats.isPremium !== true) {
    return STD_BADGE;
  }

  const tier = parsePlanTier(stats.planTier);
  if (tier === "MAJOR") return MAJOR_BADGE;
  if (tier === "PRO") return PRO_BADGE;
  return STD_BADGE;
}

export function getActivePlanBadge(
  dbPlan?: string | null,
  dbPlanExpiresAt?: string | null
): {
  tier: PlanBadgeTier;
  planName: string;
} {
  if (dbPlan !== undefined) {
    const badge = resolveUserPlanBadge(null, dbPlan, dbPlanExpiresAt);
    return { tier: badge.tier, planName: tierToPlanName(badge.tier) };
  }

  const stats = getStoredUserStats();
  const badge = resolveUserPlanBadge(stats);
  return { tier: badge.tier, planName: tierToPlanName(badge.tier) };
}

function resetLocalSubscriptionSnapshot() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem("dawjang_active_plan_tier");
    const current = getStoredUserStats();
    const cleaned: UserStatsState = {
      ...current,
      planTier: "STD",
      isPremium: false,
      credits: 0,
      daysRemaining: 0,
    };
    localStorage.setItem(USER_GAMIFICATION_KEY, JSON.stringify(cleaned));
    window.dispatchEvent(new CustomEvent("hippocampus-stats-updated"));
  } catch {
    // Ignore storage error
  }
}

export async function syncUserProfileWithBackend(): Promise<{
  profile: StudentProfileSN;
  stats: UserStatsState;
  planBadge: PlanBadgeInfo;
} | null> {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: dbProfile } = await supabase
      .from("profiles")
      .select(
        "id, name, first_name, university, year_of_study, avatar_url, credits, plan, plan_expires_at"
      )
      .eq("id", user.id)
      .maybeSingle();

    const saved = getSavedStudentProfile();
    const meta = user.user_metadata || {};
    const resolvedName =
      dbProfile?.first_name ||
      dbProfile?.name ||
      meta.name ||
      meta.full_name ||
      user.email?.split("@")[0] ||
      saved.fullName;

    const currentStats = getStoredUserStats();
    const badge = resolveUserPlanBadge(
      null,
      dbProfile?.plan ?? "gratuit",
      dbProfile?.plan_expires_at ?? null
    );

    const serverCredits = Math.max(0, Number(dbProfile?.credits ?? 0) || 0);
    let serverDaysRemaining = 0;
    if (badge.tier !== "STD" && dbProfile?.plan_expires_at) {
      const diffMs = new Date(dbProfile.plan_expires_at).getTime() - Date.now();
      serverDaysRemaining = diffMs > 0 ? Math.ceil(diffMs / 86_400_000) : 0;
    }

    const resolvedStudyLevel =
      dbProfile?.year_of_study || meta.study_level || saved.studyLevel;

    const resolvedUniversity =
      dbProfile?.university || meta.university || saved.university;

    const resolvedAvatar =
      dbProfile?.avatar_url ||
      saved.avatarUrl ||
      localStorage.getItem("hippocampus_user_avatar_url") ||
      undefined;

    const updatedProfile: StudentProfileSN = {
      ...saved,
      fullName: resolvedName,
      email: user.email || saved.email,
      phone: meta.phone || saved.phone,
      studyLevel: resolvedStudyLevel,
      university: resolvedUniversity,
      credits: serverCredits,
      avatarUrl: resolvedAvatar,
    };

    localStorage.removeItem("dawjang_active_plan_tier");
    localStorage.setItem(
      "hippocampus_user_profile_sn_v1",
      JSON.stringify(updatedProfile)
    );
    localStorage.setItem(
      "hippocampus_student_profile_sn",
      JSON.stringify(updatedProfile)
    );

    if (resolvedAvatar) {
      localStorage.setItem("hippocampus_user_avatar_url", resolvedAvatar);
    }

    const updatedStats: UserStatsState = {
      ...currentStats,
      planTier: badge.tier,
      isPremium: badge.tier !== "STD",
      credits: serverCredits,
      daysRemaining: serverDaysRemaining,
    };
    localStorage.setItem(USER_GAMIFICATION_KEY, JSON.stringify(updatedStats));

    window.dispatchEvent(new CustomEvent("hippocampus-profile-updated"));
    window.dispatchEvent(new CustomEvent("hippocampus-stats-updated"));

    return { profile: updatedProfile, stats: updatedStats, planBadge: badge };
  } catch (err) {
    console.error("Erreur syncUserProfileWithBackend:", err);
    return null;
  }
}

export interface UserAvatarProps {
  collapsed?: boolean;
  inHeader?: boolean;
  extraActions?: React.ReactNode;
  hideNotifications?: boolean;
}

export function UserAvatar({
  collapsed = false,
  inHeader = false,
  extraActions,
  hideNotifications = false,
}: UserAvatarProps = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const { stats, progress } = useGamification();

  const [profile, setProfile] = useState<StudentProfileSN>(getSavedStudentProfile);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() => {
    const saved = getSavedStudentProfile();
    return (
      saved.avatarUrl ||
      localStorage.getItem("hippocampus_user_avatar_url") ||
      null
    );
  });
  const [planBadge, setPlanBadge] = useState(getActivePlanBadge);
  const [justGainedXp, setJustGainedXp] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // État d'authentification basé uniquement sur la session Supabase réelle
  const [isLoggedOut, setIsLoggedOut] = useState<boolean>(() => {
    return localStorage.getItem(AUTH_STATUS_STORAGE_KEY) !== "true";
  });

  const isPublicLandingPage = PUBLIC_LANDING_PATHS.includes(location.pathname);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      if (session) {
        localStorage.setItem(AUTH_STATUS_STORAGE_KEY, "true");
        setIsLoggedOut(false);
        void syncUserProfileWithBackend().then((synced) => {
          if (active && synced) {
            setPlanBadge({
              tier: synced.planBadge.tier,
              planName: tierToPlanName(synced.planBadge.tier),
            });
          }
        });
      } else {
        localStorage.setItem(AUTH_STATUS_STORAGE_KEY, "false");
        setIsLoggedOut(true);
        resetLocalSubscriptionSnapshot();
        setPlanBadge({ tier: "STD", planName: "Plan Initié" });
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;

      if (event === "SIGNED_OUT" || !session) {
        localStorage.setItem(AUTH_STATUS_STORAGE_KEY, "false");
        setIsLoggedOut(true);
        resetLocalSubscriptionSnapshot();
        setPlanBadge({ tier: "STD", planName: "Plan Initié" });
        return;
      }

      if (event === "SIGNED_IN" || event === "USER_UPDATED") {
        localStorage.setItem(AUTH_STATUS_STORAGE_KEY, "true");
        setIsLoggedOut(false);
        void syncUserProfileWithBackend().then((synced) => {
          if (active && synced) {
            setPlanBadge({
              tier: synced.planBadge.tier,
              planName: tierToPlanName(synced.planBadge.tier),
            });
          }
        });
      }
    });

    const syncAll = () => {
      const nextProfile = getSavedStudentProfile();
      setProfile(nextProfile);
      setAvatarUrl(
        nextProfile.avatarUrl ||
          localStorage.getItem("hippocampus_user_avatar_url") ||
          null
      );
      setPlanBadge(getActivePlanBadge());
      setIsLoggedOut(
        localStorage.getItem(AUTH_STATUS_STORAGE_KEY) !== "true"
      );
    };

    const pulseXp = () => {
      setJustGainedXp(true);
      setPlanBadge(getActivePlanBadge());
      setTimeout(() => setJustGainedXp(false), 1200);
    };

    window.addEventListener("hippocampus-profile-updated", syncAll);
    window.addEventListener("hippocampus-stats-updated", syncAll);
    window.addEventListener("hippocampus_plan_updated", syncAll);
    window.addEventListener("dawjang-auth-changed", syncAll);
    window.addEventListener("dawjang-xp-earned", pulseXp);

    return () => {
      active = false;
      subscription.unsubscribe();
      window.removeEventListener("hippocampus-profile-updated", syncAll);
      window.removeEventListener("hippocampus-stats-updated", syncAll);
      window.removeEventListener("hippocampus_plan_updated", syncAll);
      window.removeEventListener("dawjang-auth-changed", syncAll);
      window.removeEventListener("dawjang-xp-earned", pulseXp);
    };
  }, []);

  /**
   * DÉCONNEXION INTELLIGENTE SELON LA PAGE ACTIVE :
   * - Si on est sur la Landing Page ("/") ou une page publique ("/tarifs", "/confidentialite", "/conditions") :
   *   on déconnecte la session mais ON RESTE SUR PLACE sans rediriger vers "/auth".
   * - Si on est dans le Dashboard ou l'une de ses pages internes :
   *   on déconnecte et ON REDIRIGE VERS "/auth".
   */
  const handleSignOut = async () => {
    localStorage.setItem(AUTH_STATUS_STORAGE_KEY, "false");
    setIsLoggedOut(true);
    resetLocalSubscriptionSnapshot();
    setPlanBadge({ tier: "STD", planName: "Plan Initié" });
    window.dispatchEvent(new CustomEvent("dawjang-auth-changed"));

    try {
      await supabase.auth.signOut();
    } catch {
      // Poursuit proprement même hors-ligne
    }

    if (isPublicLandingPage) {
      toast({
        title: "Session déconnectée",
        description: "Vous êtes déconnecté et restez sur cette page.",
      });
      return;
    }

    navigate("/auth", { replace: true });
  };

  // Si l'utilisateur vient de se déconnecter sur la Landing Page, affiche un bouton "Se connecter" sobre
  if (isLoggedOut && isPublicLandingPage) {
    return (
      <Link
        to="/auth"
        className="inline-flex items-center gap-2 rounded-2xl border border-border/90 bg-card/90 hover:border-primary/50 hover:text-primary px-3.5 py-2 text-[12.5px] font-semibold text-foreground shadow-2xs transition-[color,background-color,border-color,box-shadow,transform,opacity]"
      >
        <LogIn className="h-3.5 w-3.5 text-primary" />
        <span>Se connecter</span>
      </Link>
    );
  }

  const initials =
    profile.fullName
      .split(" ")
      .map((n) => n[0])
      .join("")
      .substring(0, 2)
      .toUpperCase() || "DJ";

  const isOnLanding = location.pathname === "/";
  const isCollapsedRail = collapsed && !inHeader;

  const avatarTriggerButton = (
    <button
      type="button"
      aria-label={`${profile.fullName} · LV.${stats.level} · ${planBadge.planName}`}
      title={
        isCollapsedRail
          ? undefined
          : `${profile.fullName} · LV.${stats.level} (${planBadge.planName})`
      }
      className={cn(
        "group relative flex items-center text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        isCollapsedRail
          ? "h-10 w-10 rounded-full justify-center mx-auto hover:bg-foreground/[0.07] dark:hover:bg-white/[0.09]"
          : inHeader
          ? "gap-2 rounded-full sm:rounded-2xl border border-border/80 bg-card/90 hover:border-foreground/30 p-0.5 sm:px-2.5 sm:py-1.5 shadow-sm"
          : "gap-1.5 rounded-xl p-0.5"
      )}
    >
      <div
        className={cn(
          "relative flex shrink-0 items-center justify-center bg-foreground text-background font-semibold transition-transform duration-200 group-hover:scale-[1.03]",
          isCollapsedRail
            ? "h-8 w-8 rounded-full text-[11px] ring-1 ring-foreground/15 dark:ring-white/15"
            : "h-9 w-9 rounded-xl text-[12px] shadow-xs"
        )}
      >
        {profile.avatarUrl || avatarUrl ? (
          <img
            src={(profile.avatarUrl || avatarUrl) as string}
            alt={profile.fullName}
            className={cn(
              "object-cover",
              isCollapsedRail
                ? "h-8 w-8 rounded-full"
                : "h-9 w-9 rounded-xl border border-border"
            )}
          />
        ) : (
          initials
        )}

        {(!collapsed || inHeader) && (
          <>
            <span
              className={cn(
                "absolute -top-1.5 -right-2 z-10 inline-flex items-center px-1.5 py-[1px] rounded-full border font-mono text-[8.5px] font-bold shadow-2xs transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-300",
                justGainedXp
                  ? "bg-primary border-primary text-primary-foreground scale-110"
                  : "bg-secondary border-border text-foreground"
              )}
            >
              LV.{stats.level}
            </span>

            <PlanTierIconBadge
              tier={planBadge.tier}
              size="xs"
              className="absolute -bottom-1 -right-1.5 z-10 ring-2 ring-background"
            />
          </>
        )}
      </div>

      {(!collapsed || inHeader) && (
        <div
          className={cn(
            "flex flex-col justify-center min-w-0 py-0.5",
            inHeader ? "hidden sm:flex max-w-[85px]" : "max-w-[74px]"
          )}
        >
          <span className="text-[12px] font-semibold text-foreground truncate group-hover:text-primary transition-colors">
            {profile.fullName}
          </span>
          <span className="text-[10px] text-muted-foreground truncate">
            {profile.studyLevel} •{" "}
            <strong className="font-mono text-primary">
              {stats.xp}
            </strong>
          </span>
        </div>
      )}
    </button>
  );

  return (
    <div
      className={cn(
        "flex items-center",
        isCollapsedRail
          ? "flex-col-reverse gap-1 w-full items-center justify-center"
          : inHeader ? "w-auto gap-1.5"
          : "justify-between w-full min-w-0 gap-1"
      )}
    >
      <DropdownMenu modal={false} open={menuOpen} onOpenChange={setMenuOpen}>
        {isCollapsedRail ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                {avatarTriggerButton}
              </DropdownMenuTrigger>
            </TooltipTrigger>
            {!menuOpen && (
              <TooltipContent
                side="right"
                sideOffset={12}
                className={SIDEBAR_TOOLTIP_CLASS}
              >
                <div className="flex flex-col gap-0.5 leading-tight">
                  <span className="font-semibold">{profile.fullName}</span>
                  <span className="text-[11px] opacity-75">
                    LV.{stats.level} · {planBadge.planName}
                  </span>
                </div>
              </TooltipContent>
            )}
          </Tooltip>
        ) : (
          <DropdownMenuTrigger asChild>
            {avatarTriggerButton}
          </DropdownMenuTrigger>
        )}

        <DropdownMenuContent
          side={collapsed && !inHeader ? "right" : "bottom"}
          align={inHeader ? "end" : "start"}
          sideOffset={10}
          className="w-72 rounded-2xl p-2 shadow-2xl border-border/90 bg-card/95 backdrop-blur-xl z-[80]"
        >
          <div className="rounded-xl bg-secondary/50 border border-border/70 p-3 mb-1.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-foreground truncate">
                  {profile.fullName}
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {profile.studyLevel} • {planBadge.planName}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <PlanTierIconBadge tier={planBadge.tier} size="sm" />
                <span className="font-mono text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-primary/15 text-primary">
                  LV.{stats.level}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-muted-foreground">{stats.rankTitle}</span>
                <span className="text-foreground font-medium tabular-nums">
                  {stats.xp} / {stats.nextLevelXp} XP
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-background overflow-hidden">
                <div
                  className="h-full bg-primary rounded-full transition-[width] duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          </div>

          <DropdownMenuItem
            onClick={() => navigate("/")}
            className={cn(
              "cursor-pointer rounded-lg text-[13px] py-2 gap-2.5 font-medium",
              isOnLanding && "bg-primary/10 text-primary font-semibold"
            )}
          >
            <Home className="h-4 w-4 text-primary" />
            <span>Page d'accueil</span>
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => navigate("/dashboard")}
            className={cn(
              "cursor-pointer rounded-lg text-[13px] py-2 gap-2.5 font-medium",
              location.pathname === "/dashboard" &&
                "bg-primary/10 text-primary font-semibold"
            )}
          >
            <LayoutDashboard className="h-4 w-4 text-primary" />
            <span>Tableau de bord (Studio)</span>
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            onClick={() => navigate("/subscription")}
            className="cursor-pointer rounded-lg text-[13px] py-2 gap-2.5"
          >
            <CreditCard className="h-4 w-4 text-primary" />
            <span>
              {planBadge.tier !== "STD" && stats.daysRemaining > 0
                ? `Mon abonnement (${stats.daysRemaining}j)`
                : "Abonnement & Crédits"}
            </span>
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => navigate("/settings")}
            className="cursor-pointer rounded-lg text-[13px] py-2 gap-2.5"
          >
            <Award className="h-4 w-4 text-primary" />
            <span>Paramètres & Carte Membre</span>
          </DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            onClick={handleSignOut}
            className="cursor-pointer rounded-lg text-[13px] py-2 gap-2.5 text-destructive focus:text-destructive"
          >
            <LogOut className="h-4 w-4" />
            <span>Se déconnecter</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {(!hideNotifications || extraActions) && (
        <div
          className={cn(
            "flex items-center gap-1 shrink-0",
            collapsed && !inHeader ? "mx-auto flex-col" : "ml-auto"
          )}
        >
          {!hideNotifications && (
            <NotificationsDropdown collapsed={collapsed} inHeader={inHeader} />
          )}
          {extraActions}
        </div>
      )}
    </div>
  );
}

export default UserAvatar;
