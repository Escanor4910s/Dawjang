# DawJang — Export Complet (Landing, Tarifs & Auth)

## `src/styles/landing.css`

```css
/* DawJang Post-Brutalist Editorial Design System (v5)
 * Refined color-blocked architecture inspired by modern creative studio craft:
 * Warm ivory & lavender mist canvases, deep velvet plum contrast bands,
 * electric coral & acid lime accents, crisp 1.5px hairlines + colored offset backplates.
 * Zero heavy harsh borders, mobile-first ergonomics, full light & dark mode harmony.
 */

.dj-landing {
  --nb-canvas: #FAF6EC;
  --nb-lavender: #F1EDFF;
  --nb-surface: #FFFFFF;
  --nb-surface-alt: #F1ECE0;
  --nb-plum: #1B1429;
  --nb-plum-surface: #261D38;
  --nb-plum-ink: #FAF6EC;
  --nb-plum-muted: #BEB4D2;
  --nb-ink: #17131F;
  --nb-ink-muted: #564F64;
  --nb-border: #1B1429;
  --nb-border-soft: rgba(27, 20, 41, 0.14);
  --nb-violet: #6D4AFF;
  --nb-violet-bright: #8262FF;
  --nb-violet-soft: #CFC2FF;
  --nb-violet-on: #FFFFFF;
  --nb-lime: #D9FB52;
  --nb-lime-on: #17131F;
  --nb-coral: #F2644E;
  --nb-coral-soft: #FFB5A6;
  --nb-coral-on: #17131F;
  --nb-sky: #8BB4FF;
  --nb-saffron: #FDE957;
  --nb-orange: #F2644E;
  --nb-orange-on: #17131F;
  --nb-success-bg: #DCFCE7;
  --nb-success-ink: #14532D;
  --nb-danger-bg: #FEE2E2;
  --nb-danger-ink: #7F1D1D;
  --nb-shadow: 4px 4px 0px var(--nb-border);
  --nb-shadow-lg: 6px 6px 0px var(--nb-border);
  --nb-shadow-sm: 3px 3px 0px var(--nb-border);
  --nb-ease: cubic-bezier(0.22, 1, 0.36, 1);

  position: relative;
  min-height: 100dvh;
  background-color: var(--nb-canvas);
  color: var(--nb-ink);
  font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
  overflow-x: clip;
  isolation: isolate;
}

.dark .dj-landing {
  --nb-canvas: #120E1B;
  --nb-lavender: #191326;
  --nb-surface: #1D172C;
  --nb-surface-alt: #271F3A;
  --nb-plum: #0D0915;
  --nb-plum-surface: #181226;
  --nb-plum-ink: #F7F4EC;
  --nb-plum-muted: #B8AECB;
  --nb-ink: #F7F4EC;
  --nb-ink-muted: #BDB4CE;
  --nb-border: rgba(247, 244, 236, 0.72);
  --nb-border-soft: rgba(247, 244, 236, 0.14);
  --nb-violet: #8566FF;
  --nb-violet-bright: #9D85FF;
  --nb-violet-soft: #3B2D63;
  --nb-violet-on: #FFFFFF;
  --nb-lime: #D9FB52;
  --nb-lime-on: #14101D;
  --nb-coral: #FF755F;
  --nb-coral-soft: #4F2524;
  --nb-coral-on: #14101D;
  --nb-sky: #6E9BFF;
  --nb-saffron: #FDE957;
  --nb-orange: #FF755F;
  --nb-orange-on: #14101D;
  --nb-success-bg: #112C1E;
  --nb-success-ink: #86EFAC;
  --nb-danger-bg: #361518;
  --nb-danger-ink: #FCA5A5;
  --nb-shadow: 4px 4px 0px var(--nb-violet);
  --nb-shadow-lg: 6px 6px 0px var(--nb-lime);
  --nb-shadow-sm: 3px 3px 0px var(--nb-violet);
}

/* Expressive Editorial Display Typography */
.nb-display {
  font-family: 'Archivo', 'Plus Jakarta Sans', sans-serif;
  font-weight: 900;
  letter-spacing: -0.04em;
  line-height: 0.96;
  text-wrap: balance;
}

.nb-heading {
  font-family: 'Archivo', 'Plus Jakarta Sans', sans-serif;
  font-weight: 800;
  letter-spacing: -0.024em;
  line-height: 1.12;
  text-wrap: balance;
}

.nb-mono {
  font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;
  font-variant-numeric: tabular-nums;
}

/* Accessible WCAG AA Focus Rings */
.dj-landing :where(a, button, input, select):focus-visible {
  outline: 2.5px solid var(--nb-violet);
  outline-offset: 2px;
}

.dark .dj-landing :where(a, button, input, select):focus-visible {
  outline-color: var(--nb-lime);
}

/* Refined Post-Brutalist Cards (crisp 1.5px borders + soft tactile offset) */
.nb-box {
  border: 1.5px solid var(--nb-border);
  border-radius: 14px;
  background-color: var(--nb-surface);
  box-shadow: 4px 4px 0px var(--nb-border);
  transition: transform 0.24s var(--nb-ease), box-shadow 0.24s var(--nb-ease);
}

.dark .nb-box {
  box-shadow: 4px 4px 0px var(--nb-violet);
}

.nb-box-interactive {
  border: 1.5px solid var(--nb-border);
  border-radius: 14px;
  background-color: var(--nb-surface);
  box-shadow: 4px 4px 0px var(--nb-border);
  transition:
    transform 0.24s var(--nb-ease),
    box-shadow 0.24s var(--nb-ease),
    background-color 0.2s ease;
}

.dark .nb-box-interactive {
  box-shadow: 4px 4px 0px var(--nb-violet);
}

.nb-box-interactive:hover {
  transform: translate(-3px, -3px);
  box-shadow: 7px 7px 0px var(--nb-border);
}

.dark .nb-box-interactive:hover {
  box-shadow: 7px 7px 0px var(--nb-lime);
}

/* Tactile Press Buttons (Refined rounded-10 studio feel, zero clunky blocks) */
.nb-btn-primary,
.nb-btn-secondary,
.nb-btn-lime,
.nb-btn-plum {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 48px;
  padding: 0 24px;
  border: 1.5px solid var(--nb-border);
  border-radius: 10px;
  font-family: 'Archivo', 'Plus Jakarta Sans', sans-serif;
  font-size: 14.5px;
  font-weight: 800;
  letter-spacing: -0.005em;
  white-space: nowrap;
  flex-shrink: 0;
  text-decoration: none;
  cursor: pointer;
  overflow: hidden;
  box-shadow: 3px 3px 0px var(--nb-border);
  transition:
    transform 0.18s var(--nb-ease),
    box-shadow 0.18s var(--nb-ease),
    background-color 0.18s ease,
    color 0.18s ease;
}

.nb-btn-sm {
  min-height: 40px;
  padding: 0 16px;
  font-size: 13px;
  border-radius: 8px;
  box-shadow: 2.5px 2.5px 0px var(--nb-border);
}

.nb-btn-primary {
  background-color: var(--nb-violet);
  color: var(--nb-violet-on);
}

.nb-btn-primary:hover {
  background-color: var(--nb-violet-bright);
  transform: translate(-2px, -2px);
  box-shadow: 5px 5px 0px var(--nb-border);
}

.dark .nb-btn-primary:hover {
  box-shadow: 5px 5px 0px var(--nb-lime);
}

.nb-btn-secondary {
  background-color: var(--nb-surface);
  color: var(--nb-ink);
}

.nb-btn-secondary:hover {
  background-color: var(--nb-lime);
  color: var(--nb-lime-on);
  transform: translate(-2px, -2px);
  box-shadow: 5px 5px 0px var(--nb-border);
}

.nb-btn-lime {
  background-color: var(--nb-lime);
  color: var(--nb-lime-on);
  border-color: #1B1429;
  box-shadow: 4px 4px 0px #1B1429;
}

.nb-btn-lime:hover {
  background-color: #E3FF6E;
  transform: translate(-3px, -3px);
  box-shadow: 7px 7px 0px #1B1429;
}

.nb-btn-plum {
  background-color: #140E21;
  color: #FAF6EC;
  border-color: #140E21;
  box-shadow: 4px 4px 0px var(--nb-coral);
}

.dark .nb-btn-plum {
  background-color: #0D0915;
  border-color: rgba(247, 244, 236, 0.72);
  box-shadow: 4px 4px 0px var(--nb-lime);
}

.nb-btn-plum:hover {
  background-color: #140E21;
  color: var(--nb-lime);
  border-color: var(--nb-lime);
  transform: translate(-3px, -3px);
  box-shadow: 7px 7px 0px var(--nb-coral);
}

.dark .nb-btn-plum:hover {
  background-color: #0D0915;
  color: var(--nb-lime);
  border-color: var(--nb-lime);
  box-shadow: 7px 7px 0px var(--nb-lime);
}

.nb-btn-primary:active,
.nb-btn-secondary:active,
.nb-btn-lime:active,
.nb-btn-plum:active {
  transform: translate(2px, 2px);
  box-shadow: 0px 0px 0px var(--nb-border);
}

/* Clean Top-Bar Navigation Links */
.nb-nav-link {
  position: relative;
  display: inline-flex;
  align-items: center;
  height: 40px;
  font-family: 'Archivo', 'Plus Jakarta Sans', sans-serif;
  font-size: 13.5px;
  font-weight: 700;
  color: inherit;
  text-decoration: none;
  white-space: nowrap;
  flex-shrink: 0;
  transition: color 0.16s ease, opacity 0.16s ease;
}

.nb-nav-link::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  bottom: 7px;
  height: 2px;
  background-color: var(--nb-lime);
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 0.24s var(--nb-ease);
}

.nb-nav-link:hover::after {
  transform: scaleX(1);
}

.nb-nav-link-light::after {
  background-color: var(--nb-lime);
}

/* Hero Readability Cushion (featherlight center halo, zero backdrop-filter over WebGL!) */
.nb-hero-scrim {
  background: radial-gradient(
    ellipse 62% 48% at 50% 50%,
    rgba(241, 237, 255, 0.58) 0%,
    rgba(241, 237, 255, 0.24) 48%,
    rgba(241, 237, 255, 0) 78%
  );
}

.dark .nb-hero-scrim {
  background: radial-gradient(
    ellipse 62% 48% at 50% 50%,
    rgba(19, 13, 32, 0.62) 0%,
    rgba(19, 13, 32, 0.26) 48%,
    rgba(19, 13, 32, 0) 78%
  );
}

.nb-plum-scrim {
  background: linear-gradient(
    105deg,
    rgba(27, 20, 41, 0.88) 0%,
    rgba(27, 20, 41, 0.56) 46%,
    rgba(27, 20, 41, 0.12) 78%,
    rgba(27, 20, 41, 0) 100%
  );
}

/* Social Square Buttons */
.nb-social-square {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border: 1.5px solid var(--nb-border);
  border-radius: 10px;
  background-color: var(--nb-surface);
  color: var(--nb-ink);
  box-shadow: 3px 3px 0px var(--nb-border);
  transition:
    transform 0.18s var(--nb-ease),
    box-shadow 0.18s var(--nb-ease),
    background-color 0.18s ease,
    color 0.18s ease;
}

.dark .nb-social-square {
  box-shadow: 3px 3px 0px var(--nb-violet);
}

.nb-social-square:hover {
  background-color: var(--nb-lime);
  color: var(--nb-lime-on);
  transform: translate(-2px, -2px);
  box-shadow: 5px 5px 0px var(--nb-border);
}

.nb-social-square:active {
  transform: translate(2px, 2px);
  box-shadow: 0px 0px 0px var(--nb-border);
}

/* Crisp Architectural Band Dividers */
.nb-band-rule {
  border-top: 1.5px solid var(--nb-border);
}

@media (prefers-reduced-motion: reduce) {
  .nb-btn-primary,
  .nb-btn-secondary,
  .nb-btn-lime,
  .nb-btn-plum,
  .nb-box,
  .nb-box-interactive,
  .nb-social-square {
    transition: none !important;
  }
}

```

## `src/pages/Landing.tsx`

```tsx
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Mail,
  Menu,
  Phone,
  X,
} from "lucide-react";
import "@/styles/landing.css";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useTheme } from "@/components/ThemeProvider";
import {
  DawJangDragonIcon,
  DawJangWordmark,
} from "@/components/landing/HippocampusLogo";
import { EditorialHeroSection } from "@/components/landing/EditorialHeroSection";
import {
  DesktopCursorReticle,
  KineticEditorialCard,
  MOTION_EASE,
  MagneticRollingButton,
  MaskedLineReveal,
  ScrollAsterisk,
  ScrollHandoffBridge,
  ScrollProgressRibbon,
  SectionStageTransition,
  VelocityMarqueeRibbon,
} from "@/components/landing/LandingMotionPrimitives";
import { NeoModulesCarousel } from "@/components/landing/NeoModulesCarousel";
import {
  SupportContactModal,
  type SupportChannelFocus,
} from "@/components/landing/SupportContactModal";
import { TestimonialsSunflowerDeck } from "@/components/landing/TestimonialsSunflowerDeck";

const MARQUEE_ITEMS = [
  "7 FORMATS FACULTÉ",
  "CALIBRAGE ANNALES",
  "RÉPÉTITION FSRS-6",
  "EXAMENS BLANCS CHRONO",
  "ZÉRO RELECTURE PASSIVE",
  "CONÇU POUR LA MÉDECINE",
];

const SYSTEM_TILES = [
  {
    num: "01",
    title: "1 400+ étudiants actifs",
    detail: "De la première année jusqu'au concours d'Internat.",
    surfaceClass: "bg-[#261D38] text-[#FAF6EC]",
    mutedClass: "text-[#BEB4D2]",
    numClass: "text-[#D9FB52]",
    backplate: "#D9FB52",
    restRotate: -1.4,
  },
  {
    num: "02",
    title: "7 formats docimologiques",
    detail: "Élection, Censure, Groupage, Association et Cas cliniques.",
    surfaceClass: "bg-[#D9FB52] text-[#17131F]",
    mutedClass: "text-[#17131F]/80",
    numClass: "text-[#17131F]",
    backplate: "#6D4AFF",
    restRotate: 1.3,
  },
  {
    num: "03",
    title: "4,9 / 5 de satisfaction",
    detail: "Évalué par les promotions de Dakar, Saint-Louis, Rabat et Lyon.",
    surfaceClass: "bg-[#F2644E] text-[#FAF6EC]",
    mutedClass: "text-[#FAF6EC]/85",
    numClass: "text-[#17131F]",
    backplate: "#D9FB52",
    restRotate: 1.1,
  },
  {
    num: "04",
    title: "Calibré en 60 secondes",
    detail: "Importez polycopié + annales, lancez une série à votre niveau.",
    surfaceClass: "bg-[#261D38] text-[#FAF6EC]",
    mutedClass: "text-[#BEB4D2]",
    numClass: "text-[#F2644E]",
    backplate: "#F2644E",
    restRotate: -1.2,
  },
];

const FACULTIES = ["FMPO UCAD", "UFR 2S SAINT-LOUIS", "FMP RABAT", "LYON EST"];

const Landing: React.FC = () => {
  const { resolvedMode } = useTheme();
  const isDark = resolvedMode === "dark";
  const reduced = useReducedMotion();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [contactChannel, setContactChannel] = useState<SupportChannelFocus>("all");

  const openSupportModal = (channel: SupportChannelFocus) => {
    setContactChannel(channel);
    setContactOpen(true);
  };

  const [newsletterEmail, setNewsletterEmail] = useState("");
  const [newsletterError, setNewsletterError] = useState<string | null>(null);
  const [newsletterSubscribed, setNewsletterSubscribed] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileMenuOpen]);

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    }
  };

  const handleNewsletterSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleaned = newsletterEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      setNewsletterError("Entrez une adresse e-mail valide (ex. prenom@ucad.edu.sn).");
      return;
    }
    setNewsletterError(null);
    setNewsletterSubscribed(true);
    try {
      window.localStorage.setItem("dawjang_newsletter_email", cleaned);
    } catch {
      // Storage unavailable
    }
  };

  return (
    <div className="dj-landing">
      <DesktopCursorReticle />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:bg-[var(--nb-lime)] focus:text-[#17131F] focus:border-[1.5px] focus:border-[var(--nb-border)] focus:font-bold"
      >
        Aller au contenu principal
      </a>

      {/* ================================================================
          STICKY VELVET PLUM HEADER (Refined Post-Brutalist Bar + Lime CTA)
          ================================================================ */}
      <header className="sticky top-0 z-50 border-b-[1.5px] border-white/12 bg-[var(--nb-plum)] text-[var(--nb-plum-ink)]">
        <div className="mx-auto max-w-[1220px] h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          {/* Zone 1 — Locked DawJang Brand Signature (no border/box around dragon) */}
          <Link
            to="/"
            onClick={() => window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" })}
            aria-label="DawJang — Retour en haut de page"
            className="inline-flex items-center gap-2 shrink-0 group text-[#FAF6EC]"
          >
            <DawJangDragonIcon className="h-9 w-9 shrink-0 text-[#FAF6EC] transition-transform duration-300 ease-out group-hover:-rotate-6" />
            <DawJangWordmark
              size="md"
              className="text-[#FAF6EC] [&_span]:text-[#FAF6EC]"
            />
          </Link>

          {/* Zone 2 — 4 Clean Single-Line Navigation Links */}
          <nav
            aria-label="Navigation principale"
            className="hidden lg:flex items-center gap-8"
          >
            <button
              type="button"
              onClick={() => scrollToSection("modules")}
              className="nb-nav-link nb-nav-link-light cursor-pointer"
            >
              Outils
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("methode")}
              className="nb-nav-link nb-nav-link-light cursor-pointer"
            >
              Méthode
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("etudiants")}
              className="nb-nav-link nb-nav-link-light cursor-pointer"
            >
              Retours
            </button>
            <Link to="/tarifs" className="nb-nav-link nb-nav-link-light">
              Tarifs
            </Link>
          </nav>

          {/* Zone 3 — Theme Toggle + Single Lime CTA + Mobile Trigger */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="[&_button]:text-[#FAF6EC] [&_button:hover]:bg-white/10">
              <ThemeToggle />
            </div>

            <div className="hidden sm:inline-flex">
              <MagneticRollingButton
                to="/dashboard"
                label="Ouvrir le studio"
                size="sm"
                variant="lime"
                icon={<ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />}
              />
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? "Fermer le menu" : "Ouvrir le menu"}
              aria-expanded={mobileMenuOpen}
              className="lg:hidden h-10 w-10 rounded-[10px] border-[1.5px] border-white/25 bg-white/10 text-[#FAF6EC] inline-flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        <ScrollProgressRibbon />
      </header>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -14 }}
            transition={{ duration: 0.24, ease: MOTION_EASE }}
            className="fixed inset-x-0 top-16 bottom-0 z-40 lg:hidden bg-[var(--nb-plum)] text-[#FAF6EC] border-t border-white/12 overflow-y-auto"
          >
            <nav
              aria-label="Menu mobile"
              className="mx-auto max-w-[600px] px-5 py-7 flex flex-col gap-3"
            >
              {[
                { label: "Les 6 piliers du studio", id: "modules" },
                { label: "Système d'étude DawJang", id: "methode" },
                { label: "Retours d'étudiants", id: "etudiants" },
              ].map((item, idx) => (
                <motion.button
                  key={item.id}
                  type="button"
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.04 * idx, duration: 0.25, ease: MOTION_EASE }}
                  onClick={() => scrollToSection(item.id)}
                  className="w-full min-h-[54px] px-4 rounded-[12px] border-[1.5px] border-white/15 bg-[#261D38] flex items-center justify-between text-left font-bold text-[16px] text-[#FAF6EC] cursor-pointer hover:border-[#D9FB52]"
                >
                  <span>{item.label}</span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#D9FB52]" aria-hidden="true" />
                </motion.button>
              ))}

              <Link
                to="/tarifs"
                onClick={() => setMobileMenuOpen(false)}
                className="w-full min-h-[54px] px-4 rounded-[12px] border-[1.5px] border-white/15 bg-[#261D38] flex items-center justify-between font-bold text-[16px] text-[#FAF6EC]"
              >
                <span>Tarifs</span>
                <ArrowUpRight className="h-4 w-4 shrink-0 text-[#D9FB52]" aria-hidden="true" />
              </Link>

              <div className="pt-4 mt-2 border-t border-white/12 flex flex-col gap-3">
                <Link
                  to="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="nb-btn-lime w-full justify-center"
                >
                  Ouvrir le studio gratuitement
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/auth"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full min-h-[48px] px-5 rounded-[10px] border-[1.5px] border-white/25 text-[#FAF6EC] font-bold text-[14.5px] inline-flex items-center justify-center"
                >
                  Se connecter
                </Link>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>

      <main id="main-content">
        {/* ================================================================
            SECTION 1 — KINETIC EDITORIAL HERO (3D Astrolabe + Study Cycle Dial)
            ================================================================ */}
        <EditorialHeroSection
          isDark={isDark}
          onScrollToModules={() => scrollToSection("modules")}
        />

        {/* ================================================================
            SCROLL-VELOCITY ACID LIME MARQUEE RIBBON
            ================================================================ */}
        <VelocityMarqueeRibbon items={MARQUEE_ITEMS} variant="lime" />

        {/* ================================================================
            SECTION 2 — KINETIC 6-CHAMBER BARILLET & REAL STUDIO TOOLS
            ================================================================ */}
        <NeoModulesCarousel />

        {/* ================================================================
            SECTION 3 — DEEP VELVET PLUM SYSTEM BAND (Canted 2x2 Bento)
            ================================================================ */}
        <section
          id="methode"
          aria-label="Système d'étude DawJang"
          className="relative bg-[var(--nb-plum)] text-[#FAF6EC] overflow-x-clip border-y-[1.5px] border-[var(--nb-border)]"
        >
          {/* Cross-Section Handoff Architectural Marker peeking up into Modules */}
          <div className="mx-auto max-w-[1220px] px-4 sm:px-6 lg:px-8 pt-6">
            <ScrollHandoffBridge
              startY={-88}
              startRotate={-3.5}
              startScale={0.92}
              className="flex justify-center sm:justify-start"
            >
              <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-[8px] border-[1.5px] border-[#1B1429] bg-[#D9FB52] text-[#17131F] shadow-[3px_3px_0px_#6D4AFF]">
                <span className="nb-mono text-[11px] font-extrabold tracking-[0.06em]">
                  02
                </span>
                <span aria-hidden="true" className="h-3 w-[1.5px] bg-[#17131F]/40" />
                <span className="text-[12px] font-extrabold tracking-tight">
                  Système d&apos;étude DawJang
                </span>
              </div>
            </ScrollHandoffBridge>
          </div>

          <SectionStageTransition
            accentWipe="var(--nb-lime)"
            className="mx-auto max-w-[1220px] px-4 sm:px-6 lg:px-8 pt-6 pb-16 sm:pb-24"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              {/* Left Editorial Statement */}
              <div className="lg:col-span-5 space-y-5">
                <h2 className="nb-display text-[34px] sm:text-[46px] text-[#FAF6EC]">
                  <MaskedLineReveal inView>Un programme dense ? Oui.</MaskedLineReveal>
                  <MaskedLineReveal inView delay={0.08}>
                    Réviser à l&apos;aveugle ?{" "}
                    <span className="text-[#D9FB52]">Jamais.</span>
                  </MaskedLineReveal>
                </h2>
                <p className="text-[15.5px] leading-[1.65] text-[#BEB4D2]">
                  Chaque session associe vos polycopiés officiels, les exigences
                  docimologiques de votre faculté et la courbe de rétention FSRS-6
                  pour concentrer vos heures sur les points décisifs.
                </p>

                <div className="pt-3 border-t border-white/15">
                  <div className="text-[12px] font-semibold text-[#BEB4D2] mb-2">
                    Facultés représentées
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 nb-heading text-[13.5px] text-[#FAF6EC]">
                    {FACULTIES.map((fac, idx) => (
                      <React.Fragment key={fac}>
                        <span>{fac}</span>
                        {idx < FACULTIES.length - 1 && (
                          <span aria-hidden="true" className="text-[#F2644E]">
                            /
                          </span>
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right 2x2 Canted Kinetic Bento Cards */}
              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
                {SYSTEM_TILES.map((tile, idx) => (
                  <KineticEditorialCard
                    key={tile.num}
                    backplateColor={tile.backplate}
                    restRotate={tile.restRotate}
                    delay={idx * 0.07}
                    className={`${tile.surfaceClass} p-6 flex flex-col justify-between gap-5 border-white/20`}
                  >
                    <span
                      className={`nb-mono text-[18px] font-extrabold tabular-nums ${tile.numClass}`}
                    >
                      {tile.num}
                    </span>
                    <div className="space-y-1.5">
                      <h3 className="nb-heading text-[20px] leading-snug">
                        {tile.title}
                      </h3>
                      <p className={`text-[13.5px] leading-[1.55] ${tile.mutedClass}`}>
                        {tile.detail}
                      </p>
                    </div>
                  </KineticEditorialCard>
                ))}
              </div>
            </div>
          </SectionStageTransition>
        </section>

        {/* ================================================================
            SECTION 5 — SUNFLOWER ORBITAL WHEEL & 3D FAN TESTIMONIALS
            ================================================================ */}
        <TestimonialsSunflowerDeck />

        {/* ================================================================
            SECTION 6 — ELECTRIC CORAL GRAND CLOSING CTA BAND
            ================================================================ */}
        <section
          aria-label="Commencer sur DawJang"
          className="relative bg-[var(--nb-coral)] text-[#17131F] border-t-[1.5px] border-[var(--nb-border)] overflow-x-clip"
        >
          {/* Cross-Section Handoff Architectural Marker peeking up into Testimonials */}
          <div className="mx-auto max-w-[1220px] px-4 sm:px-6 lg:px-8 pt-6">
            <ScrollHandoffBridge
              startY={-88}
              startRotate={3.5}
              startScale={0.92}
              className="flex justify-center sm:justify-end"
            >
              <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-[8px] border-[1.5px] border-[#17131F] bg-[#140E21] text-[#D9FB52] shadow-[3px_3px_0px_#17131F]">
                <span className="nb-mono text-[11px] font-extrabold tracking-[0.06em]">
                  04
                </span>
                <span aria-hidden="true" className="h-3 w-[1.5px] bg-[#FAF6EC]/35" />
                <span className="text-[12px] font-extrabold tracking-tight text-[#FAF6EC]">
                  Prêt pour le prochain partiel
                </span>
              </div>
            </ScrollHandoffBridge>
          </div>

          <SectionStageTransition className="mx-auto max-w-[1220px] px-4 sm:px-6 lg:px-8 pt-6 pb-16 sm:pb-24">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-10">
              <div className="max-w-2xl space-y-5">
                <h2 className="nb-display text-[36px] sm:text-[56px] lg:text-[64px] text-[#17131F]">
                  <MaskedLineReveal inView>Préparez votre examen</MaskedLineReveal>
                  <MaskedLineReveal inView delay={0.08}>
                    dès ce soir.
                  </MaskedLineReveal>
                </h2>
                <p className="text-[16px] sm:text-[17.5px] leading-[1.6] text-[#17131F]/85 font-medium max-w-xl">
                  Créez votre compte étudiant gratuitement, déposez votre premier
                  chapitre et lancez une série calibrée en moins d&apos;une minute.
                </p>

                <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
                  <MagneticRollingButton
                    to="/auth"
                    label="Créer un compte gratuit"
                    variant="plum"
                    className="w-full sm:w-auto"
                    icon={<ArrowUpRight className="h-4 w-4" aria-hidden="true" />}
                  />
                  <MagneticRollingButton
                    to="/tarifs"
                    label="Voir les tarifs"
                    variant="lime"
                    className="w-full sm:w-auto"
                    icon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
                  />
                </div>
              </div>

              {/* Oversized Scroll-Scrubbed 8-Spoke Asterisk */}
              <div className="hidden lg:flex items-center justify-center pr-6">
                <ScrollAsterisk
                  spokes={8}
                  speed={-1.2}
                  className="h-40 w-40 xl:h-48 xl:w-48 text-[#17131F]"
                />
              </div>
            </div>
          </SectionStageTransition>
        </section>

        {/* ================================================================
            SECTION 7 — VALIDATED NEWSLETTER & SOCIALS STRIP
            ================================================================ */}
        <section
          aria-label="Lettre d'information et réseaux sociaux"
          className="nb-band-rule bg-[var(--nb-surface)]"
        >
          <div className="mx-auto max-w-[1220px] px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <div className="max-w-md space-y-1.5">
                <h3 className="nb-heading text-[20px] sm:text-[22px] text-[var(--nb-ink)]">
                  Restez informé des nouveaux formats
                </h3>
                <p className="text-[14px] text-[var(--nb-ink-muted)] leading-relaxed">
                  Mises à jour du Constructeur QCM, calibrages d&apos;annales et
                  méthodes de révision — sans spam.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-start gap-4 flex-1 lg:justify-end">
                <form
                  onSubmit={handleNewsletterSubmit}
                  noValidate
                  className="w-full sm:max-w-[440px]"
                >
                  <label htmlFor="landing-newsletter-email" className="sr-only">
                    Adresse e-mail étudiante
                  </label>
                  <div className="flex flex-col sm:flex-row rounded-[12px] overflow-hidden border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] shadow-[4px_4px_0px_var(--nb-border)] dark:shadow-[4px_4px_0px_var(--nb-lime)]">
                    <input
                      id="landing-newsletter-email"
                      type="email"
                      value={newsletterEmail}
                      onChange={(e) => {
                        setNewsletterEmail(e.target.value);
                        if (newsletterError) setNewsletterError(null);
                      }}
                      placeholder="prenom@faculte-medecine.edu"
                      aria-invalid={Boolean(newsletterError)}
                      aria-describedby={
                        newsletterError ? "landing-newsletter-feedback" : undefined
                      }
                      className="flex-1 min-h-[48px] px-4 bg-transparent text-[14.5px] text-[var(--nb-ink)] placeholder:text-[var(--nb-ink-muted)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="min-h-[48px] px-5 border-t-[1.5px] sm:border-t-0 sm:border-l-[1.5px] border-[var(--nb-border)] bg-[var(--nb-plum)] text-[#FAF6EC] nb-heading text-[13.5px] inline-flex items-center justify-center gap-2 hover:bg-[var(--nb-violet)] transition-colors cursor-pointer shrink-0"
                    >
                      {newsletterSubscribed ? "Inscrit" : "S'inscrire"}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {newsletterError && (
                    <p
                      id="landing-newsletter-feedback"
                      role="alert"
                      className="mt-2 text-[12.5px] font-semibold text-[#B91C1C] dark:text-[#FCA5A5]"
                    >
                      {newsletterError}
                    </p>
                  )}

                  {newsletterSubscribed && !newsletterError && (
                    <p
                      role="status"
                      className="mt-2 text-[12.5px] font-semibold text-[var(--nb-success-ink)]"
                    >
                      Adresse enregistrée. Vous recevrez nos prochaines sorties
                      studio.
                    </p>
                  )}
                </form>

                {/* Crisp Rounded Social Links */}
                <div className="flex items-center gap-2.5 shrink-0">
                  <a
                    href="https://wa.me/221768219139"
                    target="_blank"
                    rel="noreferrer"
                    aria-label="Contacter DawJang sur WhatsApp"
                    className="nb-social-square"
                  >
                    <svg
                      className="h-[19px] w-[19px]"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M12.031 2C6.506 2 2.012 6.494 2.012 12.019c0 1.766.461 3.49 1.337 5.008L2 22l5.108-1.34a9.97 9.97 0 0 0 4.923 1.298h.004c5.523 0 10.017-4.494 10.017-10.02C22.052 6.494 17.556 2 12.031 2zm0 18.268h-.003a8.31 8.31 0 0 1-4.234-1.158l-.304-.18-3.031.795.809-2.956-.198-.315a8.273 8.273 0 0 1-1.272-4.435c0-4.581 3.729-8.31 8.315-8.31 2.22 0 4.307.865 5.875 2.435a8.26 8.26 0 0 1 2.434 5.877c-.002 4.581-3.731 8.31-8.386 8.247zm4.557-6.224c-.25-.125-1.477-.729-1.706-.812-.229-.083-.396-.125-.562.125-.167.25-.645.812-.791.979-.146.167-.291.188-.541.063-.25-.125-1.055-.389-2.01-1.24-.743-.662-1.245-1.48-1.391-1.73-.146-.25-.016-.385.11-.51.112-.111.25-.291.375-.437.125-.146.167-.25.25-.416.083-.167.042-.312-.021-.437-.062-.125-.562-1.354-.77-1.854-.203-.487-.41-.421-.562-.429l-.479-.008c-.167 0-.437.062-.666.312-.229.25-.874.854-.874 2.083 0 1.229.895 2.416 1.02 2.583.125.167 1.762 2.69 4.268 3.772.596.257 1.061.411 1.424.526.598.19 1.143.163 1.573.099.48-.072 1.477-.604 1.686-1.187.208-.583.208-1.083.146-1.187-.063-.104-.229-.167-.479-.292z" />
                    </svg>
                  </a>
                  <button
                    type="button"
                    onClick={() => openSupportModal("email")}
                    aria-label="Écrire au support DawJang"
                    className="nb-social-square cursor-pointer"
                  >
                    <Mail className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openSupportModal("phone")}
                    aria-label="Appeler le support étudiant DawJang"
                    className="nb-social-square cursor-pointer"
                  >
                    <Phone className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* ================================================================
          QUIET DEEP VELVET PLUM FOOTER (Locked Brand + Real App Links)
          ================================================================ */}
      <footer className="bg-[var(--nb-plum)] text-[#FAF6EC] border-t-[1.5px] border-white/12">
        <div className="mx-auto max-w-[1220px] px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-white/12">
            <div className="md:col-span-4 space-y-3">
              <Link
                to="/"
                className="inline-flex items-center gap-2 text-[#FAF6EC]"
              >
                <DawJangDragonIcon className="h-9 w-9 shrink-0 text-[#FAF6EC]" />
                <DawJangWordmark
                  size="md"
                  className="text-[#FAF6EC] [&_span]:text-[#FAF6EC]"
                />
              </Link>
              <p className="text-[13.5px] leading-[1.6] text-[#BEB4D2] max-w-xs">
                Studio académique de préparation aux partiels, examens blancs et
                concours d&apos;internat en sciences de la santé.
              </p>
            </div>

            <div className="md:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-8">
              <div>
                <h4 className="nb-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[#D9FB52] mb-3.5">
                  Studio
                </h4>
                <ul className="space-y-2.5 text-[14px] font-semibold">
                  <li>
                    <Link
                      to="/qcm"
                      className="text-[#FAF6EC]/85 hover:text-[#D9FB52] transition-colors"
                    >
                      Constructeur QCM
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/examen-blanc"
                      className="text-[#FAF6EC]/85 hover:text-[#D9FB52] transition-colors"
                    >
                      Examen blanc
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/summaries"
                      className="text-[#FAF6EC]/85 hover:text-[#D9FB52] transition-colors"
                    >
                      Résumés actifs
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/smart-flashcards"
                      className="text-[#FAF6EC]/85 hover:text-[#D9FB52] transition-colors"
                    >
                      Smart Flashcards
                    </Link>
                  </li>
                </ul>
              </div>

              <div>
                <h4 className="nb-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[#D9FB52] mb-3.5">
                  Plateforme
                </h4>
                <ul className="space-y-2.5 text-[14px] font-semibold">
                  <li>
                    <Link
                      to="/tarifs"
                      className="text-[#FAF6EC]/85 hover:text-[#D9FB52] transition-colors"
                    >
                      Tarifs
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/install"
                      className="text-[#FAF6EC]/85 hover:text-[#D9FB52] transition-colors"
                    >
                      Installer l&apos;app
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/about"
                      className="text-[#FAF6EC]/85 hover:text-[#D9FB52] transition-colors"
                    >
                      À propos
                    </Link>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => openSupportModal("all")}
                      className="text-[#FAF6EC]/85 hover:text-[#D9FB52] transition-colors cursor-pointer"
                    >
                      Support étudiant
                    </button>
                  </li>
                </ul>
              </div>

              <div className="col-span-2 sm:col-span-1">
                <h4 className="nb-mono text-[11px] font-bold uppercase tracking-[0.08em] text-[#D9FB52] mb-3.5">
                  Légal
                </h4>
                <ul className="space-y-2.5 text-[14px] font-semibold">
                  <li>
                    <Link
                      to="/confidentialite"
                      className="text-[#FAF6EC]/85 hover:text-[#D9FB52] transition-colors"
                    >
                      Confidentialité
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/conditions"
                      className="text-[#FAF6EC]/85 hover:text-[#D9FB52] transition-colors"
                    >
                      Conditions d&apos;utilisation
                    </Link>
                  </li>
                  <li>
                    <Link
                      to="/refund"
                      className="text-[#FAF6EC]/85 hover:text-[#D9FB52] transition-colors"
                    >
                      Remboursement
                    </Link>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[12.5px] text-[#BEB4D2]">
            <p>© {new Date().getFullYear()} DawJang. Tous droits réservés.</p>
            <button
              type="button"
              onClick={() =>
                window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" })
              }
              className="text-[12.5px] font-bold text-[#FAF6EC] hover:text-[#D9FB52] transition-colors cursor-pointer text-left sm:text-right"
            >
              Haut de page ↑
            </button>
          </div>
        </div>
      </footer>

      {/* Support Étudiant Neon Modal */}
      <SupportContactModal
        open={contactOpen}
        onOpenChange={setContactOpen}
        focusChannel={contactChannel}
      />
    </div>
  );
};

export default Landing;

```

## `src/components/landing/HeroThreeField.tsx`

```tsx
import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

interface HeroThreeFieldProps {
  isDark: boolean;
  surface?: "lavender" | "plum";
  centered?: boolean;
}

// Pre-allocated math helpers at module scope (zero GC inside animation loop)
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

interface PrismSeed {
  nx: number; // -1..1 full frustum span
  ny: number; // -1..1 full frustum span
  z: number;
  vx: number;
  vy: number;
  phase: number;
  bobAmp: number;
  bobFreq: number;
  scale: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  kind: "violet" | "coral" | "lime" | "plum";
}

interface RibbonConfig {
  yBase: number;
  zBase: number;
  height: number;
  waveAmpY: number;
  waveAmpZ: number;
  twistAmp: number;
  freqX: number;
  speed: number;
  phase: number;
  tiltZ: number;
  colorLight: number;
  colorDark: number;
  metalness: number;
  roughness: number;
  clearcoat: number;
  opacity: number;
}

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2") || probe.getContext("webgl");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const BACKDROP_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Full-bleed edge-to-edge chromatic silk & architectural contour flow field.
 * Covers 100% of every corner and edge of the Hero with continuous domain-warped
 * currents, pointer-reactive gravitational ripple, and crisp anti-aliased contour lines.
 */
const BACKDROP_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uTime;
  uniform float uDark;
  uniform float uScroll;
  uniform vec2 uPointer;
  uniform vec2 uResolution;

  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.52;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += amp * vnoise(p);
      p = rot * p * 2.04 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    float aspect = max(uResolution.x / max(uResolution.y, 1.0), 0.5);
    vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);

    // Subtle pointer field warp across entire viewport
    vec2 ptr = uPointer * vec2(aspect * 0.42, 0.42);
    vec2 toPtr = p - ptr;
    float ptrDist = length(toPtr);
    float ptrSwirl = exp(-ptrDist * 2.6) * 0.22;
    p += vec2(-toPtr.y, toPtr.x) * ptrSwirl;

    // Continuous multi-directional fluid domain warping
    float t = uTime * 0.16;
    vec2 scrollShift = vec2(uScroll * 0.18, -uScroll * 0.34);

    vec2 q = vec2(
      fbm(p * 1.45 + scrollShift + vec2(t * 0.9, -t * 0.5)),
      fbm(p * 1.45 + scrollShift + vec2(-t * 0.6, t * 0.85) + vec2(5.2, 1.3))
    );

    vec2 r = vec2(
      fbm(p * 1.8 + 2.35 * q + vec2(1.7, 9.2) + vec2(t * 0.55, t * 0.32)),
      fbm(p * 1.8 + 2.35 * q + vec2(8.3, 2.8) + vec2(-t * 0.48, t * 0.4))
    );

    float field = fbm(p * 1.55 + 2.1 * r);

    // Sweeping panoramic chromatic wave bands reaching all 4 corners
    float diagWaveA = sin(p.x * 2.3 + p.y * 1.85 + r.x * 4.4 - uTime * 0.45) * 0.5 + 0.5;
    float diagWaveB = cos(p.x * 1.7 - p.y * 2.45 + r.y * 4.2 + uTime * 0.38) * 0.5 + 0.5;
    float diagWaveC = sin((p.x - p.y) * 2.9 + field * 5.2 - uTime * 0.52) * 0.5 + 0.5;

    // Light Mode Palette (Lavender Mist + Electric Violet + Coral + Acid Lime)
    vec3 lBase   = vec3(0.945, 0.929, 1.000); // #F1EDFF
    vec3 lViolet = vec3(0.675, 0.585, 1.000); // Luminous soft-electric violet
    vec3 lCoral  = vec3(0.985, 0.635, 0.565); // Vivid warm coral silk
    vec3 lLime   = vec3(0.875, 0.985, 0.460); // Crisp acid lime highlight
    vec3 lSky    = vec3(0.670, 0.800, 1.000); // Cool azure sheen

    vec3 lightCol = lBase;
    lightCol = mix(lightCol, lViolet, smoothstep(0.28, 0.82, diagWaveA) * 0.62);
    lightCol = mix(lightCol, lCoral,  smoothstep(0.38, 0.88, diagWaveB) * 0.54);
    lightCol = mix(lightCol, lSky,    smoothstep(0.45, 0.90, q.x) * 0.36);
    lightCol = mix(lightCol, lLime,   smoothstep(0.56, 0.94, diagWaveC * field * 1.5) * 0.66);

    // Dark Mode / Velvet Plum Palette
    vec3 dBase   = vec3(0.086, 0.062, 0.145); // Deep velvet plum
    vec3 dViolet = vec3(0.380, 0.250, 0.820); // Electric violet current
    vec3 dCoral  = vec3(0.840, 0.310, 0.250); // Warm coral silk wave
    vec3 dLime   = vec3(0.750, 0.940, 0.270); // Acid lime energy line
    vec3 dSky    = vec3(0.220, 0.360, 0.720); // Deep cobalt tide

    vec3 darkCol = dBase;
    darkCol = mix(darkCol, dViolet, smoothstep(0.25, 0.80, diagWaveA) * 0.62);
    darkCol = mix(darkCol, dCoral,  smoothstep(0.40, 0.88, diagWaveB) * 0.46);
    darkCol = mix(darkCol, dSky,    smoothstep(0.42, 0.88, q.y) * 0.38);
    darkCol = mix(darkCol, dLime,   smoothstep(0.62, 0.95, diagWaveC * field * 1.55) * 0.36);

    vec3 col = mix(lightCol, darkCol, uDark);

    // Architectural Topographic Contour Isolines sweeping seamlessly corner-to-corner
    float contourPhase = field * 11.5 + diagWaveA * 2.2 - uTime * 0.18;
    float contourDist = abs(fract(contourPhase) - 0.5);
    float contourLine = 1.0 - smoothstep(0.0, 0.032, contourDist);

    // Secondary fine architectural cross-meridians
    float meridianPhase = (p.x * 1.9 - p.y * 1.45 + q.y * 1.8) * 5.2 + uTime * 0.12;
    float meridianDist = abs(fract(meridianPhase) - 0.5);
    float meridianLine = (1.0 - smoothstep(0.0, 0.02, meridianDist)) * 0.45;

    vec3 lineColorLight = mix(vec3(0.106, 0.078, 0.161), vec3(0.427, 0.290, 1.000), diagWaveA);
    vec3 lineColorDark  = mix(vec3(0.851, 0.984, 0.322), vec3(0.950, 0.460, 0.370), diagWaveB);
    vec3 lineCol = mix(lineColorLight, lineColorDark, uDark);

    float lineStrength = mix(0.20, 0.26, uDark);
    col = mix(col, lineCol, clamp((contourLine + meridianLine) * lineStrength, 0.0, 0.42));

    // Luminous pointer kinetic sheen
    float ptrGlow = exp(-ptrDist * 3.1) * 0.16;
    vec3 glowTint = mix(vec3(0.851, 0.984, 0.322), vec3(0.520, 0.400, 1.000), uDark);
    col += glowTint * ptrGlow;

    // Subtle filmic grain for rich tactile print depth (eliminates 8-bit banding)
    float grain = (hash(gl_FragCoord.xy + fract(uTime) * 60.0) - 0.5) * 0.022;
    col += grain;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const RIBBON_CONFIGS: RibbonConfig[] = [
  {
    yBase: 3.9,
    zBase: -4.2,
    height: 1.05,
    waveAmpY: 0.95,
    waveAmpZ: 1.35,
    twistAmp: 0.85,
    freqX: 0.26,
    speed: 0.72,
    phase: 0.0,
    tiltZ: -0.14,
    colorLight: 0x6d4aff,
    colorDark: 0x8566ff,
    metalness: 0.52,
    roughness: 0.22,
    clearcoat: 0.9,
    opacity: 0.82,
  },
  {
    yBase: -3.6,
    zBase: -3.4,
    height: 1.18,
    waveAmpY: 1.05,
    waveAmpZ: 1.45,
    twistAmp: 0.92,
    freqX: 0.23,
    speed: -0.66,
    phase: 1.6,
    tiltZ: 0.13,
    colorLight: 0xf2644e,
    colorDark: 0xff755f,
    metalness: 0.28,
    roughness: 0.26,
    clearcoat: 0.95,
    opacity: 0.84,
  },
  {
    yBase: 0.4,
    zBase: -6.4,
    height: 1.35,
    waveAmpY: 1.4,
    waveAmpZ: 1.6,
    twistAmp: 0.75,
    freqX: 0.19,
    speed: 0.54,
    phase: 3.1,
    tiltZ: 0.24,
    colorLight: 0xd9fb52,
    colorDark: 0xd9fb52,
    metalness: 0.34,
    roughness: 0.2,
    clearcoat: 0.88,
    opacity: 0.78,
  },
  {
    yBase: 2.0,
    zBase: -7.8,
    height: 0.82,
    waveAmpY: 1.25,
    waveAmpZ: 1.2,
    twistAmp: 1.05,
    freqX: 0.31,
    speed: -0.82,
    phase: 4.5,
    tiltZ: -0.22,
    colorLight: 0x1b1429,
    colorDark: 0x8bb4ff,
    metalness: 0.78,
    roughness: 0.18,
    clearcoat: 1.0,
    opacity: 0.72,
  },
  {
    yBase: -1.6,
    zBase: -5.2,
    height: 0.76,
    waveAmpY: 1.15,
    waveAmpZ: 1.3,
    twistAmp: 0.95,
    freqX: 0.29,
    speed: 0.78,
    phase: 2.3,
    tiltZ: -0.18,
    colorLight: 0x8bb4ff,
    colorDark: 0xfde957,
    metalness: 0.42,
    roughness: 0.24,
    clearcoat: 0.85,
    opacity: 0.74,
  },
];

/**
 * Full-Viewport Edge-to-Edge Kinetic 3D Field for DawJang's Hero, Tarifs, and Auth stages.
 * Combines:
 * 1) Full-screen GLSL domain-warped chromatic silk & architectural contour flow field (100% corner-to-corner)
 * 2) Five panoramic PBR sculpted 3D kinetic ribbons sweeping dynamically across the full frustum
 * 3) 76 spatial faceted architectural prisms drifting across all four quadrants with pointer & scroll parallax
 */
export const HeroThreeField: React.FC<HeroThreeFieldProps> = ({
  isDark,
  surface = "lavender",
  centered = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isDarkRef = useRef<boolean>(isDark || surface === "plum");

  useEffect(() => {
    isDarkRef.current = isDark || surface === "plum";
  }, [isDark, surface]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 420);

    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2)
    );
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 100);
    camera.position.set(0, 0, 12.2);

    // Procedural Studio Environment Map for crisp PBR reflections on ribbons & prisms
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    // 3-Point Warm/Cool Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xfff9f2, 0x362862, 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.3);
    keyLight.position.set(9, 11, 10);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9b80ff, 1.55);
    rimLight.position.set(-10, -4, 6);
    scene.add(rimLight);

    const limeFill = new THREE.PointLight(0xd9fb52, 1.25, 34);
    limeFill.position.set(5, -5, 4);
    scene.add(limeFill);

    const disposables: Array<{ dispose: () => void }> = [];

    // =========================================================================
    // LAYER 1 — FULL-VIEWPORT EDGE-TO-EDGE GLSL CHROMATIC SILK & CONTOUR FIELD
    // =========================================================================
    const backdropZ = -14;
    const backdropUniforms = {
      uTime: { value: 0 },
      uDark: { value: isDarkRef.current ? 1.0 : 0.0 },
      uScroll: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uResolution: { value: new THREE.Vector2(width, height) },
    };

    const backdropGeo = new THREE.PlaneGeometry(1, 1, 1, 1);
    const backdropMat = new THREE.ShaderMaterial({
      vertexShader: BACKDROP_VERTEX_SHADER,
      fragmentShader: BACKDROP_FRAGMENT_SHADER,
      uniforms: backdropUniforms,
      depthWrite: false,
      depthTest: false,
    });
    const backdropMesh = new THREE.Mesh(backdropGeo, backdropMat);
    backdropMesh.position.set(0, 0, backdropZ);
    backdropMesh.renderOrder = -10;
    scene.add(backdropMesh);
    disposables.push(backdropGeo, backdropMat);

    const getVisibleSpanAtZ = (zPos: number) => {
      const dist = Math.abs(camera.position.z - zPos);
      const vFovRad = (camera.fov * Math.PI) / 180;
      const visH = 2 * Math.tan(vFovRad / 2) * dist;
      const visW = visH * camera.aspect;
      return { visW, visH };
    };

    const syncBackdropScale = () => {
      const { visW, visH } = getVisibleSpanAtZ(backdropZ);
      backdropMesh.scale.set(visW * 1.18, visH * 1.18, 1);
    };
    syncBackdropScale();

    // =========================================================================
    // LAYER 2 — FIVE PANORAMIC EDGE-TO-EDGE 3D SCULPTED KINETIC RIBBONS
    // =========================================================================
    const ribbonsGroup = new THREE.Group();
    scene.add(ribbonsGroup);

    const ribbonEntries: Array<{
      cfg: RibbonConfig;
      mesh: THREE.Mesh;
      geo: THREE.PlaneGeometry;
      mat: THREE.MeshPhysicalMaterial;
      basePos: Float32Array;
    }> = [];

    const ribbonSegX = 72;
    const ribbonSegY = 4;

    for (const cfg of RIBBON_CONFIGS) {
      const geo = new THREE.PlaneGeometry(34, cfg.height, ribbonSegX, ribbonSegY);
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      const basePos = new Float32Array(posAttr.array);

      const mat = new THREE.MeshPhysicalMaterial({
        color: isDarkRef.current ? cfg.colorDark : cfg.colorLight,
        metalness: cfg.metalness,
        roughness: cfg.roughness,
        clearcoat: cfg.clearcoat,
        clearcoatRoughness: 0.14,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: cfg.opacity,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(0, cfg.yBase, cfg.zBase);
      mesh.rotation.z = cfg.tiltZ;
      ribbonsGroup.add(mesh);

      disposables.push(geo, mat);
      ribbonEntries.push({ cfg, mesh, geo, mat, basePos });
    }

    // =========================================================================
    // LAYER 3 — FULL-VIEWPORT SPATIAL FACETED ARCHITECTURAL PRISMS (76 SHARDS)
    // =========================================================================
    const prismCount = 76;
    const prismGeo = new THREE.OctahedronGeometry(0.24, 0);
    const prismMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.48,
      roughness: 0.2,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    });
    const prismMesh = new THREE.InstancedMesh(prismGeo, prismMat, prismCount);
    prismMesh.frustumCulled = false;
    scene.add(prismMesh);
    disposables.push(prismGeo, prismMat);

    // Deterministic stratified distribution covering 100% of all 4 quadrants & edges
    const prismSeeds: PrismSeed[] = [];
    const kinds: PrismSeed["kind"][] = ["violet", "coral", "lime", "plum"];

    for (let i = 0; i < prismCount; i++) {
      // Golden-ratio Halton-like spread guarantees zero bare corners
      const cols = 10;
      const rows = 8;
      const col = i % cols;
      const row = Math.floor(i / cols);
      const jitterX = Math.sin(i * 12.9898) * 0.08;
      const jitterY = Math.cos(i * 78.233) * 0.08;
      const nx = -1.04 + ((col + 0.5) / cols) * 2.08 + jitterX;
      const ny = -1.02 + ((row + 0.5) / rows) * 2.04 + jitterY;
      const z = -9.5 + ((i * 1.618) % 1) * 7.8;

      prismSeeds.push({
        nx,
        ny,
        z,
        vx: (i % 2 === 0 ? 1 : -1) * (0.018 + (i % 5) * 0.006),
        vy: ((i % 3) - 1) * 0.012,
        phase: i * 0.73,
        bobAmp: 0.18 + (i % 4) * 0.07,
        bobFreq: 0.55 + (i % 6) * 0.14,
        scale: 0.55 + (i % 5) * 0.24,
        rotX: 0.35 + (i % 4) * 0.22,
        rotY: 0.42 + (i % 5) * 0.18,
        rotZ: 0.22 + (i % 3) * 0.16,
        kind: kinds[i % kinds.length],
      });
    }

    const applyPaletteColors = (darkMode: boolean) => {
      for (let i = 0; i < prismCount; i++) {
        const k = prismSeeds[i].kind;
        if (k === "violet") _color.setHex(darkMode ? 0x9b80ff : 0x6d4aff);
        else if (k === "coral") _color.setHex(darkMode ? 0xff7b66 : 0xf2644e);
        else if (k === "lime") _color.setHex(0xd9fb52);
        else _color.setHex(darkMode ? 0x8bb4ff : 0x1b1429);
        prismMesh.setColorAt(i, _color);
      }
      if (prismMesh.instanceColor) {
        prismMesh.instanceColor.needsUpdate = true;
      }

      for (const entry of ribbonEntries) {
        entry.mat.color.setHex(
          darkMode ? entry.cfg.colorDark : entry.cfg.colorLight
        );
      }
    };
    applyPaletteColors(isDarkRef.current);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // =========================================================================
    // INTERACTION & SMOOTH EXPONENTIAL DAMPING STATE
    // =========================================================================
    let targetPointerX = 0;
    let targetPointerY = 0;
    let smoothPointerX = 0;
    let smoothPointerY = 0;
    let targetScroll = 0;
    let smoothScroll = 0;
    let darkBlend = isDarkRef.current ? 1 : 0;
    let lastAppliedDark = isDarkRef.current;
    let inViewport = true;
    let elapsed = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      targetPointerX = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      targetPointerY = -(e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
    };

    const onScroll = () => {
      targetScroll = Math.min(window.scrollY / Math.max(window.innerHeight, 1), 1.6);
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 320);
        const h = Math.max(Math.floor(entry.contentRect.height), 420);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        backdropUniforms.uResolution.value.set(w, h);
        syncBackdropScale();
      }
    });
    resizeObserver.observe(container);

    const io = new IntersectionObserver(
      (entries) => {
        inViewport = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0.02 }
    );
    io.observe(container);

    const updateFrame = (dt: number) => {
      elapsed += dt;

      const dampFactor = 1 - Math.exp(-4.5 * dt);
      smoothPointerX += (targetPointerX - smoothPointerX) * dampFactor;
      smoothPointerY += (targetPointerY - smoothPointerY) * dampFactor;
      smoothScroll += (targetScroll - smoothScroll) * dampFactor;

      const darkTarget = isDarkRef.current ? 1 : 0;
      darkBlend += (darkTarget - darkBlend) * (1 - Math.exp(-6.0 * dt));
      if (isDarkRef.current !== lastAppliedDark) {
        lastAppliedDark = isDarkRef.current;
        applyPaletteColors(isDarkRef.current);
      }

      // 1. Update Full-Viewport Shader Uniforms
      backdropUniforms.uTime.value = elapsed;
      backdropUniforms.uDark.value = darkBlend;
      backdropUniforms.uScroll.value = smoothScroll;
      backdropUniforms.uPointer.value.set(smoothPointerX, smoothPointerY);

      // 2. Smooth Camera Parallax (centered symmetry on Hero, slight bias elsewhere)
      const camBiasX = centered ? 0 : -0.35;
      camera.position.x = camBiasX + smoothPointerX * 0.72;
      camera.position.y = smoothPointerY * 0.5 - smoothScroll * 0.85;
      camera.lookAt(camBiasX * 0.3, -smoothScroll * 0.25, -4);

      // Keep full-screen backdrop locked perpendicular to camera center
      backdropMesh.position.x = camera.position.x * 0.35;
      backdropMesh.position.y = camera.position.y * 0.35;

      // 3. Undulate Panoramic 3D Kinetic Ribbons Across Full Width & Height
      const { visW: midVisW, visH: midVisH } = getVisibleSpanAtZ(-5);
      const ribbonScaleX = Math.max(1.0, (midVisW * 1.38) / 34);
      const ribbonSpreadY = Math.max(0.85, midVisH / 10.5);

      for (let rIdx = 0; rIdx < ribbonEntries.length; rIdx++) {
        const entry = ribbonEntries[rIdx];
        const { cfg, geo, basePos, mesh } = entry;
        mesh.scale.x = ribbonScaleX;
        mesh.position.y =
          cfg.yBase * ribbonSpreadY +
          Math.sin(elapsed * 0.42 + cfg.phase) * 0.45 +
          smoothPointerY * (rIdx % 2 === 0 ? 0.55 : -0.45) -
          smoothScroll * (0.4 + rIdx * 0.14);

        const posAttr = geo.attributes.position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const vertCount = posAttr.count;

        for (let v = 0; v < vertCount; v++) {
          const i3 = v * 3;
          const bx = basePos[i3];
          const by = basePos[i3 + 1];

          const waveArg = bx * cfg.freqX + elapsed * cfg.speed + cfg.phase;
          const waveY =
            Math.sin(waveArg) * cfg.waveAmpY +
            Math.cos(waveArg * 0.55 - elapsed * 0.35) * (cfg.waveAmpY * 0.42);
          const waveZ =
            Math.cos(waveArg * 0.85) * cfg.waveAmpZ +
            Math.sin(bx * 0.14 - elapsed * 0.5) * 0.65;

          // Smooth ribbon twist around its longitudinal X axis
          const twistAngle = Math.sin(waveArg * 0.72) * cfg.twistAmp + smoothPointerX * 0.35;
          const cosT = Math.cos(twistAngle);
          const sinT = Math.sin(twistAngle);

          arr[i3] = bx;
          arr[i3 + 1] = by * cosT + waveY;
          arr[i3 + 2] = by * sinT + waveZ;
        }
        posAttr.needsUpdate = true;
        geo.computeVertexNormals();
      }

      // 4. Stream Spatial Prisms Across Entire 3D Frustum (All 4 Quadrants)
      for (let i = 0; i < prismCount; i++) {
        const s = prismSeeds[i];
        const { visW, visH } = getVisibleSpanAtZ(s.z);

        // Seamless wrapping horizontal/vertical drift across the full screen
        let wrappedNx = ((s.nx + elapsed * s.vx + 1.15) % 2.3 + 2.3) % 2.3 - 1.15;
        let wrappedNy = ((s.ny + elapsed * s.vy + 1.12) % 2.24 + 2.24) % 2.24 - 1.12;

        // Gentle pointer parallax depth shift
        const depthFactor = 0.25 + (s.z + 10) * 0.045;
        wrappedNx += smoothPointerX * 0.04 * depthFactor;
        wrappedNy += smoothPointerY * 0.04 * depthFactor;

        const px = wrappedNx * (visW * 0.52);
        const py =
          wrappedNy * (visH * 0.52) +
          Math.sin(elapsed * s.bobFreq + s.phase) * s.bobAmp;
        const pz = s.z + Math.cos(elapsed * 0.6 + s.phase) * 0.35;

        _dummy.position.set(px, py, pz);
        _dummy.rotation.set(
          elapsed * s.rotX + s.phase,
          elapsed * s.rotY + s.phase * 0.7,
          elapsed * s.rotZ
        );
        const breathe =
          s.scale * (0.9 + Math.sin(elapsed * 1.1 + s.phase) * 0.14);
        _dummy.scale.set(breathe * 0.85, breathe * 1.25, breathe * 0.85);
        _dummy.updateMatrix();
        prismMesh.setMatrixAt(i, _dummy.matrix);
      }
      prismMesh.instanceMatrix.needsUpdate = true;

      // Subtle living light sweep across the scene
      limeFill.position.x = Math.sin(elapsed * 0.55) * 9 + smoothPointerX * 3;
      limeFill.position.y = Math.cos(elapsed * 0.42) * 5 + smoothPointerY * 2;
    };

    // Draw initial crisp frame immediately
    updateFrame(0.016);
    renderer.render(scene, camera);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext();
      if ("fenceSync" in gl && typeof gl.fenceSync === "function") {
        const gl2 = gl as WebGL2RenderingContext;
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl2.deleteSync(sync);
            return;
          }
          const state = sync && gl2.getSyncParameter(sync, gl2.SYNC_STATUS);
          if (state === gl2.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl2.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (inViewport && !document.hidden) {
        updateFrame(dt);
        renderer.render(scene, camera);
      }

      if (reducedMotion) return;

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    if (!reducedMotion) {
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("scroll", onScroll);
      resizeObserver.disconnect();
      io.disconnect();

      disposables.forEach((d) => d.dispose());
      envTarget.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [centered]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none select-none overflow-hidden"
    />
  );
};

```

## `src/components/landing/EditorialHeroSection.tsx`

```tsx
import React, { useRef } from "react";
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { HeroThreeField } from "./HeroThreeField";
import {
  MOTION_EASE,
  MagneticRollingButton,
  MaskedLineReveal,
} from "./LandingMotionPrimitives";

interface EditorialHeroSectionProps {
  isDark: boolean;
  onScrollToModules?: () => void;
}

export const EditorialHeroSection: React.FC<EditorialHeroSectionProps> = ({
  isDark,
}) => {
  const reduced = Boolean(useReducedMotion());
  const heroRef = useRef<HTMLElement | null>(null);

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });

  const smoothScroll = useSpring(scrollYProgress, {
    stiffness: 130,
    damping: 24,
    mass: 0.5,
  });

  const contentY = useTransform(smoothScroll, [0, 1], [0, 52]);
  const contentOpacity = useTransform(smoothScroll, [0, 0.9], [1, 0.14]);

  return (
    <section
      ref={heroRef}
      aria-label="Présentation de DawJang"
      className="relative min-h-[88svh] sm:min-h-[92svh] flex items-center justify-center overflow-x-clip bg-[var(--nb-lavender)]"
    >
      {/* Full-Bleed Corner-to-Corner Living 3D Kinetic Backdrop */}
      <HeroThreeField isDark={isDark} surface="lavender" centered />

      {/* Featherlight Centered Legibility Cushion (preserves vivid 3D field edge-to-edge) */}
      <div
        aria-hidden="true"
        className="nb-hero-scrim absolute inset-0 pointer-events-none z-[1]"
      />

      {/* Dead-Center Wide Flagship Editorial Stage */}
      <motion.div
        style={
          reduced
            ? undefined
            : {
                y: contentY,
                opacity: contentOpacity,
              }
        }
        className="relative z-[2] mx-auto w-full max-w-[1320px] px-4 sm:px-6 lg:px-10 py-20 sm:py-28 flex flex-col items-center justify-center text-center"
      >
        {/* Single Arresting Wide Panoramic Headline (2 crisp lines on desktop) */}
        <h1 className="nb-display w-full text-[clamp(2.2rem,5.4vw,4.85rem)] leading-[0.98] tracking-[-0.04em] text-[var(--nb-ink)]">
          <MaskedLineReveal
            delay={0.04}
            className="lg:whitespace-nowrap"
          >
            Transformez chaque cours en
          </MaskedLineReveal>
          <MaskedLineReveal
            delay={0.13}
            className="lg:whitespace-nowrap"
          >
            réussite aux{" "}
            <span className="text-[var(--nb-coral)]">examens.</span>
          </MaskedLineReveal>
        </h1>

        {/* Simple, Discreet Wide Sub-Copy */}
        <motion.p
          initial={reduced ? undefined : { opacity: 0, y: 14 }}
          animate={reduced ? undefined : { opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.22, ease: MOTION_EASE }}
          className="mt-5 max-w-[680px] text-[13.5px] sm:text-[15px] leading-[1.6] text-[var(--nb-ink)]/80 dark:text-[var(--nb-ink-muted)] font-medium"
        >
          Cours, QCM, résumés, Smart Flashcards et examens blancs réunis dans un
          seul studio de révision.
        </motion.p>

        {/* High-Visibility Centered Conversion CTAs */}
        <motion.div
          initial={reduced ? undefined : { opacity: 0, y: 18 }}
          animate={reduced ? undefined : { opacity: 1, y: 0 }}
          transition={{ duration: 0.54, delay: 0.3, ease: MOTION_EASE }}
          className="mt-9 sm:mt-11 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-4 w-full sm:w-auto"
        >
          <MagneticRollingButton
            to="/auth"
            label="Commencer gratuitement"
            variant="plum"
            className="w-full sm:w-auto !min-h-[58px] !px-8 sm:!px-10 !text-[15.5px] sm:!text-[16.5px]"
            icon={<ArrowUpRight className="h-5 w-5" aria-hidden="true" />}
          />
          <MagneticRollingButton
            to="/dashboard"
            label="Ouvrir le studio"
            variant="lime"
            className="w-full sm:w-auto !min-h-[58px] !px-8 sm:!px-10 !text-[15.5px] sm:!text-[16.5px]"
            icon={<ArrowRight className="h-5 w-5" aria-hidden="true" />}
          />
        </motion.div>
      </motion.div>
    </section>
  );
};

```

## `src/components/landing/NeoModulesCarousel.tsx`

```tsx
import React, { useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type PanInfo,
} from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  FileText,
  GraduationCap,
  Home,
  Layers,
  MoveHorizontal,
} from "lucide-react";
import {
  MOTION_EASE,
  MaskedLineReveal,
  ScrollHandoffBridge,
  SectionStageTransition,
} from "./LandingMotionPrimitives";

interface RealCoreModule {
  id: string;
  shortLabel: string;
  category: string;
  name: string;
  routeLabel: string;
  summary: string;
  checkpoints: [string, string, string];
  accentBg: string;
  accentInk: string;
  route: string;
  icon: React.ElementType;
}

/**
 * 100% aligned with the 6 core sidebar pillars in src/components/AppSidebar.tsx
 * and src/pages/Dashboard.tsx.
 */
const REAL_CORE_MODULES: RealCoreModule[] = [
  {
    id: "dashboard",
    shortLabel: "Accueil",
    category: "Pilotage quotidien",
    name: "Accueil & Rythme",
    routeLabel: "Tableau de bord",
    summary:
      "Retrouvez votre séance du jour, vos travaux récents, votre historique d'activité sur 28 jours, vos 7 thèmes du studio et votre Compagnon Dragon évolutif.",
    checkpoints: [
      "Séance du jour et reprise directe de vos dernières séries",
      "Suivi de régularité sur 28 jours et objectifs quotidiens",
      "7 palettes de thèmes personnalisables et Compagnon Dragon",
    ],
    accentBg: "#6D4AFF",
    accentInk: "#FAF6EC",
    route: "/dashboard",
    icon: Home,
  },
  {
    id: "library",
    shortLabel: "Cours",
    category: "Bibliothèque académique",
    name: "Bibliothèque de Cours",
    routeLabel: "Mes polycopiés",
    summary:
      "Importez vos polycopiés PDF et cours structurés dans un seul espace synchronisé, prêts à alimenter vos QCM, vos résumés et vos fiches de révision.",
    checkpoints: [
      "Import rapide de polycopiés PDF et organisation par matière",
      "Lecteur intégré accessible côte à côte pendant vos révisions",
      "Cache local pour relire vos supports même hors connexion",
    ],
    accentBg: "#F2644E",
    accentInk: "#FAF6EC",
    route: "/library",
    icon: BookOpen,
  },
  {
    id: "qcm",
    shortLabel: "QCM",
    category: "Entraînement & Concours",
    name: "Constructeur QCM",
    routeLabel: "Atelier QCM",
    summary:
      "Générez des séries ciblées à partir de vos propres cours et annales de faculté, en choisissant entre mode Entraînement progressif et mode Concours exigeant.",
    checkpoints: [
      "Calibrage fidèle aux formats docimologiques de votre faculté",
      "Correction détaillée item par item avec explication clinique",
      "Reprise instantanée de vos séries en cours et erreurs ciblées",
    ],
    accentBg: "#D9FB52",
    accentInk: "#17131F",
    route: "/qcm",
    icon: CheckCircle2,
  },
  {
    id: "summaries",
    shortLabel: "Résumés",
    category: "Synthèse active",
    name: "Résumés par Objectifs",
    routeLabel: "Fiches de cours",
    summary:
      "Condensez un polycopié volumineux en une fiche claire articulée autour des objectifs d'examen, des conduites à tenir et des valeurs seuils à connaître.",
    checkpoints: [
      "Structuration directe depuis vos polycopiés importés",
      "Édition libre et sauvegarde synchronisée dans votre espace",
      "Mise en relief des notions clés et pièges récurrents",
    ],
    accentBg: "#8BB4FF",
    accentInk: "#17131F",
    route: "/summaries",
    icon: FileText,
  },
  {
    id: "flashcards",
    shortLabel: "Fiches",
    category: "Mémoire long terme",
    name: "Flashcards & Smart Cards",
    routeLabel: "Répétition espacée",
    summary:
      "Enchaînez vos flashcards classiques ou laissez les Smart Flashcards FSRS-6 programmer automatiquement chaque carte juste avant la courbe d'oubli.",
    checkpoints: [
      "Double espace dédié : Flashcards classiques et Smart Flashcards",
      "Algorithme FSRS-6 adapté à la difficulté réelle de chaque notion",
      "Révision rapide sur téléphone avec fonctionnement hors-ligne",
    ],
    accentBg: "#FDE957",
    accentInk: "#17131F",
    route: "/smart-flashcards",
    icon: Layers,
  },
  {
    id: "exams",
    shortLabel: "Examens",
    category: "Simulation d'épreuve",
    name: "Examens Blancs",
    routeLabel: "Conditions réelles",
    summary:
      "Testez votre endurance avant le jour J dans un environnement chronométré complet, avec bilan de performance et identification immédiate des points à renforcer.",
    checkpoints: [
      "Épreuves chronométrées calibrées sur vos disciplines",
      "Correction complète en fin de session et calcul de votre score",
      "Passage fluide entre entraînement ciblé et simulation globale",
    ],
    accentBg: "#F2644E",
    accentInk: "#FAF6EC",
    route: "/examen-blanc",
    icon: GraduationCap,
  },
];

// 6 orbital positions spaced by 60°, starting at 12 o'clock (-90°)
const HEX_ANGLES = [-90, -30, 30, 90, 150, 210];

export const NeoModulesCarousel: React.FC = () => {
  const reduced = Boolean(useReducedMotion());
  // Unbounded cumulative step ensures continuous shortest-path rotation forever (no 300° snap-backs)
  const [virtualStep, setVirtualStep] = useState(0);
  const sectionRef = useRef<HTMLElement | null>(null);

  const count = REAL_CORE_MODULES.length;
  const activeIdx = ((virtualStep % count) + count) % count;
  const activeMod = REAL_CORE_MODULES[activeIdx];
  const ActiveIcon = activeMod.icon;

  // Continuous scroll-linked kinetic gear rotation (alive on mobile touch scroll & desktop)
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start 92%", "end 15%"],
  });
  const smoothScroll = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 22,
    mass: 0.5,
  });
  const gearRotate = useTransform(smoothScroll, [0, 1], [-36, 108]);
  const gearScale = useTransform(smoothScroll, [0, 0.35, 1], [0.9, 1.02, 0.99]);

  // Continuous barillet angle: selected station ALWAYS rotates cleanly into 12 o'clock spotlight
  const barilletRotation = -virtualStep * 60;

  const goPrev = () => setVirtualStep((s) => s - 1);
  const goNext = () => setVirtualStep((s) => s + 1);

  const selectShortestPath = (targetIdx: number) => {
    let delta = (targetIdx - activeIdx + count) % count;
    if (delta > count / 2) delta -= count;
    if (delta !== 0) {
      setVirtualStep((s) => s + delta);
    }
  };

  const handleCardDragEnd = (
    _e: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.x < -45 || info.velocity.x < -260) {
      goNext();
    } else if (info.offset.x > 45 || info.velocity.x > 260) {
      goPrev();
    }
  };

  /**
   * Shared mechanical kinetic compass drum rendered in full-circle mode on desktop
   * and framed inside a precision bottom half-arc viewport on mobile.
   */
  const renderCompassDrum = (mode: "desktop" | "mobile") => {
    const isMobileArc = mode === "mobile";
    return (
      <div
        className={
          isMobileArc
            ? "relative h-[328px] w-[328px] flex items-center justify-center select-none"
            : "relative h-[382px] w-[382px] flex items-center justify-center select-none"
        }
      >
        {/* Outer 24-Tooth Precision Architectural Bevel Ring — Scroll-Driven */}
        <motion.svg
          aria-hidden="true"
          viewBox="0 0 380 380"
          style={
            reduced
              ? undefined
              : {
                  rotate: gearRotate,
                  scale: gearScale,
                }
          }
          className="absolute inset-0 h-full w-full pointer-events-none"
        >
          <circle
            cx="190"
            cy="190"
            r="178"
            fill="none"
            stroke="#1B1429"
            strokeOpacity="0.18"
            strokeWidth="1.5"
          />
          {Array.from({ length: 24 }, (_, i) => {
            const angle = i * 15;
            const isHexVertex = i % 4 === 0;
            return (
              <rect
                key={angle}
                x={isHexVertex ? "185" : "187.5"}
                y={isHexVertex ? "5" : "11"}
                width={isHexVertex ? "10" : "5"}
                height={isHexVertex ? "20" : "11"}
                rx="2"
                fill={
                  isHexVertex
                    ? i % 8 === 0
                      ? "#D9FB52"
                      : "#F2644E"
                    : "#1B1429"
                }
                fillOpacity={isHexVertex ? 1 : 0.35}
                stroke="#1B1429"
                strokeWidth={isHexVertex ? "1.4" : "0"}
                transform={`rotate(${angle} 190 190)`}
              />
            );
          })}
        </motion.svg>

        {/* Inner 6-Blade Mechanical Aperture Iris — Twists & Morphs Accent Color per Module */}
        <motion.svg
          aria-hidden="true"
          viewBox="0 0 380 380"
          animate={
            reduced
              ? undefined
              : {
                  rotate: virtualStep * 60,
                }
          }
          transition={{
            type: "spring",
            stiffness: 175,
            damping: 20,
          }}
          className="absolute inset-[13%] h-[74%] w-[74%] pointer-events-none"
        >
          {Array.from({ length: 6 }, (_, i) => {
            const angle = i * 60;
            return (
              <polygon
                key={angle}
                points="190,28 232,82 190,116 148,82"
                fill={activeMod.accentBg}
                fillOpacity={i % 2 === 0 ? 0.88 : 0.38}
                stroke="#1B1429"
                strokeWidth="1.8"
                transform={`rotate(${angle} 190 190)`}
              />
            );
          })}
        </motion.svg>

        {/* Static 12 O'Clock Spotlight Pointer Notch */}
        <div
          aria-hidden="true"
          className="absolute top-[10px] left-1/2 -translate-x-1/2 z-30 h-3 w-3 rotate-45 border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-lime)] pointer-events-none"
        />

        {/* Dashed Mechanical Track */}
        <div
          aria-hidden="true"
          className="absolute inset-[11%] rounded-full border-[1.5px] border-dashed border-[var(--nb-border)]/40 pointer-events-none"
        />

        {/* Continuously Rotating 6-Station Orbital Drum (Icons Only — Zero Index Codes) */}
        <motion.div
          animate={reduced ? undefined : { rotate: barilletRotation }}
          transition={{
            type: "spring",
            stiffness: 195,
            damping: 23,
            mass: 0.78,
          }}
          className="absolute inset-0"
        >
          {REAL_CORE_MODULES.map((mod, idx) => {
            const ModIcon = mod.icon;
            const rad = (HEX_ANGLES[idx] * Math.PI) / 180;
            const radiusPct = 39.5;
            const leftPct = 50 + Math.cos(rad) * radiusPct;
            const topPct = 50 + Math.sin(rad) * radiusPct;
            const isCurrent = idx === activeIdx;

            return (
              <motion.button
                key={mod.id}
                type="button"
                onClick={() => selectShortestPath(idx)}
                aria-label={`Afficher le module ${mod.name}`}
                aria-pressed={isCurrent}
                style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                animate={
                  reduced
                    ? undefined
                    : {
                        rotate: -barilletRotation,
                        scale: isCurrent ? 1.2 : 0.94,
                      }
                }
                transition={{
                  type: "spring",
                  stiffness: 245,
                  damping: 22,
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 h-[54px] w-[54px] sm:h-[58px] sm:w-[58px] rounded-full border-[1.5px] border-[var(--nb-border)] flex items-center justify-center cursor-pointer transition-shadow ${
                  isCurrent
                    ? "z-30 bg-[var(--nb-plum)] text-[#D9FB52] ring-[3px] ring-[var(--nb-lime)] shadow-[0_12px_24px_rgba(27,20,41,0.34)]"
                    : "z-20 bg-[var(--nb-surface)] text-[var(--nb-ink)] hover:bg-[var(--nb-lime)] hover:text-[#17131F] shadow-[3px_3px_0px_var(--nb-border)]"
                }`}
              >
                <ModIcon className="h-[20px] w-[20px]" aria-hidden="true" />
              </motion.button>
            );
          })}
        </motion.div>

        {/* Central Velvet Plum Core Readout */}
        <div
          className={`relative z-20 rounded-full border-[2px] border-[var(--nb-border)] bg-[var(--nb-plum)] text-[#FAF6EC] shadow-[0_12px_28px_rgba(27,20,41,0.3)] flex flex-col items-center text-center px-3 ${
            isMobileArc
              ? "h-[136px] w-[136px] justify-start pt-5"
              : "h-[148px] w-[148px] justify-center"
          }`}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activeMod.id}
              initial={reduced ? undefined : { opacity: 0, scale: 0.86, y: 6 }}
              animate={reduced ? undefined : { opacity: 1, scale: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, scale: 0.86, y: -6 }}
              transition={{ duration: 0.2, ease: MOTION_EASE }}
              className="flex flex-col items-center"
            >
              <ActiveIcon
                className="h-5 w-5 text-[#D9FB52] mb-1.5"
                aria-hidden="true"
              />
              <span className="nb-heading text-[16px] sm:text-[18px] leading-tight text-[#FAF6EC]">
                {activeMod.shortLabel}
              </span>
              {!isMobileArc && (
                <span className="text-[11px] font-medium text-[#BEB4D2] mt-1">
                  {activeMod.routeLabel}
                </span>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    );
  };

  return (
    <section
      ref={sectionRef}
      id="modules"
      aria-label="Les six piliers du studio DawJang"
      className="relative nb-band-rule bg-[var(--nb-canvas)] overflow-x-clip"
    >
      {/* Cross-Section Handoff Architectural Marker peeking cleanly into the band above */}
      <div className="mx-auto max-w-[1220px] px-4 sm:px-6 lg:px-8 pt-6">
        <ScrollHandoffBridge
          startY={-88}
          startRotate={3}
          startScale={0.92}
          className="flex justify-center sm:justify-end"
        >
          <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-[8px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-coral)] text-[#17131F] shadow-[3px_3px_0px_var(--nb-border)]">
            <span className="nb-mono text-[11px] font-extrabold tracking-[0.06em]">
              01
            </span>
            <span aria-hidden="true" className="h-3 w-[1.5px] bg-[#17131F]/40" />
            <span className="text-[12px] font-extrabold tracking-tight">
              Les six piliers du studio
            </span>
          </div>
        </ScrollHandoffBridge>
      </div>

      <SectionStageTransition
        accentWipe="var(--nb-coral)"
        className="mx-auto max-w-[1220px] px-4 sm:px-6 lg:px-8 pt-6 pb-14 sm:pb-24"
      >
        {/* Editorial Section Header + Direct Rotary Controls */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-9 sm:mb-14">
          <div className="max-w-2xl">
            <h2 className="nb-display text-[32px] sm:text-[48px] text-[var(--nb-ink)]">
              <MaskedLineReveal inView>Six piliers natifs,</MaskedLineReveal>
              <MaskedLineReveal inView delay={0.08}>
                un seul atelier de révision.
              </MaskedLineReveal>
            </h2>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--nb-ink-muted)] mr-1">
              <MoveHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Cliquez sur la boussole ou glissez les cartes
            </span>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Outil précédent"
              className="h-11 w-11 rounded-full border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] text-[var(--nb-ink)] shadow-[3px_3px_0px_var(--nb-border)] dark:shadow-[3px_3px_0px_var(--nb-lime)] inline-flex items-center justify-center hover:bg-[var(--nb-lime)] hover:text-[#17131F] active:scale-95 transition-transform cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Outil suivant"
              className="h-11 w-11 rounded-full border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] text-[var(--nb-ink)] shadow-[3px_3px_0px_var(--nb-border)] dark:shadow-[3px_3px_0px_var(--nb-lime)] inline-flex items-center justify-center hover:bg-[var(--nb-lime)] hover:text-[#17131F] active:scale-95 transition-transform cursor-pointer"
            >
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* RESPONSIVE KINETIC STAGE:
            - Desktop (lg+): Left = Full 6-Station Compass, Right = Draggable 3D Card Stack
            - Mobile (<lg): Top = Draggable 3D Card Stack, Bottom = Detached Half-Compass Rotating Dial */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* COMPASS STAGE — Left on Desktop, Detached Half-Wheel Below Cards on Mobile */}
          <div className="order-2 lg:order-1 lg:col-span-5 flex flex-col items-center justify-center">
            {/* Desktop Full 360° Kinetic Barillet */}
            <div className="hidden lg:flex items-center justify-center">
              {renderCompassDrum("desktop")}
            </div>

            {/* Mobile Detached Half-Compass Rotary Arch (Top 180° Arc — Center Active, Left Prev, Right Next) */}
            <div className="lg:hidden w-full flex flex-col items-center pt-1">
              <div className="relative h-[202px] w-full max-w-[348px] overflow-hidden border-b-[1.5px] border-[var(--nb-border)] flex justify-center">
                <div className="relative top-[18px] shrink-0">
                  {renderCompassDrum("mobile")}
                </div>
              </div>
              <p className="mt-2.5 text-[12px] font-medium text-[var(--nb-ink-muted)] text-center">
                Touchez un icône à gauche ou à droite pour faire pivoter la boussole
              </p>
            </div>
          </div>

          {/* DRAGGABLE 3D FANNED CARD STACK — Top on Mobile, Right on Desktop */}
          <div className="order-1 lg:order-2 lg:col-span-7">
            <div className="relative h-[432px] sm:h-[404px] w-full">
              {REAL_CORE_MODULES.map((mod, idx) => {
                const depth = (idx - activeIdx + count) % count;
                const isTop = depth === 0;
                const ModIcon = mod.icon;

                const stackConfig =
                  depth === 0
                    ? { x: 0, y: 0, rotate: 0, scale: 1, zIndex: 40, opacity: 1 }
                    : depth === 1
                    ? { x: 14, y: 12, rotate: 3.1, scale: 0.96, zIndex: 30, opacity: 0.92 }
                    : depth === 2
                    ? { x: -12, y: 22, rotate: -2.9, scale: 0.92, zIndex: 20, opacity: 0.8 }
                    : depth === 3
                    ? { x: 8, y: 30, rotate: 1.8, scale: 0.88, zIndex: 10, opacity: 0.58 }
                    : { x: 0, y: 34, rotate: 0, scale: 0.84, zIndex: 5, opacity: 0 };

                return (
                  <motion.div
                    key={mod.id}
                    animate={{
                      x: stackConfig.x,
                      y: stackConfig.y,
                      rotate: stackConfig.rotate,
                      scale: stackConfig.scale,
                      opacity: stackConfig.opacity,
                    }}
                    style={{
                      zIndex: stackConfig.zIndex,
                      pointerEvents: depth > 3 ? "none" : "auto",
                    }}
                    transition={
                      reduced
                        ? { duration: 0.15 }
                        : {
                            type: "spring",
                            stiffness: 255,
                            damping: 24,
                            mass: 0.72,
                          }
                    }
                    drag={isTop && !reduced ? "x" : false}
                    dragConstraints={{ left: 0, right: 0 }}
                    dragElastic={0.44}
                    onDragEnd={isTop ? handleCardDragEnd : undefined}
                    whileDrag={isTop ? { scale: 1.02, rotate: -2 } : undefined}
                    onClick={!isTop ? () => selectShortestPath(idx) : undefined}
                    className={`absolute inset-x-0 top-0 select-none ${
                      isTop ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
                    }`}
                  >
                    {/* Colored Offset Architectural Backplate */}
                    <div
                      aria-hidden="true"
                      style={{ backgroundColor: mod.accentBg }}
                      className="absolute inset-0 translate-x-[7px] translate-y-[7px] rounded-[18px] border-[1.5px] border-[var(--nb-border)] pointer-events-none"
                    />

                    <article className="relative rounded-[18px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] p-6 sm:p-8 flex flex-col justify-between gap-5 min-h-[382px] sm:min-h-[358px]">
                      <div className="space-y-4">
                        {/* Clean Unboxed Editorial Kicker (Zero Pill Clutter) */}
                        <div className="flex items-center justify-between gap-3 text-[12.5px] font-bold text-[var(--nb-ink-muted)]">
                          <span className="inline-flex items-center gap-2 text-[var(--nb-ink)]">
                            <span
                              aria-hidden="true"
                              style={{ backgroundColor: mod.accentBg }}
                              className="h-3 w-3 rounded-[3px] border border-[var(--nb-border)] shrink-0"
                            />
                            <ModIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{mod.category}</span>
                          </span>
                          <span className="text-[12px] font-semibold">
                            {mod.routeLabel}
                          </span>
                        </div>

                        {/* Title & Concrete Summary */}
                        <div className="space-y-2">
                          <h3 className="nb-display text-[26px] sm:text-[32px] leading-tight text-[var(--nb-ink)]">
                            {mod.name}
                          </h3>
                          <p className="text-[14.5px] sm:text-[15.5px] leading-[1.6] font-medium text-[var(--nb-ink-muted)]">
                            {mod.summary}
                          </p>
                        </div>

                        {/* 3 Verified Real Capabilities */}
                        <ul className="space-y-2 pt-1">
                          {mod.checkpoints.map((point) => (
                            <li
                              key={point}
                              className="flex items-start gap-2.5 text-[13.5px] font-semibold text-[var(--nb-ink)] leading-snug"
                            >
                              <span className="mt-0.5 h-5 w-5 rounded-[5px] border border-[var(--nb-border)] bg-[var(--nb-lime)] text-[#17131F] inline-flex items-center justify-center shrink-0">
                                <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
                              </span>
                              <span>{point}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {/* Real Module Action Row */}
                      <div className="pt-4 border-t border-[var(--nb-border-soft)] flex items-center justify-between gap-3">
                        <Link
                          to={mod.route}
                          onClick={(e) => e.stopPropagation()}
                          className="min-h-[42px] px-4 rounded-[10px] border-[1.5px] border-[var(--nb-border)] bg-[#140E21] text-[#FAF6EC] hover:text-[var(--nb-lime)] hover:border-[var(--nb-lime)] font-extrabold text-[13px] inline-flex items-center gap-2 shadow-[3px_3px_0px_var(--nb-coral)] dark:shadow-[3px_3px_0px_var(--nb-lime)] transition-colors"
                        >
                          <span>Ouvrir {mod.shortLabel}</span>
                          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                        </Link>

                        {isTop && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              goNext();
                            }}
                            aria-label="Passer au pilier suivant"
                            className="shrink-0 h-[42px] px-3.5 rounded-[10px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] hover:bg-[var(--nb-lime)] text-[var(--nb-ink)] hover:text-[#17131F] text-[12.5px] font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <span>Suivant</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </article>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </SectionStageTransition>
    </section>
  );
};

```

## `src/components/landing/TestimonialsSunflowerDeck.tsx`

```tsx
import React, { useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type PanInfo,
} from "framer-motion";
import { ArrowLeft, ArrowRight, MoveHorizontal } from "lucide-react";
import {
  MOTION_EASE,
  MaskedLineReveal,
  ScrollHandoffBridge,
  SectionStageTransition,
} from "./LandingMotionPrimitives";

interface StudentReview {
  id: string;
  author: string;
  initials: string;
  role: string;
  faculty: string;
  outcome: string;
  metricShort: string;
  metricLabel: string;
  quote: string;
  avatar: string;
  accentBg: string;
  accentInk: string;
}

const STUDENT_REVIEWS: StudentReview[] = [
  {
    id: "awa",
    author: "Awa Ndiaye",
    initials: "AN",
    role: "Master 1 Médecine",
    faculty: "FMPO UCAD · Dakar",
    outcome: "16,5/20 au partiel S8",
    metricShort: "16,5/20",
    metricLabel: "Partiel S8",
    quote:
      "En déposant mes annales d'hématologie avec le polycopié de LLC, j'ai retrouvé exactement les Groupages optiques et les pièges de seuils biologiques le jour du partiel.",
    avatar: "/images/landing/student-awa.jpg",
    accentBg: "#F2644E",
    accentInk: "#FAF6EC",
  },
  {
    id: "cheikh",
    author: "Dr. Cheikh Tidiane Sow",
    initials: "CS",
    role: "Interne des Hôpitaux",
    faculty: "CHU Fann · Dakar",
    outcome: "2 h gagnées par chapitre",
    metricShort: "-2 h",
    metricLabel: "Par chapitre",
    quote:
      "Le mode Concours ne pose aucune définition cadeau : il oblige à croiser le terrain clinique, le bilan biologique et la contre-indication comme à l'Internat.",
    avatar: "/images/landing/intern-cheikh.jpg",
    accentBg: "#D9FB52",
    accentInk: "#17131F",
  },
  {
    id: "lucas",
    author: "Lucas Meyer",
    initials: "LM",
    role: "Externe en Médecine",
    faculty: "Faculté Lyon Est",
    outcome: "45 QCM bouclés en 48 min",
    metricShort: "45 QCM",
    metricLabel: "En 48 min",
    quote:
      "Le masquage actif des seuils dans les résumés et la file FSRS-6 suppriment la relecture passive. En deux semaines, mes scores en cardiologie sont passés de 11 à 15.",
    avatar: "/images/landing/extern-lucas.jpg",
    accentBg: "#6D4AFF",
    accentInk: "#FAF6EC",
  },
  {
    id: "ines",
    author: "Inès Benali",
    initials: "IB",
    role: "DCEM 2 Médecine",
    faculty: "FMP Rabat",
    outcome: "Rétention FSRS-6 à 94 %",
    metricShort: "94 %",
    metricLabel: "Rétention FSRS-6",
    quote:
      "Sur téléphone dans les transports, mes Smart Flashcards font remonter uniquement mes erreurs d'examens blancs la veille du contrôle. Je ne révise plus jamais à l'aveugle.",
    avatar: "/images/landing/student-ines.jpg",
    accentBg: "#8BB4FF",
    accentInk: "#17131F",
  },
];

// 4 orbital stations spaced by 90°, starting at 12 o'clock (-90°)
const ORBIT_ANGLES = [-90, 0, 90, 180];

const PortraitAvatar: React.FC<{
  src: string;
  alt: string;
  initials: string;
  sizeClass?: string;
}> = ({ src, alt, initials, sizeClass = "h-12 w-12" }) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span
        aria-hidden="true"
        className={`${sizeClass} shrink-0 rounded-full border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface-alt)] flex items-center justify-center nb-mono text-[12px] font-extrabold text-[var(--nb-ink)]`}
      >
        {initials}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClass} shrink-0 rounded-full object-cover object-top border-[1.5px] border-[var(--nb-border)]`}
    />
  );
};

export const TestimonialsSunflowerDeck: React.FC = () => {
  const reduced = Boolean(useReducedMotion());
  // Unbounded cumulative step for continuous infinite shortest-path rotation
  const [virtualStep, setVirtualStep] = useState(0);
  const sectionRef = useRef<HTMLElement | null>(null);

  // Continuous scroll-driven sunflower bloom & petal rotation
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start 92%", "end 15%"],
  });
  const smoothScroll = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 22,
    mass: 0.5,
  });
  const outerPetalsRotate = useTransform(smoothScroll, [0, 1], [-28, 128]);
  const outerPetalsScale = useTransform(smoothScroll, [0, 0.35, 1], [0.88, 1.02, 0.98]);

  const count = STUDENT_REVIEWS.length;
  const activeIdx = ((virtualStep % count) + count) % count;
  const activeReview = STUDENT_REVIEWS[activeIdx];
  // Active student ALWAYS glides cleanly into 12 o'clock spotlight
  const orbitRotation = -virtualStep * 90;

  const goPrev = () => setVirtualStep((s) => s - 1);
  const goNext = () => setVirtualStep((s) => s + 1);

  const selectShortestPath = (targetIdx: number) => {
    let delta = (targetIdx - activeIdx + count) % count;
    if (delta > count / 2) delta -= count;
    if (delta !== 0) {
      setVirtualStep((s) => s + delta);
    }
  };

  const handleCardDragEnd = (
    _e: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.x < -45 || info.velocity.x < -260) {
      goNext();
    } else if (info.offset.x > 45 || info.velocity.x > 260) {
      goPrev();
    }
  };

  /**
   * Shared Kinetic Sunflower Orbital Wheel rendered in full-circle mode on desktop
   * and framed inside a precision bottom half-sunflower arch on mobile.
   */
  const renderSunflowerWheel = (mode: "desktop" | "mobile") => {
    const isMobileArc = mode === "mobile";
    return (
      <div
        className={
          isMobileArc
            ? "relative h-[316px] w-[316px] flex items-center justify-center select-none"
            : "relative h-[364px] w-[364px] flex items-center justify-center select-none"
        }
      >
        {/* Outer 16-Petal Sunflower Corolla — Continuous Scroll Rotation */}
        <motion.svg
          aria-hidden="true"
          viewBox="0 0 360 360"
          style={
            reduced
              ? undefined
              : {
                  rotate: outerPetalsRotate,
                  scale: outerPetalsScale,
                }
          }
          className="absolute inset-0 h-full w-full pointer-events-none"
        >
          {Array.from({ length: 16 }, (_, i) => {
            const angle = i * 22.5;
            const fill =
              i % 4 === 0
                ? "#D9FB52"
                : i % 4 === 1
                ? "#FFB5A6"
                : i % 4 === 2
                ? "#CFC2FF"
                : "#FAF6EC";
            return (
              <ellipse
                key={angle}
                cx="180"
                cy="46"
                rx="18"
                ry="40"
                fill={fill}
                stroke="#1B1429"
                strokeWidth="1.8"
                transform={`rotate(${angle} 180 180)`}
              />
            );
          })}
        </motion.svg>

        {/* Inner 12-Petal Accent Ring — Snaps Smoothly on Student Selection */}
        <motion.svg
          aria-hidden="true"
          viewBox="0 0 360 360"
          animate={
            reduced
              ? undefined
              : {
                  rotate: virtualStep * 45,
                }
          }
          transition={{
            type: "spring",
            stiffness: 180,
            damping: 20,
          }}
          className="absolute inset-[14%] h-[72%] w-[72%] pointer-events-none"
        >
          {Array.from({ length: 12 }, (_, i) => {
            const angle = i * 30;
            return (
              <ellipse
                key={angle}
                cx="180"
                cy="62"
                rx="13"
                ry="30"
                fill={activeReview.accentBg}
                fillOpacity={i % 2 === 0 ? 0.92 : 0.45}
                stroke="#1B1429"
                strokeWidth="1.6"
                transform={`rotate(${angle} 180 180)`}
              />
            );
          })}
        </motion.svg>

        {/* Static 12 O'Clock Spotlight Pointer Notch */}
        <div
          aria-hidden="true"
          className="absolute top-[10px] left-1/2 -translate-x-1/2 z-30 h-3 w-3 rotate-45 border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-lime)] pointer-events-none"
        />

        {/* Dashed Orbit Track */}
        <div
          aria-hidden="true"
          className="absolute inset-[12%] rounded-full border-[1.5px] border-dashed border-[var(--nb-border)]/45 pointer-events-none"
        />

        {/* Continuously Rotating Orbital Ring Carrying the 4 Student Portraits */}
        <motion.div
          animate={reduced ? undefined : { rotate: orbitRotation }}
          transition={{
            type: "spring",
            stiffness: 200,
            damping: 24,
            mass: 0.75,
          }}
          className="absolute inset-0"
        >
          {STUDENT_REVIEWS.map((student, idx) => {
            const rad = (ORBIT_ANGLES[idx] * Math.PI) / 180;
            const radiusPct = 38.5;
            const leftPct = 50 + Math.cos(rad) * radiusPct;
            const topPct = 50 + Math.sin(rad) * radiusPct;
            const isCurrent = idx === activeIdx;

            return (
              <motion.button
                key={student.id}
                type="button"
                onClick={() => selectShortestPath(idx)}
                aria-label={`Lire le retour de ${student.author}`}
                aria-pressed={isCurrent}
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                }}
                animate={
                  reduced
                    ? undefined
                    : {
                        rotate: -orbitRotation,
                        scale: isCurrent ? 1.18 : 0.94,
                      }
                }
                transition={{
                  type: "spring",
                  stiffness: 240,
                  damping: 22,
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full p-1 transition-shadow cursor-pointer ${
                  isCurrent
                    ? "z-30 bg-[var(--nb-plum)] ring-[3px] ring-[var(--nb-lime)] shadow-[0_10px_22px_rgba(27,20,41,0.3)]"
                    : "z-20 bg-[var(--nb-surface)] border border-[var(--nb-border)] opacity-90 hover:opacity-100"
                }`}
              >
                <PortraitAvatar
                  src={student.avatar}
                  alt={student.author}
                  initials={student.initials}
                  sizeClass={isMobileArc ? "h-12 w-12" : "h-14 w-14"}
                />
              </motion.button>
            );
          })}
        </motion.div>

        {/* Central Sunflower Heart — Active Outcome Metric */}
        <div
          className={`relative z-20 rounded-full border-[2px] border-[var(--nb-border)] bg-[var(--nb-plum)] text-[#FAF6EC] shadow-[0_10px_28px_rgba(27,20,41,0.28)] flex flex-col items-center text-center px-3 ${
            isMobileArc
              ? "h-[132px] w-[132px] justify-start pt-5"
              : "h-[144px] w-[144px] justify-center"
          }`}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={activeReview.id}
              initial={reduced ? undefined : { opacity: 0, scale: 0.85, y: 6 }}
              animate={reduced ? undefined : { opacity: 1, scale: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, scale: 0.85, y: -6 }}
              transition={{ duration: 0.22, ease: MOTION_EASE }}
              className="flex flex-col items-center"
            >
              <span className="nb-display text-[22px] sm:text-[26px] leading-tight text-[#D9FB52] tabular-nums">
                {activeReview.metricShort}
              </span>
              <span className="text-[11px] font-semibold text-[#BEB4D2] mt-1">
                {activeReview.metricLabel}
              </span>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    );
  };

  return (
    <section
      ref={sectionRef}
      id="etudiants"
      aria-label="Retours d'étudiants en médecine"
      className="relative bg-[var(--nb-canvas)] overflow-x-clip"
    >
      {/* Cross-Section Continuity Bridge peeking up into the Velvet Plum band */}
      <div className="mx-auto max-w-[1220px] px-4 sm:px-6 lg:px-8 pt-6">
        <ScrollHandoffBridge
          startY={-88}
          startRotate={-3.5}
          startScale={0.92}
          className="flex justify-center sm:justify-start"
        >
          <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-[8px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-lime)] text-[#17131F] shadow-[3px_3px_0px_var(--nb-border)]">
            <span className="nb-mono text-[11px] font-extrabold tracking-[0.06em]">
              03
            </span>
            <span aria-hidden="true" className="h-3 w-[1.5px] bg-[#17131F]/40" />
            <span className="text-[12px] font-extrabold tracking-tight">
              Retours de promotion · 4,9/5
            </span>
          </div>
        </ScrollHandoffBridge>
      </div>

      <SectionStageTransition
        accentWipe="var(--nb-violet)"
        className="mx-auto max-w-[1220px] px-4 sm:px-6 lg:px-8 pt-6 pb-14 sm:pb-24"
      >
        {/* Header Row */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 mb-9 sm:mb-14">
          <div className="max-w-2xl">
            <h2 className="nb-display text-[32px] sm:text-[46px] text-[var(--nb-ink)]">
              <MaskedLineReveal inView>Ceux qui préparent</MaskedLineReveal>
              <MaskedLineReveal inView delay={0.08}>
                leurs partiels dessus.
              </MaskedLineReveal>
            </h2>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden md:inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--nb-ink-muted)] mr-1">
              <MoveHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Faites tourner le tournesol ou glissez la carte
            </span>
            <button
              type="button"
              onClick={goPrev}
              aria-label="Témoignage précédent"
              className="h-11 w-11 rounded-full border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] text-[var(--nb-ink)] shadow-[3px_3px_0px_var(--nb-border)] dark:shadow-[3px_3px_0px_var(--nb-lime)] inline-flex items-center justify-center hover:bg-[var(--nb-lime)] hover:text-[#17131F] active:scale-95 transition-transform cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Témoignage suivant"
              className="h-11 w-11 rounded-full border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] text-[var(--nb-ink)] shadow-[3px_3px_0px_var(--nb-border)] dark:shadow-[3px_3px_0px_var(--nb-lime)] inline-flex items-center justify-center hover:bg-[var(--nb-lime)] hover:text-[#17131F] active:scale-95 transition-transform cursor-pointer"
            >
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* RESPONSIVE KINETIC STAGE:
            - Desktop (lg+): Left = Full Sunflower Wheel, Right = Draggable 3D Fan Quote Stack
            - Mobile (<lg): Top = Draggable 3D Fan Quote Stack, Bottom = Detached Half-Sunflower Rotating Arch */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* SUNFLOWER STAGE — Left on Desktop, Detached Half-Sunflower Below Cards on Mobile */}
          <div className="order-2 lg:order-1 lg:col-span-5 flex flex-col items-center justify-center">
            {/* Desktop Full 360° Kinetic Sunflower Wheel */}
            <div className="hidden lg:flex items-center justify-center">
              {renderSunflowerWheel("desktop")}
            </div>

            {/* Mobile Detached Half-Sunflower Rotary Arch (Left Prev, Top-Center Active, Right Next) */}
            <div className="lg:hidden w-full flex flex-col items-center pt-1">
              <div className="relative h-[222px] w-full max-w-[348px] overflow-hidden border-b-[1.5px] border-[var(--nb-border)] flex justify-center">
                <div className="relative top-[18px] shrink-0">
                  {renderSunflowerWheel("mobile")}
                </div>
              </div>
              <p className="mt-2.5 text-[12px] font-medium text-[var(--nb-ink-muted)] text-center">
                Touchez un portrait à gauche ou à droite pour faire tourner le tournesol
              </p>
            </div>
          </div>

          {/* DRAGGABLE 3D FAN QUOTE STACK — Top on Mobile, Right on Desktop */}
          <div className="order-1 lg:order-2 lg:col-span-7">
            <div className="relative h-[354px] sm:h-[340px] w-full">
              {STUDENT_REVIEWS.map((item, idx) => {
                const depth = (idx - activeIdx + count) % count;
                const isTop = depth === 0;

                const stackConfig = [
                  { x: 0, y: 0, rotate: 0, scale: 1, zIndex: 40, opacity: 1 },
                  { x: 14, y: 12, rotate: 3.4, scale: 0.96, zIndex: 30, opacity: 0.92 },
                  { x: -12, y: 22, rotate: -3.2, scale: 0.92, zIndex: 20, opacity: 0.8 },
                  { x: 8, y: 30, rotate: 2, scale: 0.88, zIndex: 10, opacity: 0.6 },
                ][depth];

                return (
                  <motion.div
                    key={item.id}
                    animate={{
                      x: stackConfig.x,
                      y: stackConfig.y,
                      rotate: stackConfig.rotate,
                      scale: stackConfig.scale,
                      opacity: stackConfig.opacity,
                    }}
                    style={{ zIndex: stackConfig.zIndex }}
                    transition={
                      reduced
                        ? { duration: 0.15 }
                        : {
                            type: "spring",
                            stiffness: 255,
                            damping: 24,
                            mass: 0.72,
                          }
                    }
                    drag={isTop && !reduced ? "x" : false}
                    dragConstraints={{ left: 0, right: 0 }}
                    dragElastic={0.45}
                    onDragEnd={isTop ? handleCardDragEnd : undefined}
                    whileDrag={isTop ? { scale: 1.02, rotate: -2 } : undefined}
                    onClick={!isTop ? () => selectShortestPath(idx) : undefined}
                    className={`absolute inset-x-0 top-0 select-none ${
                      isTop ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
                    }`}
                  >
                    {/* Colored Offset Backplate */}
                    <div
                      aria-hidden="true"
                      style={{ backgroundColor: item.accentBg }}
                      className="absolute inset-0 translate-x-[7px] translate-y-[7px] rounded-[18px] border-[1.5px] border-[var(--nb-border)] pointer-events-none"
                    />

                    <article className="relative rounded-[18px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] p-6 sm:p-8 flex flex-col justify-between gap-6 min-h-[304px] sm:min-h-[296px]">
                      <div className="space-y-4">
                        {/* Clean Unboxed Editorial Outcome Line (Zero Pill Clutter) */}
                        <div className="flex items-center justify-between gap-3 text-[12.5px] font-bold">
                          <span className="inline-flex items-center gap-2 text-[var(--nb-ink)]">
                            <span
                              aria-hidden="true"
                              style={{ backgroundColor: item.accentBg }}
                              className="h-3 w-3 rounded-[3px] border border-[var(--nb-border)] shrink-0"
                            />
                            <span className="tabular-nums">{item.outcome}</span>
                          </span>
                          <span className="text-[12px] font-semibold text-[var(--nb-ink-muted)] truncate">
                            {item.faculty}
                          </span>
                        </div>

                        <p className="text-[15.5px] sm:text-[17px] leading-[1.64] font-medium text-[var(--nb-ink)]">
                          &laquo; {item.quote} &raquo;
                        </p>
                      </div>

                      <div className="pt-4 border-t border-[var(--nb-border-soft)] flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <PortraitAvatar
                            src={item.avatar}
                            alt={item.author}
                            initials={item.initials}
                            sizeClass="h-12 w-12"
                          />
                          <div className="min-w-0">
                            <div className="font-extrabold text-[15px] text-[var(--nb-ink)] truncate">
                              {item.author}
                            </div>
                            <div className="text-[12.5px] text-[var(--nb-ink-muted)] truncate">
                              {item.role}
                            </div>
                          </div>
                        </div>

                        {isTop && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              goNext();
                            }}
                            aria-label="Passer au témoignage suivant"
                            className="shrink-0 h-10 px-3.5 rounded-[10px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] hover:bg-[var(--nb-lime)] text-[var(--nb-ink)] hover:text-[#17131F] text-[12.5px] font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            Suivant
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </article>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </SectionStageTransition>
    </section>
  );
};

```

## `src/components/landing/SupportContactModal.tsx`

```tsx
import React, { useCallback, useEffect, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Check, Copy, Mail, Phone, X } from "lucide-react";
import { DawJangDragonIcon, DawJangWordmark } from "./HippocampusLogo";
import { MOTION_EASE } from "./LandingMotionPrimitives";

export type SupportChannelFocus = "email" | "phone" | "all";

interface SupportContactModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  focusChannel?: SupportChannelFocus;
}

const SUPPORT_EMAIL = "dawjang608@gmail.com";
const SUPPORT_PHONE_DISPLAY = "+221 76 821 91 39";
const SUPPORT_PHONE_TEL = "+221768219139";
const SUPPORT_WHATSAPP_URL = "https://wa.me/221768219139";

export const SupportContactModal: React.FC<SupportContactModalProps> = ({
  open,
  onOpenChange,
  focusChannel = "all",
}) => {
  const reduced = Boolean(useReducedMotion());
  const [copiedField, setCopiedField] = useState<"email" | "phone" | null>(null);

  useEffect(() => {
    if (!open) {
      setCopiedField(null);
    }
  }, [open]);

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen && typeof document !== "undefined") {
        const active = document.activeElement;
        if (active instanceof HTMLElement && !active.closest('[role="dialog"]')) {
          active.blur();
        }
      }
      onOpenChange(nextOpen);
    },
    [onOpenChange]
  );

  const copyValue = async (field: "email" | "phone", value: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const helper = document.createElement("textarea");
        helper.value = value;
        helper.setAttribute("readonly", "");
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        document.execCommand("copy");
        document.body.removeChild(helper);
      }
      setCopiedField(field);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 2200);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleOpenChange}>
      <DialogPrimitive.Portal>
        {/* Crisp Velvet Plum Scrim */}
        <DialogPrimitive.Overlay className="fixed inset-0 z-[80] bg-[#0D0817]/78 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />

        <DialogPrimitive.Content
          className="fixed left-1/2 top-1/2 z-[90] w-[calc(100vw-1.5rem)] sm:w-[calc(100vw-3rem)] max-w-[500px] -translate-x-1/2 -translate-y-1/2 focus:outline-none"
          style={{
            fontFamily:
              "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
          }}
        >
          <motion.div
            initial={reduced ? undefined : { opacity: 0, y: 18, scale: 0.96 }}
            animate={reduced ? undefined : { opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.24, ease: MOTION_EASE }}
            className="relative"
          >
            {/* Signature Neon Acid Lime Offset Architectural Backplate */}
            <div
              aria-hidden="true"
              className="absolute inset-0 translate-x-[7px] translate-y-[7px] rounded-[18px] border-[1.5px] border-[#140E21] bg-[#D9FB52] pointer-events-none"
            />

            {/* Main Velvet Plum Neon Modal Frame */}
            <div className="relative overflow-hidden rounded-[18px] border-[1.5px] border-[#D9FB52]/75 bg-[#161024] text-[#FAF6EC] shadow-[0_24px_60px_rgba(8,5,16,0.55)]">
              {/* Crisp Top Neon Hairline */}
              <div
                aria-hidden="true"
                className="h-[3px] w-full bg-gradient-to-r from-[#D9FB52] via-[#F2644E] to-[#6D4AFF]"
              />

              {/* Header Band */}
              <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-white/12 flex items-start justify-between gap-4">
                <div className="space-y-2.5 min-w-0">
                  <div className="inline-flex items-center gap-2 text-[#FAF6EC]">
                    <DawJangDragonIcon className="h-7 w-7 shrink-0 text-[#D9FB52]" />
                    <DawJangWordmark
                      size="sm"
                      className="text-[#FAF6EC] [&_span]:text-[#FAF6EC]"
                    />
                  </div>

                  <DialogPrimitive.Title
                    className="text-[22px] sm:text-[25px] font-black leading-[1.08] tracking-[-0.03em] text-[#FAF6EC]"
                    style={{
                      fontFamily: "'Archivo', 'Plus Jakarta Sans', sans-serif",
                    }}
                  >
                    Support étudiant DawJang
                  </DialogPrimitive.Title>

                  <DialogPrimitive.Description className="text-[13.5px] leading-[1.55] text-[#BEB4D2]">
                    Une question sur vos QCM, l&apos;import de polycopiés ou votre
                    accès étudiant ? Contactez directement notre équipe.
                  </DialogPrimitive.Description>
                </div>

                <DialogPrimitive.Close
                  aria-label="Fermer la fenêtre de contact"
                  className="shrink-0 h-10 w-10 rounded-[10px] border-[1.5px] border-white/20 bg-[#231938] text-[#FAF6EC] hover:bg-[#D9FB52] hover:text-[#140E21] hover:border-[#D9FB52] inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D9FB52] focus-visible:outline-offset-2"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </DialogPrimitive.Close>
              </div>

              {/* Interactive Contact Channels */}
              <div className="p-5 sm:p-6 space-y-3">
                {/* Channel 1 — E-mail officiel (dawjang608@gmail.com) */}
                <div
                  className={`group rounded-[13px] border-[1.5px] transition-colors ${
                    focusChannel === "email"
                      ? "border-[#D9FB52] bg-[#211835]"
                      : "border-white/15 bg-[#1D152F] hover:border-[#D9FB52]/80"
                  }`}
                >
                  <div className="flex items-center gap-3 p-3.5">
                    <a
                      href={`mailto:${SUPPORT_EMAIL}`}
                      className="flex flex-1 items-center gap-3.5 min-w-0 focus-visible:outline-2 focus-visible:outline-[#D9FB52] focus-visible:outline-offset-2 rounded-[8px]"
                    >
                      <span className="h-11 w-11 rounded-[10px] border-[1.5px] border-[#140E21] bg-[#6D4AFF] text-[#FAF6EC] shadow-[3px_3px_0px_#140E21] inline-flex items-center justify-center shrink-0">
                        <Mail className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11.5px] font-semibold text-[#BEB4D2]">
                          E-mail direct
                        </span>
                        <span className="block text-[14.5px] sm:text-[15px] font-extrabold text-[#FAF6EC] group-hover:text-[#D9FB52] transition-colors truncate">
                          {SUPPORT_EMAIL}
                        </span>
                      </span>
                      <ArrowUpRight
                        className="h-4 w-4 shrink-0 text-[#BEB4D2] group-hover:text-[#D9FB52] transition-colors"
                        aria-hidden="true"
                      />
                    </a>

                    <button
                      type="button"
                      onClick={() => copyValue("email", SUPPORT_EMAIL)}
                      aria-label="Copier l'adresse e-mail dawjang608@gmail.com"
                      className={`shrink-0 h-10 px-3 rounded-[9px] border-[1.5px] text-[12px] font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D9FB52] focus-visible:outline-offset-2 ${
                        copiedField === "email"
                          ? "border-[#D9FB52] bg-[#D9FB52] text-[#140E21]"
                          : "border-white/20 bg-[#140E21] text-[#FAF6EC] hover:border-[#D9FB52] hover:text-[#D9FB52]"
                      }`}
                    >
                      {copiedField === "email" ? (
                        <>
                          <Check className="h-3.5 w-3.5 stroke-[2.8]" aria-hidden="true" />
                          <span>Copié</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copier</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Channel 2 — Téléphone direct */}
                <div
                  className={`group rounded-[13px] border-[1.5px] transition-colors ${
                    focusChannel === "phone"
                      ? "border-[#D9FB52] bg-[#211835]"
                      : "border-white/15 bg-[#1D152F] hover:border-[#F2644E]/85"
                  }`}
                >
                  <div className="flex items-center gap-3 p-3.5">
                    <a
                      href={`tel:${SUPPORT_PHONE_TEL}`}
                      className="flex flex-1 items-center gap-3.5 min-w-0 focus-visible:outline-2 focus-visible:outline-[#D9FB52] focus-visible:outline-offset-2 rounded-[8px]"
                    >
                      <span className="h-11 w-11 rounded-[10px] border-[1.5px] border-[#140E21] bg-[#F2644E] text-[#140E21] shadow-[3px_3px_0px_#140E21] inline-flex items-center justify-center shrink-0">
                        <Phone className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[11.5px] font-semibold text-[#BEB4D2]">
                          Téléphone
                        </span>
                        <span
                          className="block text-[14.5px] sm:text-[15px] font-extrabold text-[#FAF6EC] group-hover:text-[#D9FB52] transition-colors tabular-nums truncate"
                          style={{
                            fontFamily:
                              "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
                          }}
                        >
                          {SUPPORT_PHONE_DISPLAY}
                        </span>
                      </span>
                      <ArrowUpRight
                        className="h-4 w-4 shrink-0 text-[#BEB4D2] group-hover:text-[#D9FB52] transition-colors"
                        aria-hidden="true"
                      />
                    </a>

                    <button
                      type="button"
                      onClick={() => copyValue("phone", SUPPORT_PHONE_DISPLAY)}
                      aria-label="Copier le numéro de téléphone"
                      className={`shrink-0 h-10 px-3 rounded-[9px] border-[1.5px] text-[12px] font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D9FB52] focus-visible:outline-offset-2 ${
                        copiedField === "phone"
                          ? "border-[#D9FB52] bg-[#D9FB52] text-[#140E21]"
                          : "border-white/20 bg-[#140E21] text-[#FAF6EC] hover:border-[#D9FB52] hover:text-[#D9FB52]"
                      }`}
                    >
                      {copiedField === "phone" ? (
                        <>
                          <Check className="h-3.5 w-3.5 stroke-[2.8]" aria-hidden="true" />
                          <span>Copié</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Copier</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Channel 3 — WhatsApp direct (Official WhatsApp Logo) */}
                <a
                  href={SUPPORT_WHATSAPP_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex items-center gap-3.5 p-3.5 rounded-[13px] border-[1.5px] border-white/15 bg-[#1D152F] hover:bg-[#D9FB52] hover:border-[#D9FB52] hover:text-[#140E21] transition-colors focus-visible:outline-2 focus-visible:outline-[#D9FB52] focus-visible:outline-offset-2"
                >
                  <span className="h-11 w-11 rounded-[10px] border-[1.5px] border-[#140E21] bg-[#D9FB52] text-[#140E21] group-hover:bg-[#140E21] group-hover:text-[#D9FB52] shadow-[3px_3px_0px_#140E21] inline-flex items-center justify-center shrink-0 transition-colors">
                    <svg
                      className="h-5 w-5"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M12.031 2C6.506 2 2.012 6.494 2.012 12.019c0 1.766.461 3.49 1.337 5.008L2 22l5.108-1.34a9.97 9.97 0 0 0 4.923 1.298h.004c5.523 0 10.017-4.494 10.017-10.02C22.052 6.494 17.556 2 12.031 2zm0 18.268h-.003a8.31 8.31 0 0 1-4.234-1.158l-.304-.18-3.031.795.809-2.956-.198-.315a8.273 8.273 0 0 1-1.272-4.435c0-4.581 3.729-8.31 8.315-8.31 2.22 0 4.307.865 5.875 2.435a8.26 8.26 0 0 1 2.434 5.877c-.002 4.581-3.731 8.31-8.386 8.247zm4.557-6.224c-.25-.125-1.477-.729-1.706-.812-.229-.083-.396-.125-.562.125-.167.25-.645.812-.791.979-.146.167-.291.188-.541.063-.25-.125-1.055-.389-2.01-1.24-.743-.662-1.245-1.48-1.391-1.73-.146-.25-.016-.385.11-.51.112-.111.25-.291.375-.437.125-.146.167-.25.25-.416.083-.167.042-.312-.021-.437-.062-.125-.562-1.354-.77-1.854-.203-.487-.41-.421-.562-.429l-.479-.008c-.167 0-.437.062-.666.312-.229.25-.874.854-.874 2.083 0 1.229.895 2.416 1.02 2.583.125.167 1.762 2.69 4.268 3.772.596.257 1.061.411 1.424.526.598.19 1.143.163 1.573.099.48-.072 1.477-.604 1.686-1.187.208-.583.208-1.083.146-1.187-.063-.104-.229-.167-.479-.292z" />
                    </svg>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11.5px] font-semibold text-[#BEB4D2] group-hover:text-[#140E21]/75 transition-colors">
                      Discussion instantanée
                    </span>
                    <span className="block text-[14.5px] sm:text-[15px] font-extrabold text-[#FAF6EC] group-hover:text-[#140E21] transition-colors">
                      Ouvrir WhatsApp DawJang
                    </span>
                  </span>
                  <ArrowUpRight
                    className="h-4 w-4 shrink-0 text-[#D9FB52] group-hover:text-[#140E21] transition-colors"
                    aria-hidden="true"
                  />
                </a>
              </div>

              {/* Clean Footer Action Row */}
              <div className="px-5 sm:px-6 py-4 border-t border-white/12 bg-[#120D1E] flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-[12px] text-[#BEB4D2]">
                  Équipe DawJang · Assistance 7j/7 pour vos examens
                </p>
                <DialogPrimitive.Close className="min-h-[42px] px-5 rounded-[10px] border-[1.5px] border-[#140E21] bg-[#D9FB52] text-[#140E21] hover:bg-[#E5FF75] font-extrabold text-[13.5px] shadow-[3px_3px_0px_#F2644E] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none transition-transform cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#FAF6EC] focus-visible:outline-offset-2">
                  Fermer
                </DialogPrimitive.Close>
              </div>
            </div>
          </motion.div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};

```

## `src/pages/Tarifs.tsx`

```tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  Coins,
  CreditCard,
  Layers,
  Menu,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import "@/styles/landing.css";
import { supabase } from "@/integrations/supabase/client";
import { ChariowCheckoutModal } from "@/components/checkout/ChariowCheckoutModal";
import {
  PlanTierIconBadge,
  getActivePlanBadge,
  type PlanBadgeTier,
} from "@/components/UserAvatar";
import {
  DawJangDragonIcon,
  DawJangWordmark,
} from "@/components/landing/HippocampusLogo";
import { DesktopCursorReticle } from "@/components/landing/LandingMotionPrimitives";
import { PricingPrismCanvas } from "@/components/pricing/PricingPrismCanvas";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useTheme } from "@/components/ThemeProvider";
import {
  PRICING_CATALOG,
  computeSemesterSavings,
  formatXof,
  getMaxSemesterDiscountPercent,
  isPaidSku,
  type CatalogSku,
  type PaidSku,
} from "@/config/pricingCatalog";

type BillingMode = "monthly" | "semester";
type TierCode = "gratuit" | "taoiste" | "napoleon";

interface TierPerk {
  lead: string;
  detail: string;
}

interface TierDefinition {
  code: TierCode;
  indexLabel: string;
  badgeTier: PlanBadgeTier;
  name: string;
  headerBand: string;
  subtitle: string;
  monthlySku: CatalogSku;
  semesterSku: CatalogSku;
  variant: "atelier" | "recommended" | "sovereign";
  ctaLabel: string;
  perks: TierPerk[];
}

interface MatrixRow {
  id: string;
  category: string;
  feature: string;
  gratuit: string;
  taoiste: string;
  napoleon: string;
  identical?: boolean;
}

const TIER_DEFINITIONS: TierDefinition[] = [
  {
    code: "gratuit",
    indexLabel: "01",
    badgeTier: "STD",
    name: "Initié",
    headerBand: "ACCÈS DÉCOUVERTE",
    subtitle: "Explorez l'atelier sur vos premiers polycopiés sans engagement.",
    monthlySku: "gratuit",
    semesterSku: "gratuit",
    variant: "atelier",
    ctaLabel: "Démarrer gratuitement",
    perks: [
      {
        lead: "Import découverte de vos supports",
        detail: "Testez vos PDF et photos de cours directement dans le studio.",
      },
      {
        lead: "Premiers QCM & Flashcards FSRS",
        detail: "Découvrez le moteur de mémorisation espacée à votre rythme.",
      },
      {
        lead: "Planning & suivi de maîtrise",
        detail: "Visualisez vos chapitres consolidés et ceux à revoir.",
      },
      {
        lead: "Synchronisation cloud gratuite",
        detail: "Retrouvez votre travail sur ordinateur comme sur mobile.",
      },
    ],
  },
  {
    code: "taoiste",
    indexLabel: "02",
    badgeTier: "PRO",
    name: "Taoïste",
    headerBand: "RECOMMANDÉ · LE PLUS CHOISI",
    subtitle: "L'équilibre parfait pour tenir le rythme sur tout le semestre.",
    monthlySku: "taoiste_monthly",
    semesterSku: "taoiste_semester",
    variant: "recommended",
    ctaLabel: "Activer Taoïste",
    perks: [
      {
        lead: "Volume IA calibré pour la faculté",
        detail: "600 crédits sur 30 jours ou 4 000 crédits sur 180 jours.",
      },
      {
        lead: "Tous les modes d'entraînement",
        detail: "QCM illimités, Mode Examen chrono, Textes à trous & FSRS.",
      },
      {
        lead: "Synthèses & fiches structurées",
        detail: "Condensez des cours denses en fiches hiérarchisées claires.",
      },
      {
        lead: "Duels & ciblage des lacunes",
        detail: "Repérez vos notions fragiles avant le jour de l'épreuve.",
      },
      {
        lead: "Paiement local instantané",
        detail: "Wave, Orange Money, Free Money ou Carte — zéro prélèvement auto.",
      },
    ],
  },
  {
    code: "napoleon",
    indexLabel: "03",
    badgeTier: "MAJOR",
    name: "Napoléon",
    headerBand: "MAJOR DE PROMOTION",
    subtitle: "Puissance maximale pour concours, médecine et partiels lourds.",
    monthlySku: "napoleon_monthly",
    semesterSku: "napoleon_semester",
    variant: "sovereign",
    ctaLabel: "Passer en Napoléon",
    perks: [
      {
        lead: "Capacité IA étendue haute intensité",
        detail: "1 800 crédits sur 30 jours ou 12 000 crédits sur 180 jours.",
      },
      {
        lead: "Traitement prioritaire grands dossiers",
        detail: "File serveur dédiée pour les polycopiés volumineux et annales.",
      },
      {
        lead: "Examens blancs longs corrigés",
        detail: "Corrections détaillées notion par notion en conditions réelles.",
      },
      {
        lead: "Exports de fiches & banque enrichie",
        detail: "Préparez vos révisions finales sans aucune limite de format.",
      },
      {
        lead: "Support prioritaire direct",
        detail: "Accompagnement rapide et renouvellement sans interruption.",
      },
    ],
  },
];

const MATRIX_ROWS: MatrixRow[] = [
  {
    id: "credits-m",
    category: "Capacité IA",
    feature: "Crédits IA inclus (cycle mensuel 30 j)",
    gratuit: "Quotas découverte",
    taoiste: "600 crédits",
    napoleon: "1 800 crédits",
  },
  {
    id: "credits-s",
    category: "Capacité IA",
    feature: "Crédits IA inclus (cycle semestriel 180 j)",
    gratuit: "—",
    taoiste: "4 000 crédits",
    napoleon: "12 000 crédits",
  },
  {
    id: "import",
    category: "Studio de cours",
    feature: "Import PDF, Word, captures et notes manuscrites",
    gratuit: "Limité",
    taoiste: "Complet",
    napoleon: "Prioritaire + dossiers lourds",
  },
  {
    id: "formats",
    category: "Entraînement",
    feature: "QCM, Flashcards FSRS, Textes à trous & Mode Examen",
    gratuit: "Découverte",
    taoiste: "Complet",
    napoleon: "Complet + Examens blancs longs",
  },
  {
    id: "synthese",
    category: "Synthèse",
    feature: "Fiches structurées, schémas et résumés haute densité",
    gratuit: "Basique",
    taoiste: "Avancé",
    napoleon: "Analyse approfondie prioritaire",
  },
  {
    id: "priority",
    category: "Performance",
    feature: "Vitesse de traitement et file d'attente serveur",
    gratuit: "Standard",
    taoiste: "Rapide",
    napoleon: "Prioritaire dédiée",
  },
  {
    id: "duels",
    category: "Progression",
    feature: "Planning adaptatif, Duels et statistiques de rétention",
    gratuit: "Inclus",
    taoiste: "Inclus",
    napoleon: "Inclus",
    identical: true,
  },
  {
    id: "payment",
    category: "Facturation",
    feature: "Wave, Orange Money, Free Money & Carte via Chariow",
    gratuit: "Aucun paiement",
    taoiste: "Activation instantanée",
    napoleon: "Activation instantanée",
  },
];

const CREDIT_ESTIMATES = [
  {
    id: "qcm",
    label: "Séries QCM",
    metric: "~100",
    unit: "séries générées",
    detail:
      "Enchaînez des entraînements ciblés sur vos chapitres sensibles la semaine des contrôles.",
  },
  {
    id: "syntheses",
    label: "Synthèses & Fiches",
    metric: "~25",
    unit: "cours condensés",
    detail:
      "Transformez des polycopiés de 30 à 60 pages en fiches structurées prêtes à mémoriser.",
  },
  {
    id: "examens",
    label: "Examens blancs",
    metric: "~10",
    unit: "épreuves complètes",
    detail:
      "Simulez les conditions réelles d'un partiel chronométré avec correction détaillée.",
  },
] as const;

const FAQ_ITEMS = [
  {
    q: "Quels moyens de paiement sont acceptés ?",
    a: "Les règlements passent par Chariow (certifié PCI-DSS). Vous pouvez régler en quelques secondes via Wave, Orange Money, Free Money ou carte bancaire Visa/Mastercard, directement en FCFA.",
  },
  {
    q: "Y a-t-il un prélèvement automatique caché à la fin du mois ?",
    a: "Jamais. Chaque achat crédite exactement 30 jours (Mensuel) ou 180 jours (Semestriel) sur votre compte. À l'échéance, vous choisissez librement de renouveler ou non.",
  },
  {
    q: "Comment fonctionne la recharge de +500 crédits IA ?",
    a: "Les crédits additionnels s'ajoutent immédiatement à votre solde dès validation du paiement, sans modifier votre formule actuelle. Idéal pour un pic de révisions avant les partiels.",
  },
  {
    q: "Puis-je passer de Taoïste à Napoléon en cours de semestre ?",
    a: "Oui, à tout moment depuis cette page ou votre espace Abonnement. Votre nouvelle capacité et vos crédits sont activés instantanément après confirmation.",
  },
  {
    q: "Mes cours et flashcards restent-ils synchronisés sur mobile ?",
    a: "Oui. Votre bibliothèque, vos séries QCM et vos intervalles FSRS sont synchronisés en temps réel entre ordinateur, tablette et téléphone.",
  },
];

const NEO_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Character-by-character split-flap mechanical odometer for FCFA prices.
 * Every digit flips vertically with staggered spring physics when switching billing cycles.
 */
const NeoMechanicalPrice: React.FC<{
  amountXof: number;
  inkClass: string;
  currencyClass: string;
}> = ({ amountXof, inkClass, currencyClass }) => {
  const formatted =
    amountXof === 0
      ? "0"
      : amountXof.toLocaleString("fr-FR").replace(/\u202f/g, " ");
  const chars = formatted.split("");

  return (
    <div
      className="inline-flex items-baseline gap-2"
      aria-label={`${formatted} FCFA`}
    >
      <div
        className={`nb-display inline-flex items-baseline tabular-nums text-[44px] sm:text-[50px] leading-none ${inkClass}`}
      >
        {chars.map((char, idx) => (
          <span
            key={`${idx}-${chars.length}`}
            className={`relative inline-block overflow-hidden align-bottom ${
              char === " " ? "w-[0.26em]" : "min-w-[0.58em]"
            }`}
            style={{ height: "1.06em" }}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={`${idx}-${char}`}
                initial={{ y: "92%", opacity: 0, rotateX: -55 }}
                animate={{ y: "0%", opacity: 1, rotateX: 0 }}
                exit={{ y: "-92%", opacity: 0, rotateX: 55 }}
                transition={{
                  duration: 0.38,
                  delay: idx * 0.032,
                  ease: NEO_EASE,
                }}
                className="inline-block"
              >
                {char === " " ? "\u00A0" : char}
              </motion.span>
            </AnimatePresence>
          </span>
        ))}
      </div>
      <span
        className={`nb-mono text-[13px] font-bold uppercase tracking-[0.12em] ${currencyClass}`}
      >
        FCFA
      </span>
    </div>
  );
};

/**
 * Kinetic rolling-arrow icon used inside tactile Neo CTA buttons.
 */
const KineticArrow: React.FC = () => (
  <span
    aria-hidden="true"
    className="relative inline-flex h-4 w-4 shrink-0 overflow-hidden"
  >
    <ArrowRight className="h-4 w-4 transition-transform duration-300 ease-out group-hover/cta:translate-x-5" />
    <ArrowRight className="absolute inset-0 h-4 w-4 -translate-x-5 transition-transform duration-300 ease-out group-hover/cta:translate-x-0" />
  </span>
);

interface NeoPlanCardProps {
  tier: TierDefinition;
  billing: BillingMode;
  isDark: boolean;
  isActivePlan: boolean;
  hoveredTier: TierCode | null;
  onHoverChange: (code: TierCode | null) => void;
  onSelect: (tier: TierDefinition) => void;
}

const NeoPlanCard: React.FC<NeoPlanCardProps> = ({
  tier,
  billing,
  isDark,
  isActivePlan,
  hoveredTier,
  onHoverChange,
  onSelect,
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [pointerInside, setPointerInside] = useState(false);

  const sku = billing === "semester" ? tier.semesterSku : tier.monthlySku;
  const offer = PRICING_CATALOG[sku];
  const isFree = tier.code === "gratuit";
  const isRecommended = tier.variant === "recommended";
  const isSovereign = tier.variant === "sovereign";

  const isThisHovered = hoveredTier === tier.code;
  const isAnotherHovered = hoveredTier !== null && hoveredTier !== tier.code;

  const savings =
    tier.code === "taoiste" || tier.code === "napoleon"
      ? computeSemesterSavings(tier.code)
      : null;

  const creditGaugePct = useMemo(() => {
    if (isFree) return 16;
    if (tier.code === "taoiste") return billing === "semester" ? 72 : 34;
    return billing === "semester" ? 100 : 54;
  }, [billing, isFree, tier.code]);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const el = cardRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
      el.style.setProperty("--my", `${e.clientY - rect.top}px`);
    },
    []
  );

  // Neo structural color architecture
  const cardSurfaceClass = isSovereign
    ? "bg-[#1B1429] text-[#FAF6EC] border-[#1B1429] dark:border-[#FAF6EC]/70"
    : isRecommended
      ? "bg-[var(--nb-surface)] text-[var(--nb-ink)] border-[var(--nb-border)]"
      : "bg-[var(--nb-surface)] text-[var(--nb-ink)] border-[var(--nb-border)]";

  const shadowValue = useMemo(() => {
    if (isRecommended) {
      return isThisHovered
        ? "10px 10px 0px #6D4AFF"
        : "7px 7px 0px #6D4AFF";
    }
    if (isSovereign) {
      return isThisHovered
        ? "10px 10px 0px #F2644E"
        : "6px 6px 0px #F2644E";
    }
    if (isDark) {
      return isThisHovered
        ? "8px 8px 0px #D9FB52"
        : "4px 4px 0px rgba(247,244,236,0.38)";
    }
    return isThisHovered
      ? "8px 8px 0px #1B1429"
      : "4px 4px 0px #1B1429";
  }, [isDark, isRecommended, isSovereign, isThisHovered]);

  const sheenTint = isSovereign
    ? "rgba(217, 251, 82, 0.1)"
    : isRecommended
      ? isDark
        ? "rgba(133, 102, 255, 0.16)"
        : "rgba(109, 74, 255, 0.08)"
      : isDark
        ? "rgba(217, 251, 82, 0.07)"
        : "rgba(27, 20, 41, 0.045)";

  const headerBandClass = isRecommended
    ? "bg-[#D9FB52] text-[#17131F] border-b-[1.5px] border-[#1B1429]"
    : isSovereign
      ? "bg-[#F2644E] text-[#17131F] border-b-[1.5px] border-[#1B1429]"
      : "bg-[var(--nb-surface-alt)] text-[var(--nb-ink-muted)] border-b-[1.5px] border-[var(--nb-border)]";

  const ctaButtonClass = isRecommended
    ? "nb-btn-primary w-full justify-between"
    : isSovereign
      ? "nb-btn-lime w-full justify-between"
      : "nb-btn-secondary w-full justify-between";

  return (
    <motion.article
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerEnter={() => {
        setPointerInside(true);
        onHoverChange(tier.code);
      }}
      onPointerLeave={() => {
        setPointerInside(false);
        onHoverChange(null);
      }}
      onFocus={() => onHoverChange(tier.code)}
      onBlur={() => onHoverChange(null)}
      initial={{ opacity: 0, y: 24 }}
      animate={{
        opacity: isAnotherHovered ? 0.86 : 1,
        y: isRecommended
          ? isThisHovered
            ? -18
            : -12
          : isThisHovered
            ? -6
            : 0,
      }}
      transition={{ duration: 0.34, ease: NEO_EASE }}
      style={{ boxShadow: shadowValue }}
      className={`relative flex flex-col justify-between overflow-hidden rounded-[18px] border-[1.5px] transition-[box-shadow,border-color] duration-200 ${cardSurfaceClass}`}
    >
      {/* Pointer-tracked subtle kinetic sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-200"
        style={{
          opacity: pointerInside ? 1 : 0,
          background: `radial-gradient(340px circle at var(--mx, 50%) var(--my, 15%), ${sheenTint}, transparent 68%)`,
        }}
      />

      {/* Integrated Structural Neo Header Band (zero floating pills) */}
      <div
        className={`relative z-10 flex items-center justify-between px-6 py-3 ${headerBandClass}`}
      >
        <div className="flex items-center gap-2.5">
          <span className="nb-mono text-[11px] font-extrabold tracking-[0.14em] opacity-75">
            {tier.indexLabel}
          </span>
          <span className="nb-mono text-[11px] font-extrabold uppercase tracking-[0.13em]">
            {tier.headerBand}
          </span>
        </div>
        {isActivePlan ? (
          <span className="nb-mono rounded-[6px] border border-current px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.1em]">
            Plan actif
          </span>
        ) : (
          <PlanTierIconBadge tier={tier.badgeTier} size="xs" />
        )}
      </div>

      {/* Main Card Content */}
      <div className="relative z-10 flex flex-1 flex-col justify-between p-6 sm:p-7">
        <div>
          {/* Plan Title & Pitch */}
          <div className="flex items-baseline justify-between gap-3">
            <h2
              className={`nb-display text-[30px] sm:text-[34px] leading-none ${
                isSovereign ? "text-[#FAF6EC]" : "text-[var(--nb-ink)]"
              }`}
            >
              {tier.name}
            </h2>
            {billing === "semester" && savings && savings.savedXof > 0 && (
              <motion.span
                key={`save-${tier.code}-${billing}`}
                initial={{ scale: 0.8, opacity: 0, rotate: -6 }}
                animate={{ scale: 1, opacity: 1, rotate: -2 }}
                transition={{ type: "spring", stiffness: 460, damping: 24 }}
                className="nb-mono inline-flex items-center rounded-[7px] border-[1.5px] border-[#1B1429] bg-[#D9FB52] px-2.5 py-1 text-[11px] font-extrabold text-[#17131F]"
              >
                -{savings.discountPercent} %
              </motion.span>
            )}
          </div>

          <p
            className={`mt-2.5 text-[14.5px] leading-relaxed ${
              isSovereign ? "text-[#BEB4D2]" : "text-[var(--nb-ink-muted)]"
            }`}
          >
            {tier.subtitle}
          </p>

          {/* Price Theater Block */}
          <div
            className={`mt-6 rounded-[14px] border-[1.5px] p-4 sm:p-5 ${
              isSovereign
                ? "border-[#FAF6EC]/18 bg-[#261D38]"
                : isRecommended
                  ? "border-[var(--nb-border)] bg-[var(--nb-lavender)]"
                  : "border-[var(--nb-border-soft)] bg-[var(--nb-surface-alt)]"
            }`}
          >
            {/* Crossed-out 6-month anchor when Semester is active */}
            <div className="min-h-[20px]">
              <AnimatePresence mode="wait">
                {billing === "semester" && savings && savings.savedXof > 0 ? (
                  <motion.div
                    key="anchor-strike"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.24, ease: NEO_EASE }}
                    className="flex items-center justify-between gap-2 text-[12px]"
                  >
                    <span
                      className={`nb-mono line-through opacity-65 ${
                        isSovereign ? "text-[#BEB4D2]" : "text-[var(--nb-ink-muted)]"
                      }`}
                    >
                      {formatXof(savings.sixMonthsAtMonthlyXof)}
                    </span>
                    <span
                      className={`nb-mono font-bold ${
                        isSovereign
                          ? "text-[#D9FB52]"
                          : "text-[#6D4AFF] dark:text-[#D9FB52]"
                      }`}
                    >
                      Économisez {formatXof(savings.savedXof)}
                    </span>
                  </motion.div>
                ) : (
                  <motion.div
                    key="cycle-caption"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className={`nb-mono text-[11px] font-bold uppercase tracking-[0.12em] ${
                      isSovereign ? "text-[#BEB4D2]" : "text-[var(--nb-ink-muted)]"
                    }`}
                  >
                    {isFree ? "Gratuit à vie" : "Paiement ponctuel · 30 jours"}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="mt-2">
              <NeoMechanicalPrice
                amountXof={offer.amountXof}
                inkClass={isSovereign ? "text-[#FAF6EC]" : "text-[var(--nb-ink)]"}
                currencyClass={
                  isSovereign ? "text-[#D9FB52]" : "text-[var(--nb-ink-muted)]"
                }
              />
            </div>

            {/* Animated Credits Capacity Bar */}
            <div className="mt-4 pt-3.5 border-t border-current/12">
              <div className="flex items-center justify-between gap-2 text-[12.5px]">
                <span
                  className={`inline-flex items-center gap-1.5 font-bold ${
                    isSovereign
                      ? "text-[#D9FB52]"
                      : isRecommended
                        ? "text-[#6D4AFF] dark:text-[#D9FB52]"
                        : "text-[var(--nb-ink)]"
                  }`}
                >
                  <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                  {offer.creditsGranted > 0
                    ? `+${offer.creditsGranted
                        .toLocaleString("fr-FR")
                        .replace(/\u202f/g, " ")} crédits IA`
                    : "Quotas découverte"}
                </span>
                <span
                  className={`nb-mono text-[11px] font-semibold ${
                    isSovereign ? "text-[#BEB4D2]" : "text-[var(--nb-ink-muted)]"
                  }`}
                >
                  {isFree
                    ? "Sans carte"
                    : billing === "semester" && savings
                      ? `~${formatXof(savings.monthlyEquivalentXof)}/mois`
                      : "30 jours d'accès"}
                </span>
              </div>

              <div
                aria-hidden="true"
                className={`mt-2 h-2 w-full overflow-hidden rounded-full border ${
                  isSovereign
                    ? "border-[#FAF6EC]/25 bg-[#120E1B]"
                    : "border-[var(--nb-border)] bg-[var(--nb-surface)]"
                }`}
              >
                <motion.div
                  initial={false}
                  animate={{ width: `${creditGaugePct}%` }}
                  transition={{ duration: 0.48, ease: NEO_EASE }}
                  className={`h-full rounded-full ${
                    isSovereign
                      ? "bg-[#D9FB52]"
                      : isRecommended
                        ? "bg-[#6D4AFF] dark:bg-[#D9FB52]"
                        : "bg-[var(--nb-ink-muted)]"
                  }`}
                />
              </div>
            </div>
          </div>

          {/* Elevated Two-Layer Scannable Perks */}
          <ul className="mt-6 space-y-3.5">
            {tier.perks.map((perk) => (
              <li
                key={perk.lead}
                className="group/perk flex items-start gap-3"
              >
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border-[1.5px] transition-transform duration-200 group-hover/perk:scale-110 group-hover/perk:-rotate-6 ${
                    isSovereign
                      ? "border-[#D9FB52] bg-[#D9FB52] text-[#17131F]"
                      : isRecommended
                        ? "border-[#1B1429] bg-[#6D4AFF] text-white dark:border-[#D9FB52] dark:bg-[#D9FB52] dark:text-[#17131F]"
                        : "border-[var(--nb-border)] bg-[var(--nb-surface-alt)] text-[var(--nb-ink)]"
                  }`}
                >
                  <Check className="h-3 w-3 stroke-[3]" />
                </span>
                <div className="min-w-0">
                  <div
                    className={`text-[14px] font-bold leading-snug ${
                      isSovereign ? "text-[#FAF6EC]" : "text-[var(--nb-ink)]"
                    }`}
                  >
                    {perk.lead}
                  </div>
                  <div
                    className={`mt-0.5 text-[12.5px] leading-snug ${
                      isSovereign
                        ? "text-[#BEB4D2]"
                        : "text-[var(--nb-ink-muted)]"
                    }`}
                  >
                    {perk.detail}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* Tactile Neo CTA */}
        <div className="mt-8 pt-2">
          <button
            type="button"
            onClick={() => onSelect(tier)}
            className={`group/cta ${ctaButtonClass}`}
          >
            <span>
              {isActivePlan && !isFree
                ? `Prolonger ${tier.name}`
                : tier.ctaLabel}
            </span>
            <KineticArrow />
          </button>

          <p
            className={`mt-3 text-center text-[12px] font-medium ${
              isSovereign ? "text-[#BEB4D2]" : "text-[var(--nb-ink-muted)]"
            }`}
          >
            {isFree
              ? "Prêt en 30 secondes · aucune carte bancaire"
              : "Activation immédiate après validation Chariow"}
          </p>
        </div>
      </div>
    </motion.article>
  );
};

export default function Tarifs() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { resolvedMode } = useTheme();
  const isDark = resolvedMode === "dark";

  const [billing, setBilling] = useState<BillingMode>("semester");
  const [hoveredTier, setHoveredTier] = useState<TierCode | null>(null);
  const [mobileTier, setMobileTier] = useState<TierCode>("taoiste");
  const [mobileMatrixTier, setMobileMatrixTier] = useState<TierCode>("taoiste");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [showDiffsOnly, setShowDiffsOnly] = useState(false);
  const [activeCreditTab, setActiveCreditTab] =
    useState<(typeof CREDIT_ESTIMATES)[number]["id"]>("qcm");
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  // Real auth & plan state
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userPlanBadge, setUserPlanBadge] = useState<PlanBadgeTier>(
    () => getActivePlanBadge().tier
  );
  const [currentPlanCode, setCurrentPlanCode] = useState<string | null>(null);
  const [currentExpiresAt, setCurrentExpiresAt] = useState<string | null>(null);

  // Chariow Checkout modal
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [selectedSku, setSelectedSku] = useState<PaidSku | null>(null);

  // Touch swipe tracking for mobile tier deck
  const swipeStartX = useRef<number | null>(null);

  const maxDiscount = useMemo(() => getMaxSemesterDiscountPercent(), []);
  const maxSavingsXof = useMemo(
    () => computeSemesterSavings("napoleon").savedXof,
    []
  );
  const creditsOffer = PRICING_CATALOG.credits_500;

  useEffect(() => {
    let active = true;

    const loadSession = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!active) return;

      const user = session?.user ?? null;
      setIsSignedIn(Boolean(user));
      setUserEmail(user?.email ?? null);
      setUserPlanBadge(getActivePlanBadge().tier);

      if (user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("plan, plan_expires_at")
          .eq("id", user.id)
          .maybeSingle();

        if (active && profile) {
          setCurrentPlanCode(profile.plan ?? null);
          setCurrentExpiresAt(profile.plan_expires_at ?? null);
        }
      }
    };

    void loadSession();

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        const user = session?.user ?? null;
        setIsSignedIn(Boolean(user));
        setUserEmail(user?.email ?? null);
        setUserPlanBadge(getActivePlanBadge().tier);
        if (!user) {
          setCurrentPlanCode(null);
          setCurrentExpiresAt(null);
        }
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  // Auto-open Chariow checkout if redirected back from /auth?next=/tarifs&sku=...
  useEffect(() => {
    const skuParam = searchParams.get("sku");
    if (!skuParam || !isPaidSku(skuParam)) return;
    if (!isSignedIn) return;

    setSelectedSku(skuParam);
    setCheckoutOpen(true);

    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("sku");
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, isSignedIn, setSearchParams]);

  const handleSelectPaidSku = useCallback(
    (sku: PaidSku) => {
      if (!isSignedIn) {
        navigate(
          `/auth?mode=signup&next=${encodeURIComponent(
            `/tarifs?sku=${sku}`
          )}&sku=${encodeURIComponent(sku)}`
        );
        return;
      }
      setSelectedSku(sku);
      setCheckoutOpen(true);
    },
    [isSignedIn, navigate]
  );

  const handleSelectTier = useCallback(
    (tier: TierDefinition) => {
      if (tier.code === "gratuit") {
        navigate(isSignedIn ? "/dashboard" : "/auth?mode=signup");
        return;
      }
      const sku = (
        billing === "semester" ? tier.semesterSku : tier.monthlySku
      ) as PaidSku;
      handleSelectPaidSku(sku);
    },
    [billing, handleSelectPaidSku, isSignedIn, navigate]
  );

  const normalizedActiveTier: TierCode | null = useMemo(() => {
    const raw = String(currentPlanCode ?? "").toLowerCase();
    if (raw === "napoleon" || raw === "major" || userPlanBadge === "MAJOR") {
      return isSignedIn ? "napoleon" : null;
    }
    if (raw === "taoiste" || raw === "pro" || userPlanBadge === "PRO") {
      return isSignedIn ? "taoiste" : null;
    }
    return isSignedIn ? "gratuit" : null;
  }, [currentPlanCode, isSignedIn, userPlanBadge]);

  const visibleMatrixRows = useMemo(
    () => (showDiffsOnly ? MATRIX_ROWS.filter((r) => !r.identical) : MATRIX_ROWS),
    [showDiffsOnly]
  );

  const activeCreditMeta =
    CREDIT_ESTIMATES.find((c) => c.id === activeCreditTab) ??
    CREDIT_ESTIMATES[0];

  const handleMobileSwipeStart = (e: React.TouchEvent<HTMLDivElement>) => {
    swipeStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleMobileSwipeEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (swipeStartX.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? swipeStartX.current;
    const delta = endX - swipeStartX.current;
    swipeStartX.current = null;

    if (Math.abs(delta) < 42) return;
    const order: TierCode[] = ["gratuit", "taoiste", "napoleon"];
    const idx = order.indexOf(mobileTier);
    if (delta < 0 && idx < order.length - 1) {
      const next = order[idx + 1];
      setMobileTier(next);
      setHoveredTier(next);
    } else if (delta > 0 && idx > 0) {
      const prev = order[idx - 1];
      setMobileTier(prev);
      setHoveredTier(prev);
    }
  };

  const activeMobileTierDef =
    TIER_DEFINITIONS.find((t) => t.code === mobileTier) ?? TIER_DEFINITIONS[1];

  return (
    <div className="dj-landing selection:bg-[#D9FB52] selection:text-[#17131F]">
      <DesktopCursorReticle />

      {/* 100% Opaque Sticky Velvet Plum Neo Header (zero bleed/overlap on scroll) */}
      <header className="sticky top-0 z-50 border-b-[1.5px] border-white/12 bg-[var(--nb-plum)] text-[var(--nb-plum-ink)]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="group inline-flex shrink-0 items-center gap-2 rounded-lg text-[#FAF6EC]"
            aria-label="DawJang — Retour à l'accueil"
          >
            <DawJangDragonIcon className="h-9 w-9 shrink-0 text-[#FAF6EC] transition-transform duration-300 ease-out group-hover:-rotate-6" />
            <DawJangWordmark
              size="md"
              className="text-[#FAF6EC] [&_span]:text-[#FAF6EC]"
            />
          </Link>

          <nav
            aria-label="Navigation tarifs"
            className="hidden md:flex items-center gap-8"
          >
            <a href="#formules" className="nb-nav-link nb-nav-link-light">
              Formules
            </a>
            <a href="#recharge" className="nb-nav-link nb-nav-link-light">
              Crédits IA
            </a>
            <a href="#comparatif" className="nb-nav-link nb-nav-link-light">
              Comparatif
            </a>
            <a href="#questions" className="nb-nav-link nb-nav-link-light">
              Questions
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-2.5">
            <div className="[&_button]:text-[#FAF6EC] [&_button:hover]:bg-white/10">
              <ThemeToggle />
            </div>
            <Link
              to={isSignedIn ? "/dashboard" : "/auth"}
              className="group/cta nb-btn-lime nb-btn-sm hidden sm:inline-flex"
            >
              <span>{isSignedIn ? "Ouvrir le studio" : "Se connecter"}</span>
              <KineticArrow />
            </Link>

            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label={
                mobileNavOpen ? "Fermer le menu" : "Ouvrir le menu de navigation"
              }
              aria-expanded={mobileNavOpen}
              className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border-[1.5px] border-white/25 bg-white/10 text-[#FAF6EC] md:hidden cursor-pointer active:scale-95 transition-transform"
            >
              {mobileNavOpen ? (
                <X className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* 100% Opaque Mobile Navigation Sheet */}
        <AnimatePresence>
          {mobileNavOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.24, ease: NEO_EASE }}
              className="overflow-hidden border-t-[1.5px] border-white/12 bg-[var(--nb-plum)] text-[#FAF6EC] md:hidden"
            >
              <div className="flex flex-col gap-1.5 px-4 py-4">
                {[
                  { href: "#formules", label: "Formules" },
                  { href: "#recharge", label: "Recharge crédits IA" },
                  { href: "#comparatif", label: "Comparatif complet" },
                  { href: "#questions", label: "Questions fréquentes" },
                ].map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileNavOpen(false)}
                    className="rounded-[10px] px-3 py-2.5 text-[15px] font-bold text-[#FAF6EC] hover:bg-white/10"
                  >
                    {item.label}
                  </a>
                ))}
                <div className="mt-2 border-t border-white/12 pt-3">
                  <Link
                    to={isSignedIn ? "/dashboard" : "/auth"}
                    onClick={() => setMobileNavOpen(false)}
                    className="nb-btn-lime w-full"
                  >
                    <span>{isSignedIn ? "Ouvrir le studio" : "Se connecter"}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Neo 3D Monolith Hero + Plans Stage */}
      <section className="relative overflow-hidden">
        {/* Bespoke Neo-colored 3D Crystal Monoliths exclusive to /tarifs */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[580px] sm:h-[660px]"
        >
          <PricingPrismCanvas
            isDark={isDark}
            billing={billing}
            hoveredTier={hoveredTier}
          />
          <div
            className="absolute inset-x-0 bottom-0 h-60"
            style={{
              background: isDark
                ? "linear-gradient(to bottom, rgba(18,14,27,0) 0%, rgba(18,14,27,0.82) 64%, #120E1B 100%)"
                : "linear-gradient(to bottom, rgba(250,246,236,0) 0%, rgba(250,246,236,0.82) 64%, #FAF6EC 100%)",
            }}
          />
        </div>

        <div className="relative z-10 mx-auto max-w-6xl px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:px-8 lg:pt-24">
          {/* Editorial Neo Hero Header */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.52, ease: NEO_EASE }}
            className="mx-auto max-w-4xl text-center"
          >
            <p className="nb-mono text-[12px] font-bold uppercase tracking-[0.2em] text-[var(--nb-violet)] dark:text-[#D9FB52]">
              Tarifs DawJang · FCFA
            </p>
            <h1 className="nb-display mt-4 text-[38px] text-[var(--nb-ink)] sm:text-[54px] lg:text-[66px]">
              Un investissement clair pour valider votre semestre.
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-[15.5px] font-medium leading-relaxed text-[var(--nb-ink-muted)] sm:text-[17px]">
              Choisissez la capacité adaptée à vos partiels. Activation
              instantanée via Wave, Orange Money ou carte bancaire, sans
              prélèvement automatique.
            </p>

            {/* Tactile Neo Mechanical Billing Switch */}
            <div className="mt-10 flex flex-col items-center gap-3.5">
              <div
                role="group"
                aria-label="Choisir la durée de facturation"
                className="relative inline-grid grid-cols-2 rounded-[14px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] p-1.5"
                style={{ boxShadow: "4px 4px 0px var(--nb-border)" }}
              >
                {(
                  [
                    { id: "monthly", label: "Mensuel", meta: "30 j" },
                    { id: "semester", label: "Semestriel", meta: "180 j" },
                  ] as const
                ).map((option) => {
                  const selected = billing === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setBilling(option.id)}
                      aria-pressed={selected}
                      className={`relative z-10 flex min-w-[146px] sm:min-w-[178px] items-center justify-center gap-2 rounded-[10px] px-4 py-2.5 text-[14.5px] font-extrabold transition-colors duration-200 cursor-pointer ${
                        selected
                          ? "text-[#17131F]"
                          : "text-[var(--nb-ink-muted)] hover:text-[var(--nb-ink)]"
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId="neo-billing-plate"
                          transition={{
                            type: "spring",
                            stiffness: 440,
                            damping: 32,
                          }}
                          className="absolute inset-0 -z-10 rounded-[10px] border-[1.5px] border-[#1B1429] bg-[#D9FB52]"
                        />
                      )}
                      <span>{option.label}</span>
                      <span
                        className={`nb-mono text-[11.5px] font-bold ${
                          selected ? "text-[#17131F]/80" : "opacity-65"
                        }`}
                      >
                        {option.meta}
                      </span>
                    </button>
                  );
                })}
              </div>

              <AnimatePresence mode="wait">
                <motion.p
                  key={billing}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: NEO_EASE }}
                  className="nb-mono text-[12.5px] font-bold text-[var(--nb-ink)]"
                >
                  {billing === "semester"
                    ? `Tarif semestriel actif — économisez jusqu'à ${maxDiscount} % (jusqu'à ${formatXof(maxSavingsXof)} offerts).`
                    : `Basculez en semestriel pour économiser jusqu'à ${maxDiscount} % sur 180 jours.`}
                </motion.p>
              </AnimatePresence>
            </div>
          </motion.div>

          {/* NEO PLANS STAGE (#formules) */}
          <div id="formules" className="mt-16 scroll-mt-24">
            {/* Mobile (< lg): Neo Segmented Switcher + Swipeable Focus Card */}
            <div className="lg:hidden">
              <div
                role="tablist"
                aria-label="Sélectionner une formule"
                className="grid grid-cols-3 gap-1 rounded-[14px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] p-1"
                style={{ boxShadow: "3px 3px 0px var(--nb-border)" }}
              >
                {TIER_DEFINITIONS.map((tier) => {
                  const active = mobileTier === tier.code;
                  return (
                    <button
                      key={tier.code}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setMobileTier(tier.code);
                        setHoveredTier(tier.code);
                      }}
                      className={`relative z-10 rounded-[10px] py-2.5 text-[13.5px] font-extrabold transition-colors duration-200 cursor-pointer ${
                        active
                          ? "text-[#17131F]"
                          : "text-[var(--nb-ink-muted)]"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="neo-mobile-tier-tab"
                          transition={{
                            type: "spring",
                            stiffness: 440,
                            damping: 32,
                          }}
                          className="absolute inset-0 -z-10 rounded-[10px] border-[1.5px] border-[#1B1429] bg-[#D9FB52]"
                        />
                      )}
                      {tier.name}
                    </button>
                  );
                })}
              </div>

              <div
                onTouchStart={handleMobileSwipeStart}
                onTouchEnd={handleMobileSwipeEnd}
                className="mt-5"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`${activeMobileTierDef.code}-${billing}`}
                    initial={{ opacity: 0, x: 18 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -18 }}
                    transition={{ duration: 0.26, ease: NEO_EASE }}
                  >
                    <NeoPlanCard
                      tier={activeMobileTierDef}
                      billing={billing}
                      isDark={isDark}
                      isActivePlan={
                        normalizedActiveTier === activeMobileTierDef.code
                      }
                      hoveredTier={null}
                      onHoverChange={setHoveredTier}
                      onSelect={handleSelectTier}
                    />
                  </motion.div>
                </AnimatePresence>
              </div>
              <p className="mt-3.5 text-center text-[12px] font-semibold text-[var(--nb-ink-muted)]">
                Glissez latéralement ou touchez un onglet pour comparer les trois niveaux.
              </p>
            </div>

            {/* Desktop (lg+): 3-Column Neo Monolith Stage */}
            <div className="hidden lg:grid lg:grid-cols-3 lg:items-stretch lg:gap-7 lg:pt-4">
              {TIER_DEFINITIONS.map((tier) => (
                <NeoPlanCard
                  key={tier.code}
                  tier={tier}
                  billing={billing}
                  isDark={isDark}
                  isActivePlan={normalizedActiveTier === tier.code}
                  hoveredTier={hoveredTier}
                  onHoverChange={setHoveredTier}
                  onSelect={handleSelectTier}
                />
              ))}
            </div>
          </div>

          {/* Grounded Trust Strip */}
          <div className="mt-12 flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-[13px] font-semibold text-[var(--nb-ink-muted)]">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck
                className="h-4 w-4 text-[var(--nb-violet)] dark:text-[#D9FB52]"
                aria-hidden="true"
              />
              Paiement chiffré Chariow (PCI-DSS)
            </span>
            <span className="inline-flex items-center gap-2">
              <CreditCard
                className="h-4 w-4 text-[var(--nb-coral)]"
                aria-hidden="true"
              />
              Wave · Orange Money · Free Money · Visa / Mastercard
            </span>
            <span className="inline-flex items-center gap-2">
              <Sparkles
                className="h-4 w-4 text-[var(--nb-violet)] dark:text-[#D9FB52]"
                aria-hidden="true"
              />
              Déblocage immédiat dès confirmation
            </span>
          </div>
        </div>
      </section>

      {/* Velvet Plum Neo +500 Crédits IA Recharge Band */}
      <section
        id="recharge"
        className="scroll-mt-24 border-t-[1.5px] border-[var(--nb-border)] bg-[var(--nb-lavender)] py-16 sm:py-20"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div
            className="overflow-hidden rounded-[20px] border-[1.5px] border-[#1B1429] bg-[#1B1429] text-[#FAF6EC] dark:border-[#FAF6EC]/60"
            style={{ boxShadow: "7px 7px 0px #D9FB52" }}
          >
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left: Offer Summary */}
              <div className="flex flex-col justify-between p-7 sm:p-10 lg:col-span-7">
                <div>
                  <div className="nb-mono inline-flex items-center gap-2 text-[11.5px] font-extrabold uppercase tracking-[0.16em] text-[#D9FB52]">
                    <Coins className="h-4 w-4" aria-hidden="true" />
                    Recharge à la demande
                  </div>
                  <h2 className="nb-display mt-3 text-[28px] text-[#FAF6EC] sm:text-[36px]">
                    Besoin d'un coup de boost pour la semaine des partiels ?
                  </h2>
                  <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-[#BEB4D2]">
                    Ajoutez{" "}
                    <strong className="font-bold text-[#D9FB52]">
                      +{creditsOffer.creditsGranted} crédits IA
                    </strong>{" "}
                    en paiement unique, sans changer votre formule actuelle.
                  </p>
                </div>

                <div className="mt-8 flex flex-wrap items-center gap-5">
                  <div>
                    <div className="nb-display text-[34px] tabular-nums text-[#FAF6EC]">
                      {formatXof(creditsOffer.amountXof)}
                    </div>
                    <div className="nb-mono text-[11.5px] font-semibold text-[#BEB4D2]">
                      Paiement unique · crédité instantanément
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSelectPaidSku("credits_500")}
                    className="group/cta nb-btn-lime"
                  >
                    <span>Ajouter +500 crédits</span>
                    <KineticArrow />
                  </button>
                </div>
              </div>

              {/* Right: Interactive Neo Capacity Preview */}
              <div className="border-t-[1.5px] border-[#FAF6EC]/15 bg-[#261D38] p-7 sm:p-10 lg:col-span-5 lg:border-l-[1.5px] lg:border-t-0">
                <div className="flex items-center justify-between">
                  <span className="nb-mono text-[11px] font-extrabold uppercase tracking-[0.15em] text-[#BEB4D2]">
                    Ce que débloquent +500 crédits
                  </span>
                  <Layers className="h-4 w-4 text-[#D9FB52]" aria-hidden="true" />
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {CREDIT_ESTIMATES.map((item) => {
                    const active = item.id === activeCreditTab;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveCreditTab(item.id)}
                        className={`rounded-[9px] border-[1.5px] px-3 py-1.5 text-[12.5px] font-extrabold transition-colors duration-200 cursor-pointer ${
                          active
                            ? "border-[#1B1429] bg-[#D9FB52] text-[#17131F]"
                            : "border-[#FAF6EC]/20 bg-[#1B1429] text-[#FAF6EC] hover:border-[#D9FB52]"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeCreditMeta.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.24, ease: NEO_EASE }}
                    className="mt-6 rounded-[14px] border-[1.5px] border-[#FAF6EC]/18 bg-[#1B1429] p-5"
                  >
                    <div className="flex items-baseline gap-2.5">
                      <span className="nb-display text-[42px] tabular-nums text-[#D9FB52]">
                        {activeCreditMeta.metric}
                      </span>
                      <span className="text-[14px] font-bold text-[#FAF6EC]">
                        {activeCreditMeta.unit}
                      </span>
                    </div>
                    <p className="mt-2.5 text-[13.5px] leading-relaxed text-[#BEB4D2]">
                      {activeCreditMeta.detail}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Neo Interactive Comparison Matrix */}
      <section
        id="comparatif"
        className="scroll-mt-24 border-t-[1.5px] border-[var(--nb-border)] py-16 sm:py-24"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="nb-mono text-[12px] font-bold uppercase tracking-[0.18em] text-[var(--nb-violet)] dark:text-[#D9FB52]">
                Comparatif détaillé
              </p>
              <h2 className="nb-display mt-2.5 text-[30px] text-[var(--nb-ink)] sm:text-[40px]">
                Chaque capacité, ligne par ligne.
              </h2>
            </div>

            <label
              htmlFor="tarifs-diffs-only"
              className="nb-box inline-flex cursor-pointer items-center gap-3 self-start px-4 py-2.5 text-[13.5px] font-bold text-[var(--nb-ink)] select-none sm:self-auto"
            >
              <input
                id="tarifs-diffs-only"
                name="tarifsDiffsOnly"
                type="checkbox"
                checked={showDiffsOnly}
                onChange={(e) => setShowDiffsOnly(e.target.checked)}
                className="h-4 w-4 rounded accent-[#6D4AFF] cursor-pointer"
              />
              <span>Différences uniquement</span>
            </label>
          </div>

          {/* Mobile Single-Tier Matrix View */}
          <div className="mt-8 md:hidden">
            <div className="grid grid-cols-3 gap-1 rounded-[12px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] p-1">
              {TIER_DEFINITIONS.map((t) => {
                const active = mobileMatrixTier === t.code;
                return (
                  <button
                    key={t.code}
                    type="button"
                    onClick={() => setMobileMatrixTier(t.code)}
                    className={`rounded-[8px] py-2 text-[13px] font-extrabold transition-colors cursor-pointer ${
                      active
                        ? "bg-[#D9FB52] text-[#17131F] border border-[#1B1429]"
                        : "text-[var(--nb-ink-muted)]"
                    }`}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>

            <div className="nb-box mt-4 divide-y divide-[var(--nb-border-soft)] overflow-hidden">
              {visibleMatrixRows.map((row) => (
                <div key={row.id} className="p-4">
                  <div className="nb-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-[var(--nb-ink-muted)]">
                    {row.category}
                  </div>
                  <div className="mt-1 text-[14px] font-bold text-[var(--nb-ink)]">
                    {row.feature}
                  </div>
                  <div className="mt-2 text-[13.5px] font-extrabold text-[var(--nb-violet)] dark:text-[#D9FB52]">
                    {row[mobileMatrixTier]}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Desktop Neo Matrix Table */}
          <div className="nb-box mt-10 hidden overflow-hidden md:block">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface-alt)]">
                  <th className="nb-mono w-[40%] py-5 pl-7 pr-4 text-[11.5px] font-extrabold uppercase tracking-[0.14em] text-[var(--nb-ink-muted)]">
                    Fonctionnalité
                  </th>
                  <th className="nb-heading w-[20%] px-4 py-5 text-[15px] text-[var(--nb-ink)]">
                    Initié
                  </th>
                  <th className="nb-heading w-[20%] px-4 py-5 text-[15px] text-[var(--nb-violet)] dark:text-[#D9FB52]">
                    Taoïste
                  </th>
                  <th className="nb-heading w-[20%] pl-4 pr-7 py-5 text-[15px] text-[var(--nb-coral)]">
                    Napoléon
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--nb-border-soft)]">
                {visibleMatrixRows.map((row) => (
                  <tr
                    key={row.id}
                    className="transition-colors duration-150 hover:bg-[var(--nb-lavender)]"
                  >
                    <td className="py-4 pl-7 pr-4">
                      <div className="nb-mono text-[10.5px] font-bold uppercase tracking-[0.13em] text-[var(--nb-ink-muted)]">
                        {row.category}
                      </div>
                      <div className="mt-0.5 text-[14.5px] font-bold text-[var(--nb-ink)]">
                        {row.feature}
                      </div>
                    </td>
                    <td className="px-4 py-4 text-[14px] font-medium text-[var(--nb-ink-muted)]">
                      {row.gratuit}
                    </td>
                    <td className="px-4 py-4 text-[14px] font-extrabold text-[var(--nb-ink)]">
                      {row.taoiste}
                    </td>
                    <td className="pl-4 pr-7 py-4 text-[14px] font-extrabold text-[var(--nb-ink)]">
                      {row.napoleon}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Neo Editorial FAQ Accordion */}
      <section
        id="questions"
        className="scroll-mt-24 border-t-[1.5px] border-[var(--nb-border)] bg-[var(--nb-lavender)] py-16 sm:py-24"
      >
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="nb-mono text-[12px] font-bold uppercase tracking-[0.18em] text-[var(--nb-violet)] dark:text-[#D9FB52]">
              Questions fréquentes
            </p>
            <h2 className="nb-display mt-2.5 text-[30px] text-[var(--nb-ink)] sm:text-[40px]">
              Tout savoir avant d'activer votre accès.
            </h2>
          </div>

          <div className="nb-box mt-10 divide-y divide-[var(--nb-border-soft)] overflow-hidden">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left transition-colors hover:bg-[var(--nb-surface-alt)] cursor-pointer"
                  >
                    <span className="text-[15.5px] font-extrabold text-[var(--nb-ink)]">
                      {item.q}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border-[1.5px] border-[var(--nb-border)] transition-colors ${
                        isOpen
                          ? "bg-[#D9FB52] text-[#17131F]"
                          : "bg-[var(--nb-surface)] text-[var(--nb-ink)]"
                      }`}
                    >
                      {isOpen ? (
                        <Minus className="h-4 w-4 stroke-[2.5]" />
                      ) : (
                        <Plus className="h-4 w-4 stroke-[2.5]" />
                      )}
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.26, ease: NEO_EASE }}
                        className="overflow-hidden"
                      >
                        <p className="px-6 pb-6 text-[14.5px] font-medium leading-relaxed text-[var(--nb-ink-muted)]">
                          {item.a}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Neo Closing Action Band */}
      <section className="border-t-[1.5px] border-[var(--nb-border)] py-16 sm:py-20">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div
            className="flex flex-col items-start justify-between gap-8 rounded-[20px] border-[1.5px] border-[#1B1429] bg-[#1B1429] p-8 text-[#FAF6EC] sm:flex-row sm:items-center sm:p-12 dark:border-[#FAF6EC]/60"
            style={{ boxShadow: "7px 7px 0px #6D4AFF" }}
          >
            <div className="max-w-xl">
              <h2 className="nb-display text-[28px] sm:text-[38px]">
                Prêt à transformer vos cours en résultats concrets ?
              </h2>
              <p className="mt-3 text-[15px] text-[#BEB4D2]">
                Démarrez gratuitement avec le plan Initié ou activez votre
                semestre en moins d'une minute.
              </p>
            </div>
            <Link
              to={isSignedIn ? "/dashboard" : "/auth?mode=signup"}
              className="group/cta nb-btn-lime"
            >
              <span>{isSignedIn ? "Retour au studio" : "Créer mon compte"}</span>
              <KineticArrow />
            </Link>
          </div>
        </div>
      </section>

      {/* Neo Footer */}
      <footer className="border-t-[1.5px] border-[var(--nb-border)] bg-[var(--nb-canvas)] py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-[13.5px] font-semibold text-[var(--nb-ink-muted)] sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <DawJangDragonIcon className="h-6 w-6" />
            <span className="font-extrabold text-[var(--nb-ink)]">DawJang</span>
            <span>· Tous droits réservés</span>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <Link
              to="/"
              className="transition-colors hover:text-[var(--nb-ink)]"
            >
              Accueil
            </Link>
            <Link
              to="/auth"
              className="transition-colors hover:text-[var(--nb-ink)]"
            >
              Connexion
            </Link>
            <a
              href="mailto:dawjang608@gmail.com"
              className="transition-colors hover:text-[var(--nb-ink)]"
            >
              dawjang608@gmail.com
            </a>
          </div>
        </div>
      </footer>

      {/* Chariow Checkout Modal */}
      <ChariowCheckoutModal
        open={checkoutOpen}
        onOpenChange={setCheckoutOpen}
        sku={selectedSku}
        userEmail={userEmail}
        returnPath="/subscription"
        currentPlanCode={currentPlanCode}
        currentExpiresAt={currentExpiresAt}
      />
    </div>
  );
}

```

## `src/components/pricing/PricingPrismCanvas.tsx`

```tsx
import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

interface PricingPrismCanvasProps {
  isDark: boolean;
  billing: "monthly" | "semester";
  hoveredTier: "gratuit" | "taoiste" | "napoleon" | null;
}

const _color = new THREE.Color();
const _targetBg = new THREE.Color();
const _currentBg = new THREE.Color();
const _dummy = new THREE.Object3D();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2") || probe.getContext("webgl");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Bespoke Three.js architectural stage exclusive to /tarifs.
 * Renders a calm, Stripe/Linear-grade architectural horizon lattice paired with three
 * sculpted multi-part crystal monoliths (Initié / Taoïste / Napoléon) that physically
 * elevate, illuminate, and orbit in response to billing mode and hovered tier.
 */
export const PricingPrismCanvas: React.FC<PricingPrismCanvasProps> = ({
  isDark,
  billing,
  hoveredTier,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({
    isDark,
    billing,
    hoveredTier,
  });

  useEffect(() => {
    stateRef.current = { isDark, billing, hoveredTier };
  }, [isDark, billing, hoveredTier]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 360);

    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2)
    );
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const initialBg = stateRef.current.isDark ? 0x120e1b : 0xfaf6ec;
    _currentBg.setHex(initialBg);
    scene.background = _currentBg;
    const fog = new THREE.FogExp2(initialBg, 0.04);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    camera.position.set(0, 2.2, 12.6);
    camera.lookAt(0, 0.2, 0);

    // Studio Environment Reflections for crisp Neo architectural monoliths
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    // 3-Point Neo Studio Lighting Rig (Violet · Acid Lime · Electric Coral)
    const hemi = new THREE.HemisphereLight(0xfaf6ec, 0x1b1429, 0.98);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.25);
    keyLight.position.set(7, 11, 9);
    scene.add(keyLight);

    const accentLightA = new THREE.PointLight(0x6d4aff, 3.8, 30);
    accentLightA.position.set(-5.5, 3.5, 4.5);
    scene.add(accentLightA);

    const accentLightB = new THREE.PointLight(0xd9fb52, 2.8, 28);
    accentLightB.position.set(5.5, 2.4, 4.2);
    scene.add(accentLightB);

    const accentLightC = new THREE.PointLight(0xf2644e, 2.6, 26);
    accentLightC.position.set(0, -1.8, 5.5);
    scene.add(accentLightC);

    const disposables: Array<{ dispose: () => void }> = [];

    // =========================================================================
    // 1. ARCHITECTURAL PERSPECTIVE GRID & FINE CAUSTIC HORIZON WAVE
    // =========================================================================
    const gridGeo = new THREE.PlaneGeometry(46, 30, 56, 34);
    gridGeo.rotateX(-Math.PI / 2);
    const gridBaseY = new Float32Array(gridGeo.attributes.position.count);
    const gridMat = new THREE.MeshBasicMaterial({
      color: stateRef.current.isDark ? 0x453572 : 0xcfc4b8,
      wireframe: true,
      transparent: true,
      opacity: stateRef.current.isDark ? 0.3 : 0.52,
    });
    const gridMesh = new THREE.Mesh(gridGeo, gridMat);
    gridMesh.position.set(0, -3.1, -3.2);
    scene.add(gridMesh);
    disposables.push(gridGeo, gridMat);

    // =========================================================================
    // 2. THREE COMPOSITE SCULPTED MONOLITHS (INITIÉ · TAOÏSTE · NAPOLÉON)
    // =========================================================================
    const buildMonolith = (
      x: number,
      baseHeight: number,
      primaryHex: number,
      trimHex: number,
      tierId: "gratuit" | "taoiste" | "napoleon"
    ) => {
      const group = new THREE.Group();
      group.position.set(x, -0.35, -1.6);

      // Part 1 — Beveled Faceted Hexagonal Crystal Column (Primary Silhouette)
      const coreGeo = new THREE.CylinderGeometry(0.68, 0.82, baseHeight, 6, 1);
      const coreMat = new THREE.MeshPhysicalMaterial({
        color: primaryHex,
        metalness: 0.58,
        roughness: 0.16,
        clearcoat: 1.0,
        clearcoatRoughness: 0.1,
        transparent: true,
        opacity: 0.88,
      });
      const coreMesh = new THREE.Mesh(coreGeo, coreMat);
      group.add(coreMesh);

      // Part 2 — Precision Equatorial Metallic Collar Ring (Secondary Read)
      const collarGeo = new THREE.TorusGeometry(1.12, 0.055, 16, 48);
      const collarMat = new THREE.MeshPhysicalMaterial({
        color: trimHex,
        metalness: 0.9,
        roughness: 0.18,
        clearcoat: 0.8,
      });
      const collarMesh = new THREE.Mesh(collarGeo, collarMat);
      collarMesh.rotation.x = Math.PI * 0.42;
      group.add(collarMesh);

      // Part 3 — Floating Faceted Crown Cap (Accent Detail)
      const crownGeo = new THREE.OctahedronGeometry(0.36, 0);
      const crownMat = new THREE.MeshPhysicalMaterial({
        color: trimHex,
        metalness: 0.72,
        roughness: 0.14,
        clearcoat: 1.0,
      });
      const crownMesh = new THREE.Mesh(crownGeo, crownMat);
      crownMesh.position.y = baseHeight * 0.5 + 0.62;
      group.add(crownMesh);

      // Part 4 — Grounded Shadow Pedestal Ring
      const baseRingGeo = new THREE.RingGeometry(0.95, 1.08, 48);
      baseRingGeo.rotateX(-Math.PI / 2);
      const baseRingMat = new THREE.MeshBasicMaterial({
        color: trimHex,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
      });
      const baseRing = new THREE.Mesh(baseRingGeo, baseRingMat);
      baseRing.position.y = -baseHeight * 0.5 - 0.35;
      group.add(baseRing);

      disposables.push(
        coreGeo,
        coreMat,
        collarGeo,
        collarMat,
        crownGeo,
        crownMat,
        baseRingGeo,
        baseRingMat
      );
      scene.add(group);

      return {
        tierId,
        group,
        baseX: x,
        baseHeight,
        collarMesh,
        crownMesh,
        coreMat,
        baseRingMat,
        currentLift: 0,
      };
    };

    const monoliths = [
      buildMonolith(-5.4, 2.2, 0x564f64, 0xcfc2ff, "gratuit"),
      buildMonolith(0.0, 3.2, 0x6d4aff, 0xd9fb52, "taoiste"),
      buildMonolith(5.4, 2.7, 0x1b1429, 0xf2644e, "napoleon"),
    ];

    // =========================================================================
    // 3. FLOATING PRECISION ARCHITECTURAL DOTS (INSTANCED MICRO-NODES)
    // =========================================================================
    const nodeCount = 64;
    const nodeGeo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.65,
      roughness: 0.25,
    });
    const nodeMesh = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    nodeMesh.frustumCulled = false;
    scene.add(nodeMesh);
    disposables.push(nodeGeo, nodeMat);

    const nodeSeeds = Array.from({ length: nodeCount }, (_, i) => ({
      x: ((i % 16) / 15 - 0.5) * 22 + Math.sin(i * 4.7) * 0.6,
      y: (Math.floor(i / 16) / 3 - 0.45) * 7.5 + Math.cos(i * 3.1) * 0.4,
      z: -8.5 + ((i * 1.618) % 1) * 8.0,
      speed: 0.35 + (i % 5) * 0.14,
      phase: i * 0.62,
      kind: i % 3,
    }));

    const syncNodeColors = (darkMode: boolean) => {
      for (let i = 0; i < nodeCount; i++) {
        const k = nodeSeeds[i].kind;
        if (k === 0) _color.setHex(darkMode ? 0x8566ff : 0x6d4aff);
        else if (k === 1) _color.setHex(0xd9fb52);
        else _color.setHex(darkMode ? 0xff755f : 0xf2644e);
        nodeMesh.setColorAt(i, _color);
      }
      if (nodeMesh.instanceColor) nodeMesh.instanceColor.needsUpdate = true;
    };
    syncNodeColors(stateRef.current.isDark);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let targetPtrX = 0;
    let targetPtrY = 0;
    let smoothPtrX = 0;
    let smoothPtrY = 0;
    let smoothSemester = stateRef.current.billing === "semester" ? 1 : 0;
    let lastDark = stateRef.current.isDark;
    let inViewport = true;
    let elapsed = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      targetPtrX = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      targetPtrY = -(e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 320);
        const h = Math.max(Math.floor(entry.contentRect.height), 360);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    resizeObserver.observe(container);

    const io = new IntersectionObserver(
      (entries) => {
        inViewport = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0.02 }
    );
    io.observe(container);

    const updateFrame = (dt: number) => {
      elapsed += dt;
      const { isDark: darkNow, billing: billNow, hoveredTier: hoverNow } =
        stateRef.current;

      const damp = 1 - Math.exp(-5.0 * dt);
      smoothPtrX += (targetPtrX - smoothPtrX) * damp;
      smoothPtrY += (targetPtrY - smoothPtrY) * damp;
      smoothSemester += ((billNow === "semester" ? 1 : 0) - smoothSemester) * damp;

      // Smooth Light / Dark Neo background & fog transition
      _targetBg.setHex(darkNow ? 0x120e1b : 0xfaf6ec);
      _currentBg.lerp(_targetBg, 1 - Math.exp(-6.0 * dt));
      fog.color.copy(_currentBg);

      if (darkNow !== lastDark) {
        lastDark = darkNow;
        gridMat.color.setHex(darkNow ? 0x453572 : 0xcfc4b8);
        gridMat.opacity = darkNow ? 0.3 : 0.52;
        syncNodeColors(darkNow);
      }

      // Gentle camera dolly parallax
      camera.position.x = smoothPtrX * 1.15;
      camera.position.y = 2.1 + smoothPtrY * 0.55;
      camera.lookAt(0, 0.1, -1.6);

      // Subtle architectural grid swell
      const gPos = gridGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < gPos.count; i++) {
        const gx = gPos.getX(i);
        const gz = gPos.getZ(i);
        const yVal =
          gridBaseY[i] +
          Math.sin(gx * 0.24 + elapsed * 0.65) * 0.18 +
          Math.cos(gz * 0.28 - elapsed * 0.52) * 0.16;
        gPos.setY(i, yVal);
      }
      gPos.needsUpdate = true;

      // Animate the 3 Tier Monoliths (responding to billing & hovered tier!)
      const spreadFactor = Math.min(Math.max(camera.aspect * 0.72, 0.62), 1.15);
      for (let i = 0; i < monoliths.length; i++) {
        const m = monoliths[i];
        const isHovered = hoverNow === m.tierId;
        const targetLift =
          (isHovered ? 0.72 : 0) +
          (m.tierId === "taoiste" ? 0.24 + smoothSemester * 0.28 : 0) +
          (m.tierId === "napoleon" ? smoothSemester * 0.36 : 0);

        m.currentLift += (targetLift - m.currentLift) * damp;
        m.group.position.x = m.baseX * spreadFactor;
        m.group.position.y =
          -0.4 +
          m.currentLift +
          Math.sin(elapsed * 0.9 + i * 2.1) * 0.16;
        m.group.rotation.y =
          elapsed * (isHovered ? 0.72 : 0.24) + i * 0.9 + smoothSemester * 0.55;

        m.collarMesh.rotation.z = elapsed * (i % 2 === 0 ? 0.5 : -0.5);
        m.collarMesh.rotation.x = Math.PI * 0.42 + Math.sin(elapsed * 0.7 + i) * 0.18;

        m.crownMesh.position.y =
          m.baseHeight * 0.5 +
          0.6 +
          Math.sin(elapsed * 1.5 + i * 1.4) * 0.12 +
          (isHovered ? 0.18 : 0);
        m.crownMesh.rotation.y = -elapsed * 0.9;
        m.crownMesh.rotation.x = elapsed * 0.55;

        m.baseRingMat.opacity = isHovered ? 0.75 : 0.3;
      }

      // Animate floating architectural precision nodes
      for (let i = 0; i < nodeCount; i++) {
        const n = nodeSeeds[i];
        _dummy.position.set(
          n.x + smoothPtrX * 0.45,
          n.y + Math.sin(elapsed * n.speed + n.phase) * 0.32,
          n.z
        );
        _dummy.rotation.set(
          elapsed * 0.4 + n.phase,
          elapsed * 0.55 + n.phase,
          0
        );
        const s = 0.8 + Math.sin(elapsed * 1.2 + n.phase) * 0.25;
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();
        nodeMesh.setMatrixAt(i, _dummy.matrix);
      }
      nodeMesh.instanceMatrix.needsUpdate = true;

      accentLightA.position.x = -5.5 + smoothPtrX * 3.0;
      accentLightB.position.x = 5.5 + smoothPtrX * 2.5;
    };

    updateFrame(0.016);
    renderer.render(scene, camera);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext();
      if ("fenceSync" in gl && typeof gl.fenceSync === "function") {
        const gl2 = gl as WebGL2RenderingContext;
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl2.deleteSync(sync);
            return;
          }
          const st = sync && gl2.getSyncParameter(sync, gl2.SYNC_STATUS);
          if (st === gl2.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl2.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (inViewport && !document.hidden) {
        updateFrame(dt);
        renderer.render(scene, camera);
      }

      if (reducedMotion) return;
      if (isSoftwareGl) afterDraw(tick);
      else frameId = window.requestAnimationFrame(tick);
    };

    if (!reducedMotion) {
      if (isSoftwareGl) afterDraw(tick);
      else frameId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener("pointermove", onPointerMove);
      resizeObserver.disconnect();
      io.disconnect();

      disposables.forEach((d) => d.dispose());
      envTarget.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none select-none overflow-hidden"
    />
  );
};

```

## `src/pages/Auth.tsx`

```tsx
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

```

## `src/components/auth/AuthGatewayCanvas.tsx`

```tsx
import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

interface AuthGatewayCanvasProps {
  isDark: boolean;
  mode: "signin" | "signup" | "magic" | "reset";
  progress: number; // 0..1 based on filled credentials / step
  submitting: boolean;
}

const _color = new THREE.Color();
const _targetBg = new THREE.Color();
const _currentBg = new THREE.Color();
const _targetAccent = new THREE.Color();
const _currentAccent = new THREE.Color();
const _dummy = new THREE.Object3D();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2") || probe.getContext("webgl");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getModeAccentHex(mode: AuthGatewayCanvasProps["mode"]): number {
  if (mode === "signup") return 0xd9fb52; // Neo Acid Lime creation energy
  if (mode === "magic") return 0xfde957; // Neo Saffron magic link
  if (mode === "reset") return 0xf2644e; // Neo Electric Coral recovery
  return 0x6d4aff; // Neo Electric Violet studio entry
}

/**
 * Bespoke Three.js Spatial Portal Gateway exclusive to /auth.
 * Renders concentric architectural vault aperture rings + orbital synapse light nodes
 * that physically respond to auth mode, form completion progress, pointer parallax,
 * and smoothly accelerate forward when the user unlocks their DawJang Studio.
 */
export const AuthGatewayCanvas: React.FC<AuthGatewayCanvasProps> = ({
  isDark,
  mode,
  progress,
  submitting,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({ isDark, mode, progress, submitting });

  useEffect(() => {
    stateRef.current = { isDark, mode, progress, submitting };
  }, [isDark, mode, progress, submitting]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 480);

    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2)
    );
    renderer.setSize(width, height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const initBg = stateRef.current.isDark ? 0x120e1b : 0xfaf6ec;
    _currentBg.setHex(initBg);
    scene.background = _currentBg;
    const fog = new THREE.FogExp2(initBg, 0.034);
    scene.fog = fog;

    _currentAccent.setHex(getModeAccentHex(stateRef.current.mode));

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 90);
    camera.position.set(0, 0, 11.2);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight(0xfaf6ec, 0x1b1429, 0.96);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.2);
    keyLight.position.set(8, 8, 10);
    scene.add(keyLight);

    const portalLight = new THREE.PointLight(
      getModeAccentHex(stateRef.current.mode),
      4.8,
      38
    );
    portalLight.position.set(0, 0, 2.5);
    scene.add(portalLight);

    const disposables: Array<{ dispose: () => void }> = [];

    // =========================================================================
    // 1. SEVEN CONCENTRIC NEO APERTURE RINGS RADIATING BEHIND THE CENTRAL MODAL
    // =========================================================================
    const vaultGroup = new THREE.Group();
    scene.add(vaultGroup);

    const ringCount = 7;
    const rings: Array<{
      group: THREE.Group;
      baseZ: number;
      baseRadius: number;
      spinSpeed: number;
      torusMat: THREE.MeshPhysicalMaterial;
      accentMat: THREE.MeshPhysicalMaterial;
    }> = [];

    for (let i = 0; i < ringCount; i++) {
      const rGroup = new THREE.Group();
      const baseRadius = 2.65 + i * 1.18;
      const baseZ = -i * 2.35 + 1.4;

      // Main Neo plum-anodized architectural torus ring
      const torusGeo = new THREE.TorusGeometry(baseRadius, 0.04 + (i % 2) * 0.016, 16, 84);
      const torusMat = new THREE.MeshPhysicalMaterial({
        color: stateRef.current.isDark ? 0x352754 : 0x261d38,
        metalness: 0.72,
        roughness: 0.24,
        clearcoat: 0.85,
      });
      const torusMesh = new THREE.Mesh(torusGeo, torusMat);
      rGroup.add(torusMesh);

      // Luminous partial arc accent mounted on each ring
      const arcGeo = new THREE.TorusGeometry(
        baseRadius + 0.06,
        0.048,
        14,
        48,
        Math.PI * (0.45 + (i % 3) * 0.18)
      );
      const accentMat = new THREE.MeshPhysicalMaterial({
        color: _currentAccent.clone(),
        emissive: _currentAccent.clone(),
        emissiveIntensity: stateRef.current.isDark ? 0.55 : 0.22,
        metalness: 0.5,
        roughness: 0.18,
        clearcoat: 1.0,
      });
      const arcMesh = new THREE.Mesh(arcGeo, accentMat);
      arcMesh.rotation.z = i * 1.05;
      rGroup.add(arcMesh);

      // Four precision tick markers per ring
      const tickGeo = new THREE.BoxGeometry(0.18, 0.035, 0.08);
      for (let t = 0; t < 4; t++) {
        const ang = (t * Math.PI) / 2 + i * 0.35;
        const tick = new THREE.Mesh(tickGeo, torusMat);
        tick.position.set(
          Math.cos(ang) * baseRadius,
          Math.sin(ang) * baseRadius,
          0
        );
        tick.rotation.z = ang;
        rGroup.add(tick);
      }

      rGroup.position.z = baseZ;
      vaultGroup.add(rGroup);
      disposables.push(torusGeo, torusMat, arcGeo, accentMat, tickGeo);

      rings.push({
        group: rGroup,
        baseZ,
        baseRadius,
        spinSpeed: (i % 2 === 0 ? 1 : -1) * (0.14 + i * 0.035),
        torusMat,
        accentMat,
      });
    }

    // =========================================================================
    // 2. SPATIAL ORBITAL NEO PRISM STREAM (96 DRIFTING CRYSTAL NODES)
    // =========================================================================
    const starCount = 96;
    const starGeo = new THREE.OctahedronGeometry(0.095, 0);
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.58,
      roughness: 0.22,
    });
    const starMesh = new THREE.InstancedMesh(starGeo, starMat, starCount);
    starMesh.frustumCulled = false;
    scene.add(starMesh);
    disposables.push(starGeo, starMat);

    const starSeeds = Array.from({ length: starCount }, (_, i) => ({
      angle: i * 2.39996, // Golden angle phyllotaxis spiral
      radius: 2.3 + ((i * 7) % 19) * 0.58,
      z: -16 + (i / starCount) * 20,
      speedZ: 0.45 + (i % 5) * 0.22,
      spin: 0.35 + (i % 4) * 0.2,
      scale: 0.65 + (i % 4) * 0.28,
    }));

    const syncStarColors = (darkMode: boolean, accentHex: number) => {
      for (let i = 0; i < starCount; i++) {
        if (i % 3 === 0) _color.setHex(accentHex);
        else if (i % 3 === 1) _color.setHex(darkMode ? 0xd9fb52 : 0x6d4aff);
        else _color.setHex(darkMode ? 0xff755f : 0x1b1429);
        starMesh.setColorAt(i, _color);
      }
      if (starMesh.instanceColor) starMesh.instanceColor.needsUpdate = true;
    };
    syncStarColors(stateRef.current.isDark, getModeAccentHex(stateRef.current.mode));

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let targetPtrX = 0;
    let targetPtrY = 0;
    let smoothPtrX = 0;
    let smoothPtrY = 0;
    let smoothProgress = stateRef.current.progress;
    let smoothWarp = 0;
    let lastDark = stateRef.current.isDark;
    let lastMode = stateRef.current.mode;
    let inViewport = true;
    let elapsed = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      targetPtrX = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      targetPtrY = -(e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 320);
        const h = Math.max(Math.floor(entry.contentRect.height), 480);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    resizeObserver.observe(container);

    const io = new IntersectionObserver(
      (entries) => {
        inViewport = entries.some((e) => e.isIntersecting);
      },
      { threshold: 0.02 }
    );
    io.observe(container);

    const updateFrame = (dt: number) => {
      const { isDark: darkNow, mode: modeNow, progress: progNow, submitting: subNow } =
        stateRef.current;

      const damp = 1 - Math.exp(-5.0 * dt);
      smoothPtrX += (targetPtrX - smoothPtrX) * damp;
      smoothPtrY += (targetPtrY - smoothPtrY) * damp;
      smoothProgress += (progNow - smoothProgress) * damp;
      smoothWarp += ((subNow ? 1 : 0) - smoothWarp) * damp;

      const speedBoost = 1 + smoothProgress * 0.65 + smoothWarp * 3.2;
      elapsed += dt * speedBoost;

      _targetBg.setHex(darkNow ? 0x120e1b : 0xfaf6ec);
      _currentBg.lerp(_targetBg, 1 - Math.exp(-6.0 * dt));
      fog.color.copy(_currentBg);

      const accentHex = getModeAccentHex(modeNow);
      _targetAccent.setHex(accentHex);
      _currentAccent.lerp(_targetAccent, 1 - Math.exp(-5.0 * dt));
      portalLight.color.copy(_currentAccent);

      if (darkNow !== lastDark || modeNow !== lastMode) {
        lastDark = darkNow;
        lastMode = modeNow;
        for (let i = 0; i < rings.length; i++) {
          rings[i].torusMat.color.setHex(darkNow ? 0x352754 : 0x261d38);
        }
        syncStarColors(darkNow, accentHex);
      }

      // Centered symmetrically behind the single central Neo modal
      vaultGroup.position.x = smoothPtrX * 0.55;
      vaultGroup.position.y = smoothPtrY * 0.4;
      vaultGroup.rotation.y = smoothPtrX * 0.16;
      vaultGroup.rotation.x = -smoothPtrY * 0.14;

      camera.position.x = smoothPtrX * 0.6;
      camera.position.y = smoothPtrY * 0.35;
      camera.position.z = 11.2 - smoothProgress * 0.95 - smoothWarp * 2.5;
      camera.lookAt(0, 0, -4);

      for (let i = 0; i < rings.length; i++) {
        const r = rings[i];
        r.group.rotation.z = elapsed * r.spinSpeed + smoothProgress * (i % 2 === 0 ? 0.8 : -0.8);
        const expandScale = 1 + smoothProgress * 0.08 + Math.sin(elapsed * 0.6 + i) * 0.025;
        r.group.scale.setScalar(expandScale);
        r.accentMat.color.copy(_currentAccent);
        r.accentMat.emissive.copy(_currentAccent);
        r.accentMat.emissiveIntensity = (darkNow ? 0.55 : 0.28) + smoothProgress * 0.35;
      }

      for (let i = 0; i < starCount; i++) {
        const s = starSeeds[i];
        let zPos = s.z + elapsed * s.speedZ;
        zPos = (((zPos + 16) % 21) + 21) % 21 - 16;
        const ang = s.angle + elapsed * 0.08 * (i % 2 === 0 ? 1 : -1);
        _dummy.position.set(
          Math.cos(ang) * s.radius,
          Math.sin(ang) * s.radius,
          zPos
        );
        _dummy.rotation.set(elapsed * s.spin, elapsed * s.spin * 0.8, 0);
        _dummy.scale.setScalar(s.scale * (1 + smoothWarp * 0.45));
        _dummy.updateMatrix();
        starMesh.setMatrixAt(i, _dummy.matrix);
      }
      starMesh.instanceMatrix.needsUpdate = true;
    };

    updateFrame(0.016);
    renderer.render(scene, camera);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext();
      if ("fenceSync" in gl && typeof gl.fenceSync === "function") {
        const gl2 = gl as WebGL2RenderingContext;
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl2.deleteSync(sync);
            return;
          }
          const st = sync && gl2.getSyncParameter(sync, gl2.SYNC_STATUS);
          if (st === gl2.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl2.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (inViewport && !document.hidden) {
        updateFrame(dt);
        renderer.render(scene, camera);
      }

      if (reducedMotion) return;
      if (isSoftwareGl) afterDraw(tick);
      else frameId = window.requestAnimationFrame(tick);
    };

    if (!reducedMotion) {
      if (isSoftwareGl) afterDraw(tick);
      else frameId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener("pointermove", onPointerMove);
      resizeObserver.disconnect();
      io.disconnect();

      disposables.forEach((d) => d.dispose());
      envTarget.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="fixed inset-0 w-full h-full pointer-events-none select-none overflow-hidden z-0"
    />
  );
};

```
