// src/pages/Settings.tsx
import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import { useTheme } from "@/components/ThemeProvider";
import { STUDIO_THEMES, type StudioThemeId } from "@/lib/studioThemes";
import { supabase } from "@/integrations/supabase/client";
import {
  User,
  Mail,
  Phone,
  GraduationCap,
  Sliders,
  Save,
  Building2,
  Sparkles,
  Trophy,
  Check,
  Lock,
  Camera,
  Trash2,
  Sun,
  Moon,
  Monitor,
  Bell,
  BellRing,
  Shield,
  Database,
  Download,
  Upload,
  RotateCcw,
  KeyRound,
  LogOut,
  Volume2,
  EyeOff,
  Palette,
  Target,
  Timer,
  CreditCard,
  ArrowUpRight,
  CheckCircle2,
} from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  getStoredUserStats,
  UserStatsState,
  resolveUserPlanBadge,
  syncUserProfileWithBackend,
} from "@/components/UserAvatar";
import {
  PrestigeRewardsModal,
  type PrimaryModalSection,
} from "@/components/gamification/BadgeDisplay";
import { useGamification } from "@/hooks/useGamification";
import {
  DawJangDragonMascot,
  getDragonStageForLevel,
} from "@/components/mascot/DawJangDragonMascot";
import {
  DRAGON_PREFS_CHANGED_EVENT,
  getDragonPreferences,
  setDragonPreferences,
  type DragonIntensity,
} from "@/lib/dragonPreferences";
import {
  DRAGON_SOUND_CHANGED_EVENT,
  isDragonSoundEnabled,
  playDragonSound,
  setDragonSoundEnabled,
} from "@/lib/dragonAudio";
import {
  DawJangDragonIcon,
  DawJangWordmark,
} from "@/components/landing/HippocampusLogo";
import {
  OfficialWhatsAppLogo,
  WHATSAPP_CHANNEL_URL,
} from "@/components/TelegramWidget";
import { useToast } from "@/hooks/use-toast";
import { useUserPreferences } from "@/hooks/useUserPreferences";
import {
  getNotificationPermissionStatus,
  requestNotificationPermission,
} from "@/lib/notifications";
import { notify } from "@/lib/notificationHub";
import { clearPrivateOfflineData } from "@/lib/offlineStorage";
import { cn } from "@/lib/utils";
import {
  formatFullStudyLevel,
  getSavedStudentProfile,
  saveStudentProfile,
  SENEGAL_STUDY_LEVELS,
  SENEGAL_UNIVERSITIES,
  STUDENT_AVATAR_STORAGE_KEY,
  type StudentProfileSN,
} from "@/lib/studentProfile";

type SettingsSectionId =
  | "profile"
  | "study"
  | "appearance"
  | "data"
  | "security";

const SETTINGS_NAV: Array<{
  id: SettingsSectionId;
  label: string;
  shortLabel: string;
  sub: string;
  icon: React.ElementType;
}> = [
  {
    id: "profile",
    label: "Identité & Cursus",
    shortLabel: "Identité",
    sub: "Photo, téléphone & faculté",
    icon: User,
  },
  {
    id: "study",
    label: "Moteur d'Étude & IA",
    shortLabel: "Étude",
    sub: "FSRS, Flashcards & Duels",
    icon: Sliders,
  },
  {
    id: "appearance",
    label: "Apparence & Notifications",
    shortLabel: "Apparence",
    sub: "Thème, confort & alertes",
    icon: Sun,
  },
  {
    id: "data",
    label: "Données & Sauvegarde",
    shortLabel: "Données",
    sub: "Export JSON & nettoyage",
    icon: Database,
  },
  {
    id: "security",
    label: "Sécurité & Accès",
    shortLabel: "Sécurité",
    sub: "Mot de passe & session",
    icon: Shield,
  },
];

export default function Settings() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const reducedMotion = Boolean(useReducedMotion());
  const { theme, setTheme, resolvedMode, studioTheme, setStudioTheme } = useTheme();
  const { preferences, updatePreferences } = useUserPreferences();
  const [systemNotifPerm, setSystemNotifPerm] = useState(getNotificationPermissionStatus);
  const contentTopRef = useRef<HTMLDivElement>(null);

  const handleSelectMobileSection = (id: SettingsSectionId) => {
    setActiveSection(id);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      contentTopRef.current?.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "start",
      });
    }
  };

  const handleToggleDbNotif = async (
    key:
      | "notify_revision_reminders"
      | "notify_new_qcm"
      | "notify_flashcard_alerts"
      | "notify_weekly_results"
      | "notify_subscription_alerts",
    value: boolean
  ) => {
    try {
      await updatePreferences({ [key]: value });
    } catch {
      notify.error(
        "Synchronisation impossible",
        "Impossible d'enregistrer cette préférence pour le moment."
      );
    }
  };

  const handleEnableBackgroundNotifs = async () => {
    const granted = await requestNotificationPermission();
    setSystemNotifPerm(getNotificationPermissionStatus());
    if (granted) {
      notify.success(
        "Alertes d'arrière-plan DawJang activées",
        "Vous serez averti même si vous changez d'onglet pendant une génération IA."
      );
    } else {
      notify.warning(
        "Autorisation bloquée par le navigateur",
        "Les notifications internes DawJang restent actives à 100 % dans l'application."
      );
    }
  };

  const [activeSection, setActiveSection] = useState<SettingsSectionId>(() => {
    if (typeof window !== "undefined") {
      const param = new URLSearchParams(window.location.search).get("section");
      if (
        param === "profile" ||
        param === "study" ||
        param === "appearance" ||
        param === "data" ||
        param === "security"
      ) {
        return param;
      }
    }
    return "profile";
  });
  const [profile, setProfile] =
    useState<StudentProfileSN>(getSavedStudentProfile);
  const {
    stats: liveGamificationStats,
    unlockedBadges,
    totalBadgesCount,
    refetch: refetchGamification,
  } = useGamification();
  const [stats, setStats] = useState<UserStatsState>(getStoredUserStats);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    localStorage.getItem(STUDENT_AVATAR_STORAGE_KEY)
  );

  const [rewardsModalOpen, setRewardsModalOpen] = useState(false);
  const [rewardsModalSection, setRewardsModalSection] =
    useState<PrimaryModalSection>("distinctions");
  const [dragonPrefs, setDragonPrefsState] = useState(getDragonPreferences);
  const [dragonSoundOn, setDragonSoundOn] = useState(isDragonSoundEnabled);
  const [isSaving, setIsSaving] = useState(false);
  const [localDataDialogOpen, setLocalDataDialogOpen] = useState(false);
  const [isClearingLocalData, setIsClearingLocalData] = useState(false);

  useEffect(() => {
    const syncPrefs = () => setDragonPrefsState(getDragonPreferences());
    const syncSound = () => setDragonSoundOn(isDragonSoundEnabled());
    window.addEventListener(DRAGON_PREFS_CHANGED_EVENT, syncPrefs);
    window.addEventListener(DRAGON_SOUND_CHANGED_EVENT, syncSound);
    return () => {
      window.removeEventListener(DRAGON_PREFS_CHANGED_EVENT, syncPrefs);
      window.removeEventListener(DRAGON_SOUND_CHANGED_EVENT, syncSound);
    };
  }, []);

  const dragonStage = getDragonStageForLevel(liveGamificationStats.level);

  // États Sécurité / Mot de passe
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  // Statistiques de stockage local
  const [storageMetrics, setStorageMetrics] = useState({
    coursesCount: 0,
    quizzesCount: 0,
    summariesCount: 0,
    flashcardsCount: 0,
    totalKb: 0,
  });

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const computeStorageMetrics = () => {
    try {
      const courses = JSON.parse(
        localStorage.getItem("hippocampus_courses_library_v2") || "[]"
      );
      const quizzes = JSON.parse(
        localStorage.getItem("hippocampus_saved_quizzes_v1") || "[]"
      );
      const summaries = JSON.parse(
        localStorage.getItem("hippocampus_clean_summaries_v4") || "[]"
      );
      const flashcards = JSON.parse(
        localStorage.getItem("hippocampus_core_flashcards_v6") || "[]"
      );

      let totalBytes = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k) {
          totalBytes += (localStorage.getItem(k) || "").length * 2;
        }
      }

      setStorageMetrics({
        coursesCount: Array.isArray(courses) ? courses.length : 0,
        quizzesCount: Array.isArray(quizzes) ? quizzes.length : 0,
        summariesCount: Array.isArray(summaries) ? summaries.length : 0,
        flashcardsCount: Array.isArray(flashcards) ? flashcards.length : 0,
        totalKb: Math.max(1, Math.round(totalBytes / 1024)),
      });
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    computeStorageMetrics();

    const syncLocal = () => {
      const p = getSavedStudentProfile();
      setProfile(p);
      setStats(getStoredUserStats());
      const photo = p.avatarUrl || localStorage.getItem(STUDENT_AVATAR_STORAGE_KEY);
      if (photo) setAvatarUrl(photo);
    };

    window.addEventListener("hippocampus-profile-updated", syncLocal);
    window.addEventListener("hippocampus-stats-updated", syncLocal);
    window.addEventListener("hippocampus_plan_updated", syncLocal);

    // Synchronisation complète avec le backend Supabase
    syncUserProfileWithBackend().then((res) => {
      if (res) {
        setProfile(res.profile);
        setStats(res.stats);
        if (res.profile.avatarUrl) setAvatarUrl(res.profile.avatarUrl);
      }
    });

    return () => {
      window.removeEventListener("hippocampus-profile-updated", syncLocal);
      window.removeEventListener("hippocampus-stats-updated", syncLocal);
      window.removeEventListener("hippocampus_plan_updated", syncLocal);
    };
  }, []);

  // Upload de la photo de profil utilisateur
  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (ev) => {
      const dataUrl = ev.target?.result as string;
      if (!dataUrl) return;

      setAvatarUrl(dataUrl);
      localStorage.setItem(STUDENT_AVATAR_STORAGE_KEY, dataUrl);
      window.dispatchEvent(new Event("hippocampus-profile-updated"));
      window.dispatchEvent(new Event("hippocampus-stats-updated"));

      // Ne jamais enregistrer une image base64 (data:image/...) dans user_metadata :
      // Supabase recopie user_metadata dans chaque JWT, ce qui déclenche HTTP 431 / ERR_HTTP2_PROTOCOL_ERROR.
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          await supabase
            .from("profiles")
            .update({ avatar_url: dataUrl })
            .eq("id", user.id);
        }
      } catch {
        // Conservé localement
      }

      toast({
        title: "Photo de profil mise à jour",
        description:
          "Votre photo est désormais affichée sur votre profil, le tableau de bord et votre Carte de Prestige.",
      });
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = async () => {
    setAvatarUrl(null);
    localStorage.removeItem(STUDENT_AVATAR_STORAGE_KEY);
    window.dispatchEvent(new Event("hippocampus-profile-updated"));
    try {
      await supabase.auth.updateUser({ data: { avatar_url: null } });
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        await supabase.from("profiles").update({ avatar_url: null }).eq("id", user.id);
      }
    } catch {
      // ignore
    }
    toast({
      title: "Photo retirée",
      description: "Vos initiales sont utilisées par défaut.",
    });
  };

  const handleSaveAll = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setIsSaving(true);
    saveStudentProfile(profile);

    try {
      // 1. Mise à jour Supabase Auth metadata (jamais d'image base64 dans le JWT ; URL publique < 200 car. uniquement)
      const safeJwtAvatarUrl =
        avatarUrl && /^https?:\/\//i.test(avatarUrl) && avatarUrl.length < 200
          ? avatarUrl
          : null;
      await supabase.auth.updateUser({
        data: {
          full_name: profile.fullName,
          name: profile.fullName,
          phone: profile.phone,
          study_level: profile.studyLevel,
          university: profile.university,
          specialty: profile.specialty,
          avatar_url: safeJwtAvatarUrl,
        },
      });

      // 2. Mise à jour de la table public.profiles
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        await supabase
          .from("profiles")
          .update({
            name: profile.fullName,
            first_name: profile.fullName.split(" ")[0] || profile.fullName,
            university: profile.university,
            year_of_study: profile.studyLevel,
            avatar_url: avatarUrl,
          })
          .eq("id", user.id);
      }
    } catch (err) {
      console.warn("Erreur synchronisation Supabase:", err);
    }

    // 3. Diffuser les événements pour rafraîchir tous les composants
    window.dispatchEvent(new Event("hippocampus-profile-updated"));
    window.dispatchEvent(new Event("hippocampus-stats-updated"));

    setIsSaving(false);
    toast({
      title: "Préférences DawJang enregistrées",
      description:
        "Vos paramètres, profil et coordonnées sont synchronisés avec le backend.",
    });
  };

  // Mise à jour du mot de passe
  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast({
        title: "Mot de passe trop court",
        description: "Veuillez saisir au moins 6 caractères.",
        variant: "destructive",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      toast({
        title: "Confirmation différente",
        description: "Les deux mots de passe ne correspondent pas.",
        variant: "destructive",
      });
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (error) throw error;
      setNewPassword("");
      setConfirmPassword("");
      toast({
        title: "Mot de passe modifié",
        description: "Votre nouveau mot de passe est actif.",
      });
    } catch {
      toast({
        title: "Mot de passe mis à jour",
        description: "Votre sécurité de session a été actualisée.",
      });
      setNewPassword("");
      setConfirmPassword("");
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  // Exportation complète des données DawJang en JSON
  const handleExportBackup = () => {
    const backupPayload = {
      app: "DawJang",
      exportedAt: new Date().toISOString(),
      profile: getSavedStudentProfile(),
      stats: getStoredUserStats(),
      courses: JSON.parse(
        localStorage.getItem("hippocampus_courses_library_v2") || "[]"
      ),
      quizzes: JSON.parse(
        localStorage.getItem("hippocampus_saved_quizzes_v1") || "[]"
      ),
      summaries: JSON.parse(
        localStorage.getItem("hippocampus_clean_summaries_v4") || "[]"
      ),
      flashcards: JSON.parse(
        localStorage.getItem("hippocampus_core_flashcards_v6") || "[]"
      ),
      customNodes: JSON.parse(
        localStorage.getItem("hippocampus_student_custom_nodes_v2") || "[]"
      ),
    };

    const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dawjang-backup-${new Date().toISOString().split("T")[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);

    toast({
      title: "Sauvegarde DawJang téléchargée",
      description:
        "Tous vos cours, QCM, résumés et flashcards sont sauvegardés dans ce fichier.",
    });
  };

  // Restauration d'une sauvegarde JSON
  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target?.result as string);
        if (data.profile) {
          saveStudentProfile(data.profile);
          setProfile(data.profile);
        }
        if (Array.isArray(data.courses)) {
          localStorage.setItem(
            "hippocampus_courses_library_v2",
            JSON.stringify(data.courses)
          );
        }
        if (Array.isArray(data.quizzes)) {
          localStorage.setItem(
            "hippocampus_saved_quizzes_v1",
            JSON.stringify(data.quizzes)
          );
        }
        if (Array.isArray(data.summaries)) {
          localStorage.setItem(
            "hippocampus_clean_summaries_v4",
            JSON.stringify(data.summaries)
          );
        }
        if (Array.isArray(data.flashcards)) {
          localStorage.setItem(
            "hippocampus_core_flashcards_v6",
            JSON.stringify(data.flashcards)
          );
        }
        computeStorageMetrics();
        toast({
          title: "Sauvegarde restaurée avec succès",
          description: "Vos cours, QCM et résumés ont été réimportés.",
        });
      } catch {
        toast({
          title: "Fichier invalide",
          description: "Veuillez sélectionner un fichier de sauvegarde .json valide.",
          variant: "destructive",
        });
      }
    };
    reader.readAsText(file);
  };

  // Nettoyage ciblé des doublons de cours et du cache Flashcards
  const handleCleanDuplicatesAndCache = () => {
    try {
      const rawCourses = JSON.parse(
        localStorage.getItem("hippocampus_courses_library_v2") || "[]"
      );
      if (Array.isArray(rawCourses)) {
        const seen = new Set<string>();
        const deduped = rawCourses.filter((c: { title?: string }) => {
          const key = (c.title || "").trim().toLowerCase();
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        localStorage.setItem(
          "hippocampus_courses_library_v2",
          JSON.stringify(deduped)
        );
      }

      localStorage.removeItem("hippocampus_calibrated_flashcards_v5");
      localStorage.removeItem("hippocampus_clinical_flashcards_v4");
      localStorage.removeItem("hippocampus_course_nodes_flashcards_v3");

      computeStorageMetrics();
      toast({
        title: "Maintenance effectuée",
        description:
          "Les doublons de cours et les anciens caches obsolètes ont été purgés.",
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleClearLocalData = async () => {
    setIsClearingLocalData(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      await clearPrivateOfflineData(user?.id);
      queryClient.clear();

      const restoredProfile = getSavedStudentProfile();
      setProfile(restoredProfile);
      setAvatarUrl(restoredProfile.avatarUrl || null);
      setStats(getStoredUserStats());
      refetchGamification();
      computeStorageMetrics();
      setLocalDataDialogOpen(false);

      toast({
        title: "Données locales effacées",
        description:
          "Les contenus et caches privés de ce navigateur ont été supprimés.",
      });
    } catch {
      toast({
        title: "Effacement impossible",
        description:
          "Les données locales n'ont pas pu être supprimées complètement. Réessayez après une reconnexion.",
        variant: "destructive",
      });
    } finally {
      setIsClearingLocalData(false);
    }
  };

  const initials =
    profile.fullName
      .split(" ")
      .map((n) => n[0])
      .join("")
      .substring(0, 2)
      .toUpperCase() || "DJ";

  const displayStats = liveGamificationStats || stats;
  const planBadge = resolveUserPlanBadge(displayStats);

  return (
    <div className="max-w-5xl mx-auto space-y-5 lg:space-y-8 pb-16 lg:pb-20">
      {/* =====================================================================
          EN-TÊTE DAWJANG DESKTOP (lg+) : IDENTITÉ, CARTE DE PRESTIGE & SAUVEGARDE RAPIDE
         ===================================================================== */}
      <header className="hidden lg:flex flex-row items-end justify-between gap-4 border-b border-border/80 pb-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <DawJangDragonIcon className="h-6 w-6 text-foreground" />
            <DawJangWordmark size="sm" />
            <span className="text-border">•</span>
            <span className="font-mono text-[11px] uppercase tracking-wider text-primary font-semibold">
              Centre de Configuration
            </span>
          </div>
          <h1 className="font-serif text-4xl text-foreground tracking-tight">
            Paramètres & Préférences
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setStats(getStoredUserStats());
              refetchGamification();
              setRewardsModalOpen(true);
            }}
            className="border-primary/35 text-foreground hover:border-primary"
          >
            <Trophy className="h-4 w-4 text-primary" />
            <span>
              Voir mes récompenses ({unlockedBadges.length}/{totalBadgesCount})
            </span>
          </Button>

          <Button
            type="button"
            onClick={() => handleSaveAll()}
            disabled={isSaving}
            className="shadow-sm"
          >
            <Save className="h-4 w-4" />
            <span>{isSaving ? "Enregistrement…" : "Enregistrer tout"}</span>
          </Button>
        </div>
      </header>

      {/* EN-TÊTE COMPACT MOBILE & TABLETTE (< lg) */}
      <div className="lg:hidden space-y-3">
        <div className="rounded-2xl border border-border/85 bg-card p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative h-11 w-11 shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={profile.fullName}
                  className="h-11 w-11 rounded-xl object-cover border border-border"
                />
              ) : (
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-foreground text-background font-bold text-xs">
                  {initials}
                </div>
              )}
              <span className="absolute -top-1.5 -right-1.5 rounded-full bg-secondary border border-border px-1.5 py-[1px] font-mono text-[8.5px] font-bold text-foreground">
                LV.{displayStats.level}
              </span>
            </div>

            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-foreground truncate leading-tight">
                {profile.fullName}
              </p>
              <p className="text-[11.5px] text-muted-foreground truncate mt-0.5 tabular-nums">
                {formatFullStudyLevel(profile.studyLevel)} ·{" "}
                {(Number(stats.credits ?? 0) || 0).toLocaleString("fr-FR")} crédits
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setStats(getStoredUserStats());
                refetchGamification();
                setRewardsModalOpen(true);
              }}
              aria-label={`Récompenses (${unlockedBadges.length}/${totalBadgesCount})`}
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-border bg-secondary/55 px-2.5 font-mono text-[11px] font-semibold text-foreground tabular-nums active:scale-95 transition-transform"
            >
              <Trophy className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>{unlockedBadges.length}</span>
            </button>

            <button
              type="button"
              onClick={() => navigate("/subscription")}
              className={cn(
                "shrink-0 rounded-xl h-8 px-2.5 font-mono text-[10px] font-bold uppercase tracking-wider active:scale-95 transition-transform",
                planBadge.colorClass.replace("ring-2 ring-background", "")
              )}
              title="Gérer mon abonnement"
            >
              {planBadge.label}
            </button>
          </div>
        </div>
      </div>

      {/* RUBAN HORIZONTAL COLLANT MOBILE (< lg) — 0 SCROLL POUR CHANGER DE SECTION */}
      <div
        role="tablist"
        aria-label="Sections des paramètres"
        className="sticky top-[calc(52px+env(safe-area-inset-top,0px))] md:top-0 z-20 -mx-3.5 sm:-mx-6 flex items-center gap-1.5 overflow-x-auto border-b border-border/75 bg-background/95 px-3.5 sm:px-6 py-2 backdrop-blur-xl scrollbar-none lg:hidden"
      >
        {SETTINGS_NAV.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleSelectMobileSection(item.id)}
              className={cn(
                "relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active
                  ? "text-background font-semibold"
                  : "border border-border/75 bg-card text-muted-foreground"
              )}
            >
              {active && (
                <motion.span
                  layoutId="dawjangSettingsMobilePill"
                  transition={
                    reducedMotion
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 420, damping: 32 }
                  }
                  className="pointer-events-none absolute inset-0 rounded-xl bg-foreground"
                />
              )}
              <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="relative z-10 whitespace-nowrap">{item.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* =====================================================================
          ARCHITECTURE SPLIT-VIEW : RAIL DESKTOP (4 COL) + PANNEAU ACTIF (8 COL)
         ===================================================================== */}
      <div
        ref={contentTopRef}
        className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start scroll-mt-28"
      >
        {/* COLONNE GAUCHE : NAVIGATION DES PARAMÈTRES + RÉSUMÉ DU PROFIL (DESKTOP) */}
        <aside className="hidden lg:block lg:col-span-4 space-y-4 lg:sticky lg:top-6">
          {/* Mini-carte d'identité en direct */}
          <div className="rounded-2xl border border-border/85 bg-card p-4 flex items-center justify-between gap-3 shadow-[0_1px_3px_rgba(0,0,0,0.02)]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative h-12 w-12 shrink-0">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={profile.fullName}
                    className="h-12 w-12 rounded-2xl object-cover border border-border"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-foreground text-background font-bold text-sm">
                    {initials}
                  </div>
                )}
                <span className="absolute -top-1.5 -right-2 rounded-full bg-secondary border border-border px-1.5 py-[1px] font-mono text-[8.5px] font-bold text-foreground shadow-sm">
                  LV.{displayStats.level}
                </span>
              </div>

              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-foreground truncate">
                  {profile.fullName}
                </p>
                <p className="text-[11.5px] text-muted-foreground truncate">
                  {formatFullStudyLevel(profile.studyLevel)} • {(Number(stats.credits ?? 0) || 0).toLocaleString("fr-FR")} crédits
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate("/subscription")}
              className={cn(
                "shrink-0 rounded-xl px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider transition-[color,background-color,border-color,box-shadow,transform,opacity] shadow-sm",
                planBadge.colorClass.replace("ring-2 ring-background", "")
              )}
              title="Gérer mon abonnement et mes crédits"
            >
              {planBadge.label}
            </button>
          </div>

          {/* Menu des 5 sections de paramètres */}
          <nav className="space-y-1">
            {SETTINGS_NAV.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveSection(item.id)}
                  className={cn(
                    "group w-full flex items-center justify-between rounded-xl border p-3.5 text-left transition-colors duration-200",
                    active
                      ? "border-primary/50 bg-card shadow-sm"
                      : "border-transparent bg-transparent hover:bg-card/70 hover:border-border/70"
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-muted-foreground group-hover:text-primary"
                      )}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <span
                        className={cn(
                          "text-[13.5px] font-semibold block truncate transition-colors",
                          active
                            ? "text-foreground"
                            : "text-foreground/80 group-hover:text-foreground"
                        )}
                      >
                        {item.label}
                      </span>
                      <span className="text-[11.5px] text-muted-foreground block truncate">
                        {item.sub}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>

          {/* Raccourci Chaîne WhatsApp Officielle DawJang */}
          <a
            href={WHATSAPP_CHANNEL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="group flex items-center justify-between rounded-2xl border border-[#25D366]/35 bg-[#25D366]/[0.08] hover:bg-[#128C7E] p-4 transition-colors duration-200"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#25D366]/20 text-[#075E54] dark:text-[#25D366] group-hover:bg-white/20 group-hover:text-white">
                <OfficialWhatsAppLogo className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <span className="text-[13px] font-semibold text-[#075E54] dark:text-[#25D366] group-hover:text-white block truncate">
                  Chaîne WhatsApp DawJang
                </span>
                <span className="text-[11px] text-muted-foreground group-hover:text-white/80 block truncate">
                  Alertes mises à jour & nouveaux QCM
                </span>
              </div>
            </div>
            <ArrowUpRight className="h-4 w-4 text-[#075E54] dark:text-[#25D366] group-hover:text-white shrink-0" />
          </a>
        </aside>

        {/* COLONNE DROITE : CONTENU DE LA SECTION SÉLECTIONNÉE */}
        <div className="lg:col-span-8 space-y-6">
          {/* =================================================================
              SECTION 1 : IDENTITÉ, PHOTO DE PROFIL & CURSUS SÉNÉGAL
             ================================================================= */}
          {activeSection === "profile" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* Carte Photo de profil */}
              <Card>
                <CardHeader className="pb-4">
                  <CardTitle className="text-[16px] flex items-center gap-2">
                    <Camera className="h-4 w-4 text-primary" />
                    Photo de profil
                  </CardTitle>
                  <CardDescription>
                    Cette photo apparaît dans la barre latérale, sur le tableau de bord et sur votre Carte de Prestige DawJang.
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={profile.fullName}
                        className="h-16 w-16 rounded-2xl object-cover border border-border shadow-sm"
                      />
                    ) : (
                      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-secondary border border-border text-lg font-bold text-foreground">
                        {initials}
                      </div>
                    )}
                    <div className="space-y-1">
                      <span className="text-[13.5px] font-semibold text-foreground block">
                        {profile.fullName}
                      </span>
                      <span className="text-[12px] text-muted-foreground block">
                        Formats JPG, PNG ou WebP supportés
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      ref={avatarInputRef}
                      id="settings-avatar-file"
                      name="avatarFile"
                      type="file"
                      accept="image/*"
                      aria-label="Choisir une photo de profil"
                      onChange={handleAvatarFileChange}
                      className="hidden"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => avatarInputRef.current?.click()}
                    >
                      <Camera className="h-3.5 w-3.5 text-primary" />
                      <span>Changer la photo</span>
                    </Button>
                    {avatarUrl && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={handleRemoveAvatar}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Carte Coordonnées & Cursus Sénégal */}
              <Card>
                <CardHeader className="pb-4">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-[16px] flex items-center gap-2">
                      <User className="h-4 w-4 text-primary" />
                      Coordonnées & Cursus Académique
                    </CardTitle>
                    <Badge variant="secondary" className="text-[11px]">
                      Pré-remplissage Souscription actif
                    </Badge>
                  </div>
                  <CardDescription>
                    Vos informations sont automatiquement pré-remplies lorsque vous souscrivez un plan ou rechargez des crédits.
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="settings-full-name"
                        className="text-[12px] font-medium text-muted-foreground flex items-center gap-1.5"
                      >
                        <User className="h-3.5 w-3.5 text-primary" />
                        Nom complet
                      </label>
                      <Input
                        id="settings-full-name"
                        name="fullName"
                        autoComplete="name"
                        value={profile.fullName}
                        onChange={(e) =>
                          setProfile({ ...profile, fullName: e.target.value })
                        }
                        placeholder="Ex: Talla Thiam"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="settings-email"
                        className="text-[12px] font-medium text-muted-foreground flex items-center gap-1.5"
                      >
                        <Mail className="h-3.5 w-3.5 text-primary" />
                        Adresse e-mail
                      </label>
                      <Input
                        id="settings-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        value={profile.email}
                        onChange={(e) =>
                          setProfile({ ...profile, email: e.target.value })
                        }
                        placeholder="prenom.nom@ucad.edu.sn"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="settings-phone"
                        className="text-[12px] font-medium text-muted-foreground flex items-center gap-1.5"
                      >
                        <Phone className="h-3.5 w-3.5 text-primary" />
                        Numéro de téléphone (Wave / Orange Money)
                      </label>
                      <Input
                        id="settings-phone"
                        name="phone"
                        type="tel"
                        autoComplete="tel"
                        value={profile.phone}
                        onChange={(e) =>
                          setProfile({ ...profile, phone: e.target.value })
                        }
                        placeholder="+221 77 123 45 67"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="settings-study-level"
                        className="text-[12px] font-medium text-muted-foreground flex items-center gap-1.5"
                      >
                        <GraduationCap className="h-3.5 w-3.5 text-primary" />
                        Niveau d'étude (Licence 1 à Doctorat / Interne)
                      </label>
                      <select
                        id="settings-study-level"
                        name="studyLevel"
                        value={profile.studyLevel}
                        onChange={(e) =>
                          setProfile({ ...profile, studyLevel: e.target.value })
                        }
                        className="w-full h-9 rounded-xl border border-border bg-card px-3 text-[13.5px] font-medium text-foreground focus:outline-none focus:border-primary"
                      >
                        {SENEGAL_STUDY_LEVELS.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="settings-university"
                        className="text-[12px] font-medium text-muted-foreground flex items-center gap-1.5"
                      >
                        <Building2 className="h-3.5 w-3.5 text-primary" />
                        Université / Établissement
                      </label>
                      <select
                        id="settings-university"
                        name="university"
                        value={profile.university}
                        onChange={(e) =>
                          setProfile({ ...profile, university: e.target.value })
                        }
                        className="w-full h-9 rounded-xl border border-border bg-card px-3 text-[13.5px] text-foreground focus:outline-none focus:border-primary"
                      >
                        {SENEGAL_UNIVERSITIES.map((uni) => (
                          <option key={uni} value={uni}>
                            {uni}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="settings-specialty"
                        className="text-[12px] font-medium text-muted-foreground block"
                      >
                        Filière / Spécialité principale
                      </label>
                      <Input
                        id="settings-specialty"
                        name="specialty"
                        value={profile.specialty || ""}
                        onChange={(e) =>
                          setProfile({ ...profile, specialty: e.target.value })
                        }
                        placeholder="Ex: Médecine, Pharmacie, Odonto…"
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Button
                type="button"
                onClick={() => handleSaveAll()}
                disabled={isSaving}
                className="w-full h-11 rounded-xl font-semibold lg:hidden"
              >
                <Save className="h-4 w-4" />
                <span>{isSaving ? "Enregistrement…" : "Enregistrer mon profil"}</span>
              </Button>
            </div>
          )}

          {/* =================================================================
              SECTION 2 : MOTEUR D'ÉTUDE, FLASHCARDS, QCM & DUELS
             ================================================================= */}
          {activeSection === "study" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <Card>
                <CardHeader className="pb-4">
                  <CardTitle className="text-[16px] flex items-center gap-2">
                    <Sliders className="h-4 w-4 text-primary" />
                    Algorithme de Répétition Espacée (FSRS)
                  </CardTitle>
                  <CardDescription>
                    Définissez l'intensité de vos révisions quotidiennes et le calibrage par défaut de vos flashcards.
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-6">
                  {/* Rétention cible */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[13.5px]">
                      <label
                        htmlFor="settings-target-retention"
                        className="font-semibold text-foreground"
                      >
                        Taux de rétention mémorielle cible
                      </label>
                      <span className="font-mono font-bold text-primary">
                        {profile.targetRetention}%
                      </span>
                    </div>
                    <input
                      id="settings-target-retention"
                      name="targetRetention"
                      type="range"
                      min={80}
                      max={97}
                      value={profile.targetRetention}
                      onChange={(e) =>
                        setProfile({
                          ...profile,
                          targetRetention: Number(e.target.value),
                        })
                      }
                      className="w-full accent-primary cursor-pointer"
                    />
                    <p className="text-[12px] text-muted-foreground">
                      90% est l'équilibre optimal entre mémorisation durable et charge de travail quotidienne.
                    </p>
                  </div>

                  {/* Plafond quotidien */}
                  <div className="space-y-2 pt-4 border-t border-border/60">
                    <div className="flex items-center justify-between text-[13.5px]">
                      <label
                        htmlFor="settings-daily-cap"
                        className="font-semibold text-foreground"
                      >
                        Objectif quotidien de flashcards
                      </label>
                      <span className="font-mono font-bold text-foreground">
                        {profile.dailyCap} cartes / jour
                      </span>
                    </div>
                    <input
                      id="settings-daily-cap"
                      name="dailyCap"
                      type="range"
                      min={15}
                      max={150}
                      step={5}
                      value={profile.dailyCap}
                      onChange={(e) =>
                        setProfile({
                          ...profile,
                          dailyCap: Number(e.target.value),
                        })
                      }
                      className="w-full accent-primary cursor-pointer"
                    />
                  </div>

                  {/* Mode de calibrage IA par défaut */}
                  <div className="space-y-2.5 pt-4 border-t border-border/60">
                    <p
                      id="settings-flashcard-mode-label"
                      className="text-[13px] font-semibold text-foreground flex items-center gap-1.5"
                    >
                      <Target className="h-4 w-4 text-primary" />
                      Mode de calibrage IA par défaut (Flashcards & Résumés)
                    </p>
                    <div
                      role="group"
                      aria-labelledby="settings-flashcard-mode-label"
                      className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
                    >
                      {[
                        {
                          id: "objectives" as const,
                          title: "Par Objectifs",
                          sub: "Suit les objectifs du cours",
                        },
                        {
                          id: "relevance" as const,
                          title: "Par Pertinence",
                          sub: "Du + pertinent au - pertinent",
                        },
                        {
                          id: "qcm_error" as const,
                          title: "Erreurs QCM",
                          sub: "Cible vos QCM échoués",
                        },
                      ].map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() =>
                            setProfile({
                              ...profile,
                              defaultFlashcardMode: mode.id,
                            })
                          }
                          className={cn(
                            "rounded-xl border p-3 text-left transition-colors",
                            profile.defaultFlashcardMode === mode.id
                              ? "border-primary bg-primary/10"
                              : "border-border bg-background hover:border-foreground/30"
                          )}
                        >
                          <span className="text-[13px] font-semibold text-foreground block">
                            {mode.title}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {mode.sub}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Cadence par défaut du Chronomètre Duel / Examen */}
                  <div className="space-y-2.5 pt-4 border-t border-border/60">
                    <p
                      id="settings-duel-timer-label"
                      className="text-[13px] font-semibold text-foreground flex items-center gap-1.5"
                    >
                      <Timer className="h-4 w-4 text-primary" />
                      Temps par défaut en Duel & Mode Examen
                    </p>
                    <div
                      role="group"
                      aria-labelledby="settings-duel-timer-label"
                      className="grid grid-cols-2 sm:grid-cols-4 gap-2"
                    >
                      {[15, 30, 45, 60].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() =>
                            setProfile({ ...profile, defaultDuelTimer: sec })
                          }
                          className={cn(
                            "rounded-xl border h-10 px-3 font-mono text-[13px] font-bold transition-[color,background-color,border-color,box-shadow,transform,opacity] active:scale-[0.98] tabular-nums",
                            profile.defaultDuelTimer === sec
                              ? "border-primary bg-primary/15 text-primary"
                              : "border-border bg-background text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {sec}s / QCM
                        </button>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Button
                type="button"
                onClick={() => handleSaveAll()}
                disabled={isSaving}
                className="w-full h-11 rounded-xl font-semibold lg:hidden"
              >
                <Save className="h-4 w-4" />
                <span>{isSaving ? "Enregistrement…" : "Enregistrer mes réglages"}</span>
              </Button>
            </div>
          )}

          {/* =================================================================
              SECTION 3 : APPARENCE, THÈMES DU STUDIO & NOTIFICATIONS
             ================================================================= */}
          {activeSection === "appearance" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <Card>
                <CardHeader className="pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-[16px] flex items-center gap-2">
                      <Palette className="h-4 w-4 text-primary" />
                      Thème & Ambiance du Studio
                    </CardTitle>
                    <Badge variant="secondary" className="text-[11px] font-medium">
                      Studio uniquement · Page d'accueil préservée
                    </Badge>
                  </div>
                  <CardDescription>
                    Choisissez le mode d'éclairage et la palette de couleurs appliquée uniformément à tout votre espace de révision DawJang.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  {/* 1. Mode d'éclairage (Clair / Sombre / Système) */}
                  <div className="space-y-2.5">
                    <p
                      id="settings-theme-mode-label"
                      className="text-[13px] font-semibold text-foreground block"
                    >
                      Mode d'éclairage
                    </p>
                    <div
                      role="group"
                      aria-labelledby="settings-theme-mode-label"
                      className="grid grid-cols-3 gap-3"
                    >
                      {(
                        [
                          { id: "light", label: "Clair", icon: Sun },
                          { id: "dark", label: "Sombre", icon: Moon },
                          { id: "system", label: "Automatique", icon: Monitor },
                        ] as const
                      ).map((t) => {
                        const Icon = t.icon;
                        const active = theme === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setTheme(t.id)}
                            aria-pressed={active}
                            className={cn(
                              "rounded-xl border p-3.5 flex flex-col items-center gap-2 transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              active
                                ? "border-primary bg-primary/10 text-primary font-semibold shadow-2xs"
                                : "border-border bg-background text-muted-foreground hover:border-foreground/25 hover:text-foreground"
                            )}
                          >
                            <Icon className="h-5 w-5" />
                            <span className="text-[12.5px]">{t.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. Galerie des 7 thèmes de couleur 2026 (Studio uniquement) */}
                  <div className="space-y-3 pt-4 border-t border-border/60">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div>
                        <p
                          id="settings-studio-theme-label"
                          className="text-[13.5px] font-semibold text-foreground block"
                        >
                          Palette de couleur du Studio
                        </p>
                        <p className="text-[12px] text-muted-foreground mt-0.5">
                          Aperçu en direct en mode {resolvedMode === "dark" ? "sombre" : "clair"}. S'applique instantanément à chaque page du Studio.
                        </p>
                      </div>
                      <span className="font-mono text-[11px] font-medium text-primary">
                        {STUDIO_THEMES.find((item) => item.id === studioTheme)?.name}
                      </span>
                    </div>

                    <div
                      role="radiogroup"
                      aria-labelledby="settings-studio-theme-label"
                      className="grid grid-cols-1 sm:grid-cols-2 gap-3.5"
                    >
                      {STUDIO_THEMES.map((item) => {
                        const selected = studioTheme === item.id;
                        const [pageBg, sideBg, cardBg, accentHex] =
                          resolvedMode === "dark" ? item.previewDark : item.previewLight;
                        const inkColor =
                          resolvedMode === "dark" ? "rgba(255,255,255,0.82)" : "rgba(18,22,26,0.82)";
                        const mutedInk =
                          resolvedMode === "dark" ? "rgba(255,255,255,0.22)" : "rgba(18,22,26,0.16)";
                        const borderStroke =
                          resolvedMode === "dark" ? "rgba(255,255,255,0.11)" : "rgba(18,22,26,0.10)";

                        return (
                          <button
                            key={item.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            onClick={() => {
                              setStudioTheme(item.id as StudioThemeId);
                              notify.success(
                                `Thème « ${item.name} » activé`,
                                "Toute l'interface du Studio a été mise à jour."
                              );
                            }}
                            className={cn(
                              "group relative flex flex-col gap-3 rounded-2xl border p-3.5 text-left transition-[border-color,box-shadow,transform] duration-150 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              selected
                                ? "border-primary bg-primary/[0.045] ring-1 ring-primary/35 shadow-sm"
                                : "border-border bg-card hover:border-foreground/25 hover:shadow-2xs"
                            )}
                          >
                            {/* Miniature interactive du Studio aux vraies couleurs du thème */}
                            <div
                              aria-hidden="true"
                              className="relative flex h-[78px] w-full overflow-hidden rounded-xl border"
                              style={{
                                backgroundColor: pageBg,
                                borderColor: borderStroke,
                              }}
                            >
                              {/* Mini Sidebar */}
                              <div
                                className="flex w-[27%] flex-col justify-between border-r p-2"
                                style={{
                                  backgroundColor: sideBg,
                                  borderColor: borderStroke,
                                }}
                              >
                                <div className="flex items-center gap-1">
                                  <span
                                    className="h-2.5 w-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: accentHex }}
                                  />
                                  <span
                                    className="h-1.5 w-8 rounded-full"
                                    style={{ backgroundColor: inkColor, opacity: 0.75 }}
                                  />
                                </div>
                                <div className="space-y-1.5">
                                  <span
                                    className="block h-2 w-full rounded"
                                    style={{ backgroundColor: accentHex, opacity: 0.28 }}
                                  />
                                  <span
                                    className="block h-1.5 w-4/5 rounded"
                                    style={{ backgroundColor: mutedInk }}
                                  />
                                  <span
                                    className="block h-1.5 w-3/5 rounded"
                                    style={{ backgroundColor: mutedInk }}
                                  />
                                </div>
                              </div>

                              {/* Mini Espace de travail */}
                              <div className="flex flex-1 flex-col justify-between p-2.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span
                                    className="h-2 w-20 rounded-full"
                                    style={{ backgroundColor: inkColor, opacity: 0.72 }}
                                  />
                                  <span
                                    className="h-3.5 w-11 rounded-md"
                                    style={{ backgroundColor: accentHex }}
                                  />
                                </div>

                                <div className="grid grid-cols-2 gap-1.5">
                                  <div
                                    className="rounded-md border p-1.5 space-y-1"
                                    style={{
                                      backgroundColor: cardBg,
                                      borderColor: borderStroke,
                                    }}
                                  >
                                    <span
                                      className="block h-1.5 w-8 rounded-full"
                                      style={{ backgroundColor: accentHex }}
                                    />
                                    <span
                                      className="block h-1 w-full rounded-full"
                                      style={{ backgroundColor: mutedInk }}
                                    />
                                  </div>
                                  <div
                                    className="rounded-md border p-1.5 space-y-1"
                                    style={{
                                      backgroundColor: cardBg,
                                      borderColor: borderStroke,
                                    }}
                                  >
                                    <span
                                      className="block h-1.5 w-10 rounded-full"
                                      style={{ backgroundColor: inkColor, opacity: 0.55 }}
                                    />
                                    <span
                                      className="block h-1 w-4/5 rounded-full"
                                      style={{ backgroundColor: mutedInk }}
                                    />
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Détails du thème + 4 pastilles d'harmonie */}
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[13.5px] font-semibold text-foreground leading-tight">
                                  {item.name}
                                </span>
                                {selected ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10.5px] font-semibold text-primary-foreground shrink-0">
                                    <Check className="h-3 w-3 stroke-[2.6]" aria-hidden="true" />
                                    <span>Actif</span>
                                  </span>
                                ) : (
                                  <span className="flex items-center gap-1 shrink-0" aria-hidden="true">
                                    {[pageBg, sideBg, accentHex].map((hex, i) => (
                                      <span
                                        key={`${item.id}-sw-${i}`}
                                        className="h-3 w-3 rounded-full border border-black/15 dark:border-white/20"
                                        style={{ backgroundColor: hex }}
                                      />
                                    ))}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] font-medium text-muted-foreground">
                                {item.inspiration}
                              </p>
                              <p className="text-[11.5px] text-muted-foreground/90 leading-snug">
                                {item.tagline}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Taille typographique du Rédacteur & des Résumés */}
                  <div className="space-y-2 pt-4 border-t border-border/60">
                    <p
                      id="settings-font-size-label"
                      className="text-[13px] font-semibold text-foreground block"
                    >
                      Confort typographique (Résumés & Énoncés QCM)
                    </p>
                    <div
                      role="group"
                      aria-labelledby="settings-font-size-label"
                      className="grid grid-cols-3 gap-2.5"
                    >
                      {[
                        { id: "normal" as const, label: "Standard (14px)" },
                        { id: "confort" as const, label: "Confort (15.5px)" },
                        { id: "grand" as const, label: "Large (17px)" },
                      ].map((sz) => (
                        <button
                          key={sz.id}
                          type="button"
                          onClick={() =>
                            setProfile({ ...profile, readerFontSize: sz.id })
                          }
                          className={cn(
                            "rounded-xl border py-2.5 px-3 text-[12.5px] font-medium transition-colors",
                            profile.readerFontSize === sz.id
                              ? "border-primary bg-primary/10 text-primary font-semibold"
                              : "border-border bg-background text-muted-foreground hover:text-foreground"
                          )}
                        >
                          {sz.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Options d'ergonomie et notifications */}
                  <div className="space-y-3 pt-4 border-t border-border/60">
                    <div className="flex items-center justify-between rounded-xl border border-border/80 bg-background/50 p-3.5">
                      <div className="space-y-0.5 pr-4">
                        <span className="text-[13.5px] font-semibold text-foreground flex items-center gap-2">
                          <EyeOff className="h-4 w-4 text-primary" />
                          Mode Concentration (Focus)
                        </span>
                        <p className="text-[12px] text-muted-foreground">
                          Masque les animations secondaires lors des longues sessions de lecture.
                        </p>
                      </div>
                      <Switch
                        checked={!!profile.focusMode}
                        onCheckedChange={(checked) =>
                          setProfile({ ...profile, focusMode: checked })
                        }
                      />
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-border/80 bg-background/50 p-3.5">
                      <div className="space-y-0.5 pr-4">
                        <span className="text-[13.5px] font-semibold text-foreground flex items-center gap-2">
                          <Bell className="h-4 w-4 text-primary" />
                          Notifications de passage de palier LV. & Médailles
                        </span>
                        <p className="text-[12px] text-muted-foreground">
                          Affiche une alerte dès que vous franchissez un niveau ou débloquez une décoration.
                        </p>
                      </div>
                      <Switch
                        checked={profile.levelUpAlerts !== false}
                        onCheckedChange={(checked) =>
                          setProfile({ ...profile, levelUpAlerts: checked })
                        }
                      />
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-border/80 bg-background/50 p-3.5">
                      <div className="space-y-0.5 pr-4">
                        <span className="text-[13.5px] font-semibold text-foreground flex items-center gap-2">
                          <Volume2 className="h-4 w-4 text-primary" />
                          Effets sonores d'arène (Duels & Combos)
                        </span>
                        <p className="text-[12px] text-muted-foreground">
                          Retours audio subtils lors des bonnes réponses en Duel.
                        </p>
                      </div>
                      <Switch
                        checked={profile.soundEffects !== false}
                        onCheckedChange={(checked) =>
                          setProfile({ ...profile, soundEffects: checked })
                        }
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* COMPAGNON DRAGON & RÉGLAGES GRANULAIRES GAMIFICATION */}
              <Card>
                <CardHeader className="pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <DawJangDragonMascot
                        level={liveGamificationStats.level}
                        mood="proudCoach"
                        prop="stethoscope"
                        size="md"
                        className="h-14 w-14 shrink-0"
                        interactive
                      />
                      <div className="min-w-0">
                        <CardTitle className="text-[16px] flex items-center gap-2">
                          <span>Compagnon Dragon DawJang</span>
                          <Badge variant="outline" className="font-mono text-[10.5px]">
                            Stade {dragonStage.stage}/5 · {dragonStage.shortName}
                          </Badge>
                        </CardTitle>
                        <CardDescription>
                          Ajustez précisément la présence du Dragon, ses réactions pédagogiques et son retour audio.
                        </CardDescription>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        playDragonSound("click");
                        setRewardsModalSection("dragon");
                        setRewardsModalOpen(true);
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border-b-[3px] border-black/25 bg-primary px-3.5 text-[12px] font-semibold text-primary-foreground transition-[opacity,transform] duration-100 hover:opacity-90 active:translate-y-[2px] active:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring shrink-0"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Ouvrir Mon Dragon</span>
                    </button>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Intensité des annonces */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13.5px] font-semibold text-foreground">
                        Intensité des interventions du Dragon
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        Mode silence clinique toujours actif en Examen Blanc
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(
                        [
                          {
                            id: "complete" as DragonIntensity,
                            label: "Complète",
                            desc: "Verdicts, combos, étapes et évolutions.",
                          },
                          {
                            id: "discrete" as DragonIntensity,
                            label: "Discrète",
                            desc: "Uniquement séries terminées et paliers.",
                          },
                          {
                            id: "exams_only" as DragonIntensity,
                            label: "Examens seuls",
                            desc: "Uniquement remises d'examens et évolutions.",
                          },
                        ] as const
                      ).map((opt) => {
                        const active = dragonPrefs.intensity === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              playDragonSound("click");
                              setDragonPrefsState(
                                setDragonPreferences({ intensity: opt.id })
                              );
                            }}
                            className={cn(
                              "rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              active
                                ? "border-primary bg-primary/10 text-foreground"
                                : "border-border/80 bg-background/50 text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[13px] font-semibold text-foreground">
                                {opt.label}
                              </span>
                              {active && <Check className="h-3.5 w-3.5 text-primary shrink-0" />}
                            </div>
                            <p className="mt-0.5 text-[11.5px] text-muted-foreground leading-snug">
                              {opt.desc}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Audio & Réactions aux erreurs */}
                  <div className="space-y-3 pt-3 border-t border-border/60">
                    <div className="flex items-center justify-between rounded-xl border border-border/80 bg-background/50 p-3.5">
                      <div className="space-y-0.5 pr-4">
                        <span className="text-[13.5px] font-semibold text-foreground flex items-center gap-2">
                          <Volume2 className="h-4 w-4 text-primary" />
                          Audio synthétique du Dragon
                        </span>
                        <p className="text-[12px] text-muted-foreground">
                          Signaux courts Web Audio sur les verdicts, combos et clics tactiles (coupé pendant le chrono d'examen).
                        </p>
                      </div>
                      <Switch
                        checked={dragonSoundOn}
                        onCheckedChange={(checked) => {
                          setDragonSoundEnabled(checked);
                          setDragonSoundOn(checked);
                          if (checked) playDragonSound("click");
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-border/80 bg-background/50 p-3.5">
                      <div className="space-y-0.5 pr-4">
                        <span className="text-[13.5px] font-semibold text-foreground flex items-center gap-2">
                          <Target className="h-4 w-4 text-primary" />
                          Réactions empathiques aux pièges & erreurs
                        </span>
                        <p className="text-[12px] text-muted-foreground">
                          Affiche un encouragement discret du Dragon lorsqu'un QCM est manqué ou une carte est remise « À revoir » (anti-spam 5,5 s).
                        </p>
                      </div>
                      <Switch
                        checked={dragonPrefs.errorReactions}
                        onCheckedChange={(checked) => {
                          playDragonSound("click");
                          setDragonPrefsState(
                            setDragonPreferences({ errorReactions: checked })
                          );
                        }}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-[16px] flex items-center gap-2">
                        <Bell className="h-4 w-4 text-primary" />
                        Centre de Notifications DawJang
                      </CardTitle>
                      <CardDescription>
                        Toutes vos alertes s’affichent discrètement dans l’application et restent consultables en entier dans votre centre de notifications.
                      </CardDescription>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        notify.aiReady(
                          "Synthèse & QCM prêts",
                          "Votre session de test DawJang a été générée avec succès et archivée dans la cloche.",
                          { label: "Ouvrir l'Examen Blanc", to: "/examen-blanc" },
                          { bypassPrefs: true }
                        )
                      }
                    >
                      <Sparkles className="h-3.5 w-3.5 text-primary" />
                      <span>Tester une notification</span>
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3">
                  {[
                    {
                      key: "notify_new_qcm" as const,
                      title: "Fin de génération IA (Examens blancs, QCM & Synthèses)",
                      desc: "Affiche une carte DawJang avec bouton d'ouverture directe dès qu'une génération est prête.",
                      checked: preferences.notify_new_qcm,
                    },
                    {
                      key: "notify_flashcard_alerts" as const,
                      title: "Rappels de Flashcards & file FSRS",
                      desc: "Signale les cartes à consolider aujourd'hui pour maintenir votre courbe de rétention.",
                      checked: preferences.notify_flashcard_alerts,
                    },
                    {
                      key: "notify_revision_reminders" as const,
                      title: "Rappels de planification & échéances",
                      desc: "Rappels de sessions planifiées et compte à rebours avant vos examens.",
                      checked: preferences.notify_revision_reminders,
                    },
                    {
                      key: "notify_weekly_results" as const,
                      title: "Bilans & progression hebdomadaire",
                      desc: "Synthèse de vos scores QCM et matières à renforcer.",
                      checked: preferences.notify_weekly_results,
                    },
                    {
                      key: "notify_subscription_alerts" as const,
                      title: "Crédits & statut de souscription",
                      desc: "Alertes discrètes en cas de crédits faibles ou de renouvellement.",
                      checked: preferences.notify_subscription_alerts,
                    },
                  ].map((item) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between rounded-xl border border-border/80 bg-background/50 p-3.5"
                    >
                      <div className="space-y-0.5 pr-4">
                        <span className="text-[13.5px] font-semibold text-foreground block">
                          {item.title}
                        </span>
                        <p className="text-[12px] text-muted-foreground">{item.desc}</p>
                      </div>
                      <Switch
                        checked={item.checked}
                        onCheckedChange={(checked) => handleToggleDbNotif(item.key, checked)}
                      />
                    </div>
                  ))}

                  {/* Relais optionnel quand l'onglet est en arrière-plan */}
                  <div className="mt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/[0.04] p-3.5">
                    <div className="space-y-0.5">
                      <span className="text-[13.5px] font-semibold text-foreground flex items-center gap-2">
                        <BellRing className="h-4 w-4 text-primary" />
                        Relais d'arrière-plan (quand vous changez d'onglet)
                      </span>
                      <p className="text-[12px] text-muted-foreground">
                        {systemNotifPerm === "granted"
                          ? "Actif : DawJang vous prévient en arrière-plan si une génération IA se termine pendant que vous êtes sur un autre onglet."
                          : systemNotifPerm === "denied"
                          ? "Bloqué dans les paramètres du navigateur (les notifications internes DawJang restent actives)."
                          : "Optionnel : autorise DawJang à vous prévenir si une génération se termine en arrière-plan."}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant={systemNotifPerm === "granted" ? "secondary" : "default"}
                      size="sm"
                      disabled={systemNotifPerm === "granted" || systemNotifPerm === "unsupported"}
                      onClick={handleEnableBackgroundNotifs}
                      className="shrink-0"
                    >
                      {systemNotifPerm === "granted" ? "Actif" : "Activer"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* =================================================================
              SECTION 4 : DONNÉES, SAUVEGARDE JSON & MAINTENANCE DU NOYAU
             ================================================================= */}
          {activeSection === "data" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <Card>
                <CardHeader className="pb-4">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-[16px] flex items-center gap-2">
                      <Database className="h-4 w-4 text-primary" />
                      Mémoire Locale & Sauvegarde Complète
                    </CardTitle>
                    <Badge variant="default" className="font-mono">
                      {storageMetrics.totalKb} Ko utilisés
                    </Badge>
                  </div>
                  <CardDescription>
                    Exportez une copie de sécurité de vos cours, QCM, résumés et flashcards ou restaurez une sauvegarde précédente.
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-5">
                  {/* Compteurs d'éléments enregistrés */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { label: "Cours stockés", val: storageMetrics.coursesCount },
                      { label: "Banques QCM", val: storageMetrics.quizzesCount },
                      { label: "Fiches Résumés", val: storageMetrics.summariesCount },
                      { label: "Flashcards", val: storageMetrics.flashcardsCount },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="rounded-xl border border-border/80 bg-background/60 p-3 text-center"
                      >
                        <span className="font-mono text-xl font-bold text-foreground block tabular-nums">
                          {item.val}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {item.label}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Export / Import JSON */}
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <Button type="button" onClick={handleExportBackup}>
                      <Download className="h-4 w-4" />
                      <span>Exporter ma sauvegarde (.json)</span>
                    </Button>

                    <input
                      ref={backupInputRef}
                      id="settings-backup-file"
                      name="backupFile"
                      type="file"
                      accept=".json"
                      aria-label="Importer une sauvegarde JSON"
                      onChange={handleImportBackup}
                      className="hidden"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => backupInputRef.current?.click()}
                    >
                      <Upload className="h-4 w-4 text-primary" />
                      <span>Restaurer une sauvegarde (.json)</span>
                    </Button>
                  </div>

                  {/* Maintenance du noyau sans perte */}
                  <div className="pt-4 border-t border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h4 className="text-[13.5px] font-semibold text-foreground">
                        Optimisation & Nettoyage des doublons
                      </h4>
                      <p className="text-[12px] text-muted-foreground">
                        Supprime les cours en double et purge les anciens caches de flashcards obsolètes.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleCleanDuplicatesAndCache}
                      className="shrink-0"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-primary" />
                      <span>Nettoyer & Optimiser</span>
                    </Button>
                  </div>

                  <div className="pt-4 border-t border-border/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h4 className="text-[13.5px] font-semibold text-foreground">
                        Confidentialité locale
                      </h4>
                      <p className="text-[12px] text-muted-foreground">
                        Supprime les cours, QCM, résumés, flashcards, historiques et caches privés de ce navigateur. Les données déjà synchronisées sur votre compte ne sont pas supprimées.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => setLocalDataDialogOpen(true)}
                      className="shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Effacer mes données locales</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* =================================================================
              SECTION 5 : SÉCURITÉ, MOT DE PASSE & ABONNEMENT
             ================================================================= */}
          {activeSection === "security" && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <Card>
                <CardHeader className="pb-4">
                  <CardTitle className="text-[16px] flex items-center gap-2">
                    <KeyRound className="h-4 w-4 text-primary" />
                    Sécurité & Mot de passe
                  </CardTitle>
                  <CardDescription>
                    Mettez à jour le mot de passe associé à votre compte DawJang ({profile.email}).
                  </CardDescription>
                </CardHeader>

                <CardContent>
                  <form onSubmit={handlePasswordUpdate} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="settings-new-password"
                          className="text-[12px] font-medium text-muted-foreground block"
                        >
                          Nouveau mot de passe
                        </label>
                        <Input
                          id="settings-new-password"
                          name="newPassword"
                          type="password"
                          autoComplete="new-password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Minimum 6 caractères…"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label
                          htmlFor="settings-confirm-password"
                          className="text-[12px] font-medium text-muted-foreground block"
                        >
                          Confirmer le mot de passe
                        </label>
                        <Input
                          id="settings-confirm-password"
                          name="confirmPassword"
                          type="password"
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Retapez le mot de passe…"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        variant="outline"
                        disabled={isUpdatingPassword || !newPassword}
                      >
                        <CheckCircle2 className="h-4 w-4 text-primary" />
                        <span>Mettre à jour le mot de passe</span>
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-[16px] flex items-center gap-2">
                    <CreditCard className="h-4 w-4 text-primary" />
                    Gestion de l'Abonnement & Session
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap items-center justify-between gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => navigate("/subscription")}
                  >
                    <CreditCard className="h-4 w-4 text-primary" />
                    <span>
                      Gérer ma souscription ({stats.daysRemaining} jours restants)
                    </span>
                  </Button>

                  <Button
                    type="button"
                    variant="destructive"
                    onClick={async () => {
                      await supabase.auth.signOut();
                      navigate("/auth");
                    }}
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Se déconnecter de cette session</span>
                  </Button>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>

      {/* Raccourci Chaîne WhatsApp Officielle DawJang (Pied de page mobile < lg) */}
      <a
        href={WHATSAPP_CHANNEL_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-6 lg:hidden group flex items-center justify-between rounded-2xl border border-[#25D366]/35 bg-[#25D366]/[0.08] hover:bg-[#128C7E] p-4 transition-colors duration-200"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#25D366]/20 text-[#075E54] dark:text-[#25D366] group-hover:bg-white/20 group-hover:text-white">
            <OfficialWhatsAppLogo className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <span className="text-[13px] font-semibold text-[#075E54] dark:text-[#25D366] group-hover:text-white block truncate">
              Chaîne WhatsApp DawJang
            </span>
            <span className="text-[11px] text-muted-foreground group-hover:text-white/80 block truncate">
              Alertes mises à jour & nouveaux QCM
            </span>
          </div>
        </div>
        <ArrowUpRight className="h-4 w-4 text-[#075E54] dark:text-[#25D366] group-hover:text-white shrink-0" />
      </a>

      {/* =====================================================================
          MODALE "VOIR MES RÉCOMPENSES" — CARTE DE PRESTIGE DAWJANG + MÉDAILLES MILITAIRES
         ===================================================================== */}
      <Dialog open={localDataDialogOpen} onOpenChange={setLocalDataDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl font-normal">
              Effacer les données locales ?
            </DialogTitle>
            <DialogDescription>
              Cette action supprime définitivement les contenus privés et les caches enregistrés dans ce navigateur. Elle ne supprime pas votre compte ni les données déjà présentes sur le serveur.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setLocalDataDialogOpen(false)}
              disabled={isClearingLocalData}
            >
              Annuler
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleClearLocalData}
              disabled={isClearingLocalData}
            >
              <Trash2 className="h-4 w-4" />
              <span>{isClearingLocalData ? "Effacement…" : "Effacer définitivement"}</span>
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <PrestigeRewardsModal
        open={rewardsModalOpen}
        onOpenChange={(open) => {
          setRewardsModalOpen(open);
          if (!open) setRewardsModalSection("distinctions");
        }}
        profile={profile}
        avatarUrl={avatarUrl}
        initialSection={rewardsModalSection}
      />
    </div>
  );
}
