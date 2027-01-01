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
