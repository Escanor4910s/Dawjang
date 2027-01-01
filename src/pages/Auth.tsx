import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  Sparkles,
  Wand2,
} from "lucide-react";
import "@/styles/landing.css";
import { supabase } from "@/integrations/supabase/client";
import { getErrorMessage } from "@/lib/errorUtils";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useTheme } from "@/components/ThemeProvider";
import {
  DawJangDragonIcon,
  DawJangWordmark,
} from "@/components/landing/HippocampusLogo";
import { DesktopCursorReticle } from "@/components/landing/LandingMotionPrimitives";
import { AuthGatewayCanvas } from "@/components/auth/AuthGatewayCanvas";
import {
  SENEGAL_STUDY_LEVELS,
  SENEGAL_UNIVERSITIES,
  getSavedStudentProfile,
  saveStudentProfile,
} from "@/lib/studentProfile";
import { formatXof, getCatalogOfferBySku } from "@/config/pricingCatalog";
import { useToast } from "@/hooks/use-toast";

type AuthMode = "signin" | "signup" | "magic" | "reset";

const NEO_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function GoogleOfficialIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  );
}

const KineticArrow: React.FC = () => (
  <span
    aria-hidden="true"
    className="relative inline-flex h-4 w-4 shrink-0 overflow-hidden"
  >
    <ArrowRight className="h-4 w-4 transition-transform duration-300 ease-out group-hover/cta:translate-x-5" />
    <ArrowRight className="absolute inset-0 h-4 w-4 -translate-x-5 transition-transform duration-300 ease-out group-hover/cta:translate-x-0" />
  </span>
);

const ValidCheckStamp: React.FC<{ visible: boolean }> = ({ visible }) => (
  <AnimatePresence>
    {visible && (
      <motion.span
        initial={{ scale: 0.4, opacity: 0, rotate: -18 }}
        animate={{ scale: 1, opacity: 1, rotate: 0 }}
        exit={{ scale: 0.4, opacity: 0 }}
        transition={{ type: "spring", stiffness: 520, damping: 24 }}
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-[6px] border-[1.5px] border-[#1B1429] bg-[#D9FB52] text-[#17131F]"
      >
        <Check className="h-3.5 w-3.5 stroke-[3]" />
      </motion.span>
    )}
  </AnimatePresence>
);

export default function Auth() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  const { resolvedMode } = useTheme();
  const isDark = resolvedMode === "dark";

  const pendingSku = searchParams.get("sku")?.trim() || "";
  const pendingOffer = useMemo(
    () => (pendingSku ? getCatalogOfferBySku(pendingSku) : null),
    [pendingSku]
  );

  // Safe internal post-authentication redirect
  const postAuthTarget = useMemo(() => {
    const rawNext = searchParams.get("next")?.trim() || "";
    const isSafeInternal =
      rawNext.startsWith("/") &&
      !rawNext.startsWith("//") &&
      !rawNext.includes("\\") &&
      !rawNext.startsWith("/auth");
    const base = isSafeInternal ? rawNext : "/dashboard";
    if (!pendingSku) return base;
    if (base.includes("sku=")) return base;
    const sep = base.includes("?") ? "&" : "?";
    return `${base}${sep}sku=${encodeURIComponent(pendingSku)}`;
  }, [searchParams, pendingSku]);

  const [mode, setMode] = useState<AuthMode>(() => {
    const queryMode = searchParams.get("mode")?.trim().toLowerCase();
    if (queryMode === "signup" || window.location.pathname === "/register") {
      return "signup";
    }
    if (queryMode === "magic") return "magic";
    if (queryMode === "reset") return "reset";
    return "signin";
  });

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("+221 77 ");
  const [studyLevel, setStudyLevel] = useState("Licence 3");
  const [university, setUniversity] = useState(SENEGAL_UNIVERSITIES[0]);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(() => {
    try {
      return localStorage.getItem("hippocampus_user_avatar_url");
    } catch {
      return null;
    }
  });

  const [showPassword, setShowPassword] = useState(false);
  const [capsLockActive, setCapsLockActive] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [magicLinkSent, setMagicLinkSent] = useState(false);
  const [resetEmailSent, setResetEmailSent] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [signupStep, setSignupStep] = useState<1 | 2>(1);
  const [signupDirection, setSignupDirection] = useState<1 | -1>(1);

  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        navigate(postAuthTarget, { replace: true });
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) {
        navigate(postAuthTarget, { replace: true });
      }
    });

    return () => subscription.unsubscribe();
  }, [navigate, postAuthTarget]);

  const emailValid = useMemo(() => EMAIL_REGEX.test(email.trim()), [email]);
  const nameValid = useMemo(() => fullName.trim().length >= 3, [fullName]);
  const phoneValid = useMemo(() => phone.trim().length >= 10, [phone]);

  // Drives both the animated 3D Neo aperture rings and the subtle modal progress rail
  const gatewayProgress = useMemo(() => {
    if (mode === "magic" || mode === "reset") {
      if (magicLinkSent || resetEmailSent) return 1;
      return emailValid ? 0.85 : email.trim().length > 2 ? 0.35 : 0.12;
    }
    if (mode === "signin") {
      let p = 0.12;
      if (emailValid) p += 0.44;
      else if (email.trim().length > 2) p += 0.18;
      if (password.length >= 6) p += 0.44;
      else if (password.length > 0) p += 0.18;
      return Math.min(1, p);
    }
    let p = 0.12;
    if (emailValid) p += 0.24;
    if (password.length >= 6) p += 0.24;
    if (signupStep === 2) {
      p += 0.12;
      if (nameValid) p += 0.14;
      if (phoneValid) p += 0.14;
    }
    return Math.min(1, p);
  }, [
    email,
    emailValid,
    magicLinkSent,
    mode,
    nameValid,
    password.length,
    phoneValid,
    resetEmailSent,
    signupStep,
  ]);

  const passwordStrength = useMemo(() => {
    if (!password) return { score: 0, label: "", barBg: "bg-[var(--nb-surface-alt)]" };
    let score = 0;
    if (password.length >= 6) score += 1;
    if (password.length >= 10) score += 1;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
    if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;

    const map: Record<number, { label: string; barBg: string }> = {
      1: { label: "Faible", barBg: "bg-[#F2644E]" },
      2: { label: "Moyen", barBg: "bg-[#FDE957]" },
      3: { label: "Robuste", barBg: "bg-[#6D4AFF]" },
      4: { label: "Excellent", barBg: "bg-[#D9FB52]" },
    };
    return {
      score,
      ...(map[score] || { label: "Court", barBg: "bg-[#F2644E]" }),
    };
  }, [password]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMessage(null);
    setMagicLinkSent(false);
    setResetEmailSent(false);
    if (nextMode === "signup") {
      setSignupStep(1);
      setSignupDirection(1);
    }
  };

  const handleKeyEvent = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.getModifierState) {
      setCapsLockActive(e.getModifierState("CapsLock"));
    }
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      if (dataUrl) {
        setAvatarPreview(dataUrl);
        try {
          localStorage.setItem("hippocampus_user_avatar_url", dataUrl);
        } catch {
          // Storage quota exceeded
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAdvanceSignupStep = () => {
    setErrorMessage(null);
    if (!emailValid) {
      setErrorMessage("Veuillez saisir une adresse e-mail valide.");
      return;
    }
    if (password.length < 6) {
      setErrorMessage(
        "Votre mot de passe doit contenir au moins 6 caractères."
      );
      return;
    }
    setSignupDirection(1);
    setSignupStep(2);
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setIsGoogleLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}${postAuthTarget}`,
        },
      });
      if (error) throw error;
    } catch (err: unknown) {
      setIsGoogleLoading(false);
      setErrorMessage(
        getErrorMessage(err, "") ||
          "La connexion Google n'a pas pu être initialisée."
      );
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!email.trim() || !password) {
      setErrorMessage(
        "Veuillez renseigner votre adresse e-mail et votre mot de passe."
      );
      return;
    }

    setIsLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) throw error;

      if (data.user) {
        const meta = data.user.user_metadata || {};
        const currentLocal = getSavedStudentProfile();
        saveStudentProfile({
          ...currentLocal,
          email: data.user.email || email.trim(),
          fullName: meta.full_name || meta.name || currentLocal.fullName,
          phone: meta.phone || currentLocal.phone,
          studyLevel: meta.study_level || currentLocal.studyLevel,
          university: meta.university || currentLocal.university,
        });
        if (meta.avatar_url) {
          try {
            localStorage.setItem(
              "hippocampus_user_avatar_url",
              meta.avatar_url
            );
          } catch {
            // ignore
          }
        }
      }

      toast({
        title: "Connexion réussie",
        description: "Bienvenue dans votre Studio DawJang.",
      });
      navigate(postAuthTarget, { replace: true });
    } catch (err: unknown) {
      const msg =
        getErrorMessage(err, "") === "Invalid login credentials"
          ? "Identifiants incorrects. Vérifiez votre adresse e-mail et votre mot de passe."
          : getErrorMessage(err, "") || "Erreur lors de la connexion.";
      setErrorMessage(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCompleteSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!fullName.trim()) {
      setErrorMessage("Veuillez renseigner votre nom complet.");
      return;
    }
    if (!emailValid) {
      setErrorMessage("Veuillez saisir une adresse e-mail valide.");
      return;
    }
    if (!phone.trim() || phone.trim().length < 7) {
      setErrorMessage("Veuillez renseigner votre numéro de téléphone.");
      return;
    }
    if (password.length < 6) {
      setErrorMessage(
        "Votre mot de passe doit contenir au moins 6 caractères."
      );
      return;
    }

    setIsLoading(true);
    try {
      const currentLocal = getSavedStudentProfile();
      saveStudentProfile({
        ...currentLocal,
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        studyLevel,
        university,
      });

      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: `${window.location.origin}${postAuthTarget}`,
          data: {
            full_name: fullName.trim(),
            phone: phone.trim(),
            study_level: studyLevel,
            university,
            avatar_url:
              avatarPreview &&
              /^https?:\/\//i.test(avatarPreview) &&
              avatarPreview.length < 200
                ? avatarPreview
                : undefined,
          },
        },
      });

      if (error) throw error;

      if (data.session) {
        toast({
          title: "Compte DawJang créé avec succès",
          description: `Bienvenue ${fullName.trim()} (${studyLevel}).`,
        });
        navigate(postAuthTarget, { replace: true });
      } else {
        toast({
          title: "Vérifiez votre boîte e-mail",
          description: `Un lien d'activation a été envoyé à ${email.trim()}.`,
        });
        switchMode("signin");
      }
    } catch (err: unknown) {
      setErrorMessage(
        getErrorMessage(err, "") ||
          "Une erreur est survenue lors de l'inscription."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!emailValid) {
      setErrorMessage("Saisissez une adresse e-mail valide.");
      return;
    }

    setIsLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: `${window.location.origin}${postAuthTarget}`,
        },
      });
      if (error) throw error;
      setMagicLinkSent(true);
      toast({
        title: "Lien magique envoyé",
        description: `Consultez votre boîte mail (${email.trim()}).`,
      });
    } catch (err: unknown) {
      setErrorMessage(
        getErrorMessage(err, "") || "Impossible d'envoyer le lien magique."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!emailValid) {
      setErrorMessage("Veuillez saisir une adresse e-mail valide.");
      return;
    }

    setIsLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        {
          redirectTo: `${window.location.origin}/settings`,
        }
      );
      if (error) throw error;
      setResetEmailSent(true);
      toast({
        title: "E-mail envoyé",
        description:
          "Suivez le lien reçu pour réinitialiser votre mot de passe.",
      });
    } catch (err: unknown) {
      setErrorMessage(getErrorMessage(err, "") || "Erreur lors de l'envoi.");
    } finally {
      setIsLoading(false);
    }
  };

  // Mode-reactive Neo palette
  const modeTheme = useMemo(() => {
    if (mode === "signup") {
      return {
        bandLabel:
          signupStep === 1
            ? "CRÉATION DE COMPTE · ÉTAPE 1/2"
            : "PROFIL ÉTUDIANT · ÉTAPE 2/2",
        bandBg: "bg-[#D9FB52] text-[#17131F]",
        shadowColor: "#D9FB52",
        title:
          signupStep === 1
            ? "Créez votre accès studio."
            : "Calibrez votre profil.",
        subtitle:
          signupStep === 1
            ? "Renseignez vos identifiants — votre faculté suit juste après."
            : "Ces informations adaptent directement vos séries et votre espace.",
      };
    }
    if (mode === "magic") {
      return {
        bandLabel: "ACCÈS ÉCLAIR · SANS MOT DE PASSE",
        bandBg: "bg-[#FDE957] text-[#17131F]",
        shadowColor: "#FDE957",
        title: "Connexion par lien magique.",
        subtitle:
          "Recevez un lien sécurisé à usage unique directement dans votre boîte mail.",
      };
    }
    if (mode === "reset") {
      return {
        bandLabel: "RÉCUPÉRATION DE COMPTE",
        bandBg: "bg-[#F2644E] text-[#17131F]",
        shadowColor: "#F2644E",
        title: "Réinitialiser votre accès.",
        subtitle:
          "Saisissez l'adresse de votre compte pour recevoir le lien de réinitialisation.",
      };
    }
    return {
      bandLabel: "ACCÈS STUDIO DAWJANG",
      bandBg: "bg-[#6D4AFF] text-white",
      shadowColor: "#6D4AFF",
      title: "Bon retour dans votre studio.",
      subtitle:
        "Retrouvez vos cours importés, vos séries QCM et vos révisions FSRS.",
    };
  }, [mode, signupStep]);

  const inputClass =
    "w-full min-h-[48px] rounded-[11px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] px-4 text-[16px] sm:text-[15px] font-semibold text-[var(--nb-ink)] placeholder:text-[var(--nb-ink-muted)]/65 transition-[transform,box-shadow,border-color,background-color] duration-200 focus:-translate-y-[1px] focus:bg-[var(--nb-surface)] focus:border-[var(--nb-violet)] dark:focus:border-[#D9FB52] focus:shadow-[3px_3px_0px_var(--nb-violet)] dark:focus:shadow-[3px_3px_0px_#D9FB52] focus:outline-none";

  return (
    <div className="dj-landing relative flex min-h-screen flex-col selection:bg-[#D9FB52] selection:text-[#17131F]">
      <DesktopCursorReticle />

      {/* Full-Viewport Animated Neo 3D Background exclusive to /auth */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0">
        <AuthGatewayCanvas
          isDark={isDark}
          mode={mode}
          progress={gatewayProgress}
          submitting={isLoading || isGoogleLoading}
        />
        {/* Soft edge veil keeping the central Neo modal razor-crisp */}
        <div
          className="absolute inset-0"
          style={{
            background: isDark
              ? "radial-gradient(ellipse at 50% 50%, rgba(18,14,27,0.1) 0%, rgba(18,14,27,0.62) 100%)"
              : "radial-gradient(ellipse at 50% 50%, rgba(250,246,236,0.06) 0%, rgba(250,246,236,0.58) 100%)",
          }}
        />
      </div>

      {/* Minimal Floating Neo Header */}
      <header className="relative z-20 mx-auto flex h-[68px] w-full max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="flex items-center gap-2.5 rounded-lg"
          aria-label="DawJang — Retour à l'accueil"
        >
          <DawJangDragonIcon className="h-8 w-8" />
          <DawJangWordmark className="text-[19px]" />
        </Link>

        <div className="flex items-center gap-2.5">
          <Link to="/tarifs" className="nb-btn-secondary nb-btn-sm">
            Tarifs
          </Link>
          <ThemeToggle />
        </div>
      </header>

      {/* Single Centered Neo Portal Modal */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-8 sm:px-6 sm:py-12">
        <motion.section
          initial={{ opacity: 0, y: 20, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.48, ease: NEO_EASE }}
          style={{
            boxShadow: `8px 8px 0px ${modeTheme.shadowColor}`,
          }}
          className="w-full max-w-[504px] overflow-hidden rounded-[20px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] transition-[box-shadow] duration-300"
        >
          {/* Integrated Neo Mode Header Band + Live Progress Hairline */}
          <div className={`relative border-b-[1.5px] border-[var(--nb-border)] px-6 py-3 ${modeTheme.bandBg}`}>
            <div className="flex items-center justify-between gap-3">
              <span className="nb-mono text-[11px] font-extrabold uppercase tracking-[0.15em]">
                {modeTheme.bandLabel}
              </span>
              <span className="nb-mono text-[11px] font-bold opacity-80">
                {Math.round(gatewayProgress * 100)} %
              </span>
            </div>
            {/* Live progress bar along the band bottom seam */}
            <motion.div
              aria-hidden="true"
              initial={false}
              animate={{ scaleX: gatewayProgress }}
              transition={{ duration: 0.36, ease: NEO_EASE }}
              style={{ transformOrigin: "left" }}
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-[#1B1429]/40"
            />
          </div>

          <div className="p-6 sm:p-8">
            {/* Contextual Checkout Handoff Banner from /tarifs */}
            {pendingOffer && (
              <div className="mb-6 flex items-start gap-3 rounded-[12px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-lavender)] px-4 py-3 text-[13px]">
                <Sparkles
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--nb-violet)] dark:text-[#D9FB52]"
                  aria-hidden="true"
                />
                <div>
                  <div className="font-extrabold text-[var(--nb-ink)]">
                    {pendingOffer.name} · {formatXof(pendingOffer.amountXof)}
                  </div>
                  <p className="mt-0.5 text-[12px] font-medium text-[var(--nb-ink-muted)]">
                    Identifiez-vous pour ouvrir automatiquement votre paiement Chariow.
                  </p>
                </div>
              </div>
            )}

            {/* Tactile Neo Mode Switcher (Hidden in Reset flow) */}
            {mode !== "reset" ? (
              <div
                role="tablist"
                aria-label="Méthode d'authentification"
                className="grid grid-cols-3 gap-1 rounded-[12px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface-alt)] p-1"
              >
                {(
                  [
                    { id: "signin", label: "Connexion" },
                    { id: "signup", label: "Inscription" },
                    { id: "magic", label: "Lien magique" },
                  ] as const
                ).map((tab) => {
                  const active = mode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => switchMode(tab.id)}
                      className={`relative z-10 rounded-[8px] py-2 text-[13px] font-extrabold transition-colors duration-200 cursor-pointer ${
                        active
                          ? "text-[#17131F]"
                          : "text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="auth-neo-tab"
                          transition={{
                            type: "spring",
                            stiffness: 440,
                            damping: 32,
                          }}
                          className="absolute inset-0 -z-10 rounded-[8px] border-[1.5px] border-[#1B1429] bg-[#D9FB52]"
                        />
                      )}
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => switchMode("signin")}
                className="inline-flex items-center gap-1.5 text-[13px] font-extrabold text-[var(--nb-ink-muted)] transition-colors hover:text-[var(--nb-ink)] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Retour à la connexion
              </button>
            )}

            {/* Dynamic Editorial Title */}
            <div className="mt-6">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${mode}-${signupStep}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.22, ease: NEO_EASE }}
                >
                  <h1 className="nb-display text-[26px] text-[var(--nb-ink)] sm:text-[30px]">
                    {modeTheme.title}
                  </h1>
                  <p className="mt-1.5 text-[14px] font-medium leading-relaxed text-[var(--nb-ink-muted)]">
                    {modeTheme.subtitle}
                  </p>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Error Alert */}
            <AnimatePresence>
              {errorMessage && (
                <motion.div
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  role="alert"
                  className="mt-5 flex items-start gap-2.5 rounded-[11px] border-[1.5px] border-[#F2644E] bg-[var(--nb-danger-bg)] px-3.5 py-3 text-[13.5px] font-bold text-[var(--nb-danger-ink)]"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{errorMessage}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Official Google OAuth on Sign-In & Signup Step 1 */}
            {(mode === "signin" || (mode === "signup" && signupStep === 1)) && (
              <div className="mt-6">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={isGoogleLoading || isLoading}
                  className="flex min-h-[48px] w-full items-center justify-center gap-3 rounded-[11px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] px-4 text-[14.5px] font-extrabold text-[var(--nb-ink)] shadow-[3px_3px_0px_var(--nb-border)] transition-[transform,box-shadow,background-color] duration-200 hover:-translate-x-[2px] hover:-translate-y-[2px] hover:bg-[var(--nb-surface)] hover:shadow-[5px_5px_0px_var(--nb-border)] active:translate-x-[1px] active:translate-y-[1px] active:shadow-[1px_1px_0px_var(--nb-border)] disabled:opacity-60 cursor-pointer"
                >
                  {isGoogleLoading ? (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <GoogleOfficialIcon className="h-4 w-4" />
                  )}
                  <span>Continuer avec Google</span>
                </button>

                <div className="my-5 flex items-center gap-3">
                  <div className="h-[1.5px] flex-1 bg-[var(--nb-border-soft)]" />
                  <span className="nb-mono text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--nb-ink-muted)]">
                    ou par e-mail
                  </span>
                  <div className="h-[1.5px] flex-1 bg-[var(--nb-border-soft)]" />
                </div>
              </div>
            )}

            {/* MODE: SIGN IN */}
            {mode === "signin" && (
              <form onSubmit={handleSignIn} className="space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="auth-signin-email"
                    className="mb-1.5 block text-[13px] font-extrabold text-[var(--nb-ink)]"
                  >
                    Adresse e-mail
                  </label>
                  <div className="relative">
                    <input
                      id="auth-signin-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="prenom.nom@etudiant.sn"
                      className={`${inputClass} pr-11`}
                    />
                    <ValidCheckStamp visible={emailValid} />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label
                      htmlFor="auth-signin-password"
                      className="text-[13px] font-extrabold text-[var(--nb-ink)]"
                    >
                      Mot de passe
                    </label>
                    <button
                      type="button"
                      onClick={() => switchMode("reset")}
                      className="text-[12.5px] font-bold text-[var(--nb-violet)] underline-offset-2 hover:underline cursor-pointer dark:text-[#D9FB52]"
                    >
                      Mot de passe oublié ?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="auth-signin-password"
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onKeyUp={handleKeyEvent}
                      onKeyDown={handleKeyEvent}
                      placeholder="••••••••"
                      className={`${inputClass} pr-12`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={
                        showPassword
                          ? "Masquer le mot de passe"
                          : "Afficher le mot de passe"
                      }
                      className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-[8px] text-[var(--nb-ink-muted)] transition-colors hover:bg-[var(--nb-surface-alt)] hover:text-[var(--nb-ink)] cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                  {capsLockActive && (
                    <p className="nb-mono mt-1.5 text-[11.5px] font-bold text-[#F2644E]">
                      Verr. Maj activé sur votre clavier.
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isLoading || isGoogleLoading}
                  className="group/cta nb-btn-primary mt-2 w-full justify-between"
                >
                  <span>
                    {isLoading
                      ? "Ouverture du studio…"
                      : "Accéder à mon studio"}
                  </span>
                  {isLoading ? (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <KineticArrow />
                  )}
                </button>
              </form>
            )}

            {/* MODE: SIGN UP (2-Step Mobile-Optimized Neo Flow) */}
            {mode === "signup" && (
              <div>
                <div className="mb-5 grid grid-cols-2 gap-2">
                  <div className="flex items-center gap-2 rounded-[9px] border-[1.5px] border-[var(--nb-border)] bg-[#D9FB52] px-3 py-1.5 text-[11.5px] font-extrabold text-[#17131F]">
                    <span className="nb-mono">01</span>
                    <span>Identifiants</span>
                  </div>
                  <div
                    className={`flex items-center gap-2 rounded-[9px] border-[1.5px] px-3 py-1.5 text-[11.5px] font-extrabold transition-colors duration-200 ${
                      signupStep === 2
                        ? "border-[var(--nb-border)] bg-[#D9FB52] text-[#17131F]"
                        : "border-[var(--nb-border-soft)] bg-[var(--nb-surface-alt)] text-[var(--nb-ink-muted)]"
                    }`}
                  >
                    <span className="nb-mono">02</span>
                    <span>Profil faculté</span>
                  </div>
                </div>

                <AnimatePresence mode="wait" initial={false}>
                  {signupStep === 1 ? (
                    <motion.div
                      key="signup-step-1"
                      initial={{ opacity: 0, x: signupDirection * 18 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -signupDirection * 18 }}
                      transition={{ duration: 0.24, ease: NEO_EASE }}
                      className="space-y-4"
                    >
                      <div>
                        <label
                          htmlFor="auth-signup-email"
                          className="mb-1.5 block text-[13px] font-extrabold text-[var(--nb-ink)]"
                        >
                          Adresse e-mail
                        </label>
                        <div className="relative">
                          <input
                            id="auth-signup-email"
                            name="signupEmail"
                            type="email"
                            autoComplete="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="prenom.nom@etudiant.sn"
                            className={`${inputClass} pr-11`}
                          />
                          <ValidCheckStamp visible={emailValid} />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="auth-signup-password"
                          className="mb-1.5 block text-[13px] font-extrabold text-[var(--nb-ink)]"
                        >
                          Choisissez un mot de passe
                        </label>
                        <div className="relative">
                          <input
                            id="auth-signup-password"
                            name="signupPassword"
                            type={showPassword ? "text" : "password"}
                            autoComplete="new-password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            onKeyUp={handleKeyEvent}
                            onKeyDown={handleKeyEvent}
                            placeholder="Minimum 6 caractères"
                            className={`${inputClass} pr-12`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            aria-label={
                              showPassword
                                ? "Masquer le mot de passe"
                                : "Afficher le mot de passe"
                            }
                            className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-[8px] text-[var(--nb-ink-muted)] transition-colors hover:bg-[var(--nb-surface-alt)] hover:text-[var(--nb-ink)] cursor-pointer"
                          >
                            {showPassword ? (
                              <EyeOff className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <Eye className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>
                        </div>

                        {password.length > 0 && (
                          <div className="mt-2.5">
                            <div className="grid grid-cols-4 gap-1.5">
                              {[1, 2, 3, 4].map((level) => (
                                <div
                                  key={level}
                                  className={`h-1.5 rounded-full border border-[var(--nb-border)]/35 transition-colors duration-200 ${
                                    level <= passwordStrength.score
                                      ? passwordStrength.barBg
                                      : "bg-[var(--nb-surface-alt)]"
                                  }`}
                                />
                              ))}
                            </div>
                            <div className="nb-mono mt-1.5 flex items-center justify-between text-[11px] font-bold text-[var(--nb-ink-muted)]">
                              <span>Sécurité : {passwordStrength.label}</span>
                              {capsLockActive && (
                                <span className="text-[#F2644E]">
                                  Verr. Maj actif
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={handleAdvanceSignupStep}
                        className="group/cta nb-btn-lime mt-2 w-full justify-between"
                      >
                        <span>Continuer vers mon profil</span>
                        <KineticArrow />
                      </button>
                    </motion.div>
                  ) : (
                    <motion.form
                      key="signup-step-2"
                      onSubmit={handleCompleteSignUp}
                      initial={{ opacity: 0, x: signupDirection * 18 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -signupDirection * 18 }}
                      transition={{ duration: 0.24, ease: NEO_EASE }}
                      className="space-y-4"
                      noValidate
                    >
                      {/* Compact Avatar Upload Row */}
                      <div className="flex items-center gap-3.5 rounded-[12px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface-alt)] p-3">
                        <button
                          type="button"
                          onClick={() => avatarInputRef.current?.click()}
                          aria-label="Ajouter une photo de profil"
                          className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] text-[var(--nb-ink)] transition-transform hover:scale-105 cursor-pointer"
                        >
                          {avatarPreview ? (
                            <img
                              src={avatarPreview}
                              alt="Avatar sélectionné"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <Camera className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-extrabold text-[var(--nb-ink)]">
                            Photo de profil (optionnel)
                          </div>
                          <button
                            type="button"
                            onClick={() => avatarInputRef.current?.click()}
                            className="text-[12px] font-bold text-[var(--nb-violet)] underline-offset-2 hover:underline cursor-pointer dark:text-[#D9FB52]"
                          >
                            {avatarPreview
                              ? "Changer l'image"
                              : "Importer depuis votre appareil"}
                          </button>
                        </div>
                        <input
                          ref={avatarInputRef}
                          id="auth-signup-avatar"
                          name="avatar"
                          type="file"
                          accept="image/*"
                          onChange={handleAvatarUpload}
                          className="sr-only"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="auth-signup-fullname"
                          className="mb-1.5 block text-[13px] font-extrabold text-[var(--nb-ink)]"
                        >
                          Nom complet
                        </label>
                        <div className="relative">
                          <input
                            id="auth-signup-fullname"
                            name="fullName"
                            type="text"
                            autoComplete="name"
                            required
                            value={fullName}
                            onChange={(e) => setFullName(e.target.value)}
                            placeholder="Ex. Aminata Diallo"
                            className={`${inputClass} pr-11`}
                          />
                          <ValidCheckStamp visible={nameValid} />
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="auth-signup-phone"
                          className="mb-1.5 block text-[13px] font-extrabold text-[var(--nb-ink)]"
                        >
                          Numéro de téléphone
                        </label>
                        <div className="relative">
                          <input
                            id="auth-signup-phone"
                            name="phone"
                            type="tel"
                            autoComplete="tel"
                            required
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="+221 77 000 00 00"
                            className={`${inputClass} pr-11`}
                          />
                          <ValidCheckStamp visible={phoneValid} />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor="auth-signup-level"
                            className="mb-1.5 block text-[13px] font-extrabold text-[var(--nb-ink)]"
                          >
                            Niveau d'études
                          </label>
                          <select
                            id="auth-signup-level"
                            name="studyLevel"
                            value={studyLevel}
                            onChange={(e) => setStudyLevel(e.target.value)}
                            className={`${inputClass} cursor-pointer`}
                          >
                            {SENEGAL_STUDY_LEVELS.map((lvl) => (
                              <option key={lvl} value={lvl}>
                                {lvl}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="auth-signup-university"
                            className="mb-1.5 block text-[13px] font-extrabold text-[var(--nb-ink)]"
                          >
                            Université
                          </label>
                          <select
                            id="auth-signup-university"
                            name="university"
                            value={university}
                            onChange={(e) => setUniversity(e.target.value)}
                            className={`${inputClass} cursor-pointer`}
                          >
                            {SENEGAL_UNIVERSITIES.map((univ) => (
                              <option key={univ} value={univ}>
                                {univ}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setSignupDirection(-1);
                            setSignupStep(1);
                            setErrorMessage(null);
                          }}
                          aria-label="Revenir à l'étape précédente"
                          className="nb-btn-secondary !min-w-[50px] !px-3.5"
                        >
                          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="submit"
                          disabled={isLoading}
                          className="group/cta nb-btn-lime flex-1 justify-between"
                        >
                          <span>
                            {isLoading
                              ? "Création en cours…"
                              : "Créer mon accès studio"}
                          </span>
                          {isLoading ? (
                            <Loader2
                              className="h-4 w-4 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <KineticArrow />
                          )}
                        </button>
                      </div>
                    </motion.form>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* MODE: MAGIC LINK */}
            {mode === "magic" && (
              <div className="mt-6">
                {magicLinkSent ? (
                  <div className="rounded-[14px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-lavender)] p-5 text-center">
                    <CheckCircle2
                      className="mx-auto h-9 w-9 text-[var(--nb-violet)] dark:text-[#D9FB52]"
                      aria-hidden="true"
                    />
                    <h2 className="nb-heading mt-3 text-[17px] text-[var(--nb-ink)]">
                      Lien envoyé dans votre boîte mail
                    </h2>
                    <p className="mt-1.5 text-[13.5px] font-medium leading-relaxed text-[var(--nb-ink-muted)]">
                      Cliquez sur le lien reçu à{" "}
                      <strong className="font-extrabold text-[var(--nb-ink)]">
                        {email.trim()}
                      </strong>{" "}
                      pour entrer instantanément dans DawJang.
                    </p>
                    <button
                      type="button"
                      onClick={() => setMagicLinkSent(false)}
                      className="mt-4 text-[13px] font-extrabold text-[var(--nb-violet)] underline-offset-2 hover:underline cursor-pointer dark:text-[#D9FB52]"
                    >
                      Utiliser une autre adresse
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={handleSendMagicLink}
                    className="space-y-4"
                    noValidate
                  >
                    <div>
                      <label
                        htmlFor="auth-magic-email"
                        className="mb-1.5 block text-[13px] font-extrabold text-[var(--nb-ink)]"
                      >
                        Adresse e-mail
                      </label>
                      <div className="relative">
                        <input
                          id="auth-magic-email"
                          name="magicEmail"
                          type="email"
                          autoComplete="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="prenom.nom@etudiant.sn"
                          className={`${inputClass} pr-11`}
                        />
                        <ValidCheckStamp visible={emailValid} />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="group/cta nb-btn-lime w-full justify-between"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Wand2 className="h-4 w-4" aria-hidden="true" />
                        <span>Envoyer mon lien magique</span>
                      </span>
                      {isLoading ? (
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <KineticArrow />
                      )}
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* MODE: RESET PASSWORD */}
            {mode === "reset" && (
              <div className="mt-6">
                {resetEmailSent ? (
                  <div className="rounded-[14px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-lavender)] p-5 text-center">
                    <Mail
                      className="mx-auto h-9 w-9 text-[var(--nb-coral)]"
                      aria-hidden="true"
                    />
                    <h2 className="nb-heading mt-3 text-[17px] text-[var(--nb-ink)]">
                      Instructions de récupération envoyées
                    </h2>
                    <p className="mt-1.5 text-[13.5px] font-medium leading-relaxed text-[var(--nb-ink-muted)]">
                      Vérifiez{" "}
                      <strong className="font-extrabold text-[var(--nb-ink)]">
                        {email.trim()}
                      </strong>{" "}
                      pour définir un nouveau mot de passe.
                    </p>
                  </div>
                ) : (
                  <form
                    onSubmit={handleResetPassword}
                    className="space-y-4"
                    noValidate
                  >
                    <div>
                      <label
                        htmlFor="auth-reset-email"
                        className="mb-1.5 block text-[13px] font-extrabold text-[var(--nb-ink)]"
                      >
                        Adresse e-mail du compte
                      </label>
                      <div className="relative">
                        <input
                          id="auth-reset-email"
                          name="resetEmail"
                          type="email"
                          autoComplete="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="prenom.nom@etudiant.sn"
                          className={`${inputClass} pr-11`}
                        />
                        <ValidCheckStamp visible={emailValid} />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="group/cta nb-btn-plum w-full justify-between"
                    >
                      <span className="inline-flex items-center gap-2">
                        <KeyRound className="h-4 w-4" aria-hidden="true" />
                        <span>Envoyer le lien de récupération</span>
                      </span>
                      {isLoading ? (
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <KineticArrow />
                      )}
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Quiet Support Link */}
            <div className="mt-6 border-t-[1.5px] border-[var(--nb-border-soft)] pt-4 text-center text-[12.5px] font-semibold text-[var(--nb-ink-muted)]">
              Besoin d'aide ?{" "}
              <a
                href="mailto:dawjang608@gmail.com"
                className="font-extrabold text-[var(--nb-ink)] underline-offset-2 hover:underline"
              >
                dawjang608@gmail.com
              </a>
            </div>
          </div>
        </motion.section>
      </main>
    </div>
  );
}
