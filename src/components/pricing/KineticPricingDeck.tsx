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
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  Lock,
  MoveHorizontal,
  ShieldCheck,
  Smartphone,
  Zap,
} from "lucide-react";
import {
  PlanTierIconBadge,
  type PlanBadgeTier,
} from "@/components/UserAvatar";
import {
  KineticEditorialCard,
  MOTION_EASE,
  MagneticRollingButton,
} from "@/components/landing/LandingMotionPrimitives";
import {
  CREDIT_PACK_OFFER,
  PRICING_CATALOG,
  PRICING_PLAN_CARDS,
  computeSemesterSavings,
  formatXof,
  type PaidSku,
} from "@/config/pricingCatalog";

const TIER_RANK: Record<PlanBadgeTier, number> = {
  STD: 0,
  PRO: 1,
  MAJOR: 2,
};

interface KineticPricingDeckProps {
  billing: "monthly" | "semester";
  sessionEmail: string | null;
  currentTier?: PlanBadgeTier;
  onSelectFreePlan: () => void;
  onSelectPaidSku: (sku: PaidSku) => void;
}

export const KineticPricingDeck: React.FC<KineticPricingDeckProps> = ({
  billing,
  sessionEmail,
  currentTier,
  onSelectFreePlan,
  onSelectPaidSku,
}) => {
  const reduced = Boolean(useReducedMotion());
  // Default mobile focus on index 1 (Taoïste — Recommandé) to maximize mobile conversion
  const [mobileActiveIdx, setMobileActiveIdx] = useState(1);
  const desktopStageRef = useRef<HTMLDivElement | null>(null);

  const { scrollYProgress: stageScroll } = useScroll({
    target: desktopStageRef,
    offset: ["start 92%", "start 30%"],
  });
  const smoothSpread = useSpring(stageScroll, {
    stiffness: 150,
    damping: 24,
    mass: 0.55,
  });

  // Scroll-opening fan choreography on desktop: side cards unfurl outward from center as user scrolls in
  const leftCardX = useTransform(smoothSpread, [0, 1], [64, 0]);
  const leftCardRotate = useTransform(smoothSpread, [0, 1], [-4.5, 0]);
  const rightCardX = useTransform(smoothSpread, [0, 1], [-64, 0]);
  const rightCardRotate = useTransform(smoothSpread, [0, 1], [4.5, 0]);
  const centerCardY = useTransform(smoothSpread, [0, 1], [26, 0]);

  const currentRank = currentTier ? TIER_RANK[currentTier] : -1;
  const count = PRICING_PLAN_CARDS.length;

  const goPrev = () => setMobileActiveIdx((i) => (i - 1 + count) % count);
  const goNext = () => setMobileActiveIdx((i) => (i + 1) % count);

  const handleMobileDragEnd = (
    _e: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    if (info.offset.x < -44 || info.velocity.x < -260) {
      goNext();
    } else if (info.offset.x > 44 || info.velocity.x > 260) {
      goPrev();
    }
  };

  const renderPlanBody = (card: (typeof PRICING_PLAN_CARDS)[number]) => {
    const sku = billing === "monthly" ? card.monthlySku : card.semesterSku;
    const offer = PRICING_CATALOG[sku];
    const isFree = offer.amountXof === 0;
    const cardRank = TIER_RANK[card.tier];
    const isCurrent = Boolean(sessionEmail) && currentTier === card.tier;
    const isIncludedInHigher =
      Boolean(sessionEmail) && !isFree && currentRank > cardRank;
    const savings =
      card.planCode === "taoiste" || card.planCode === "napoleon"
        ? computeSemesterSavings(card.planCode)
        : null;

    const isFeatured = Boolean(card.featured);
    const isMajor = Boolean(card.imperialDark);

    let ctaLabel = `Choisir ${card.name}`;
    if (isFree) {
      ctaLabel = isCurrent
        ? "Formule actuelle"
        : sessionEmail
        ? "Inclus dans votre compte"
        : "Commencer gratuitement";
    } else if (isCurrent) {
      ctaLabel = `Prolonger (+${offer.durationDays} j)`;
    } else if (isIncludedInHigher) {
      ctaLabel = "Inclus dans Napoléon";
    } else if (sessionEmail && currentRank > 0 && cardRank > currentRank) {
      ctaLabel = `Passer à ${card.name}`;
    }

    return (
      <>
        {(isFeatured || isCurrent || isMajor) && (
          <div
            className={`px-5 sm:px-6 py-2.5 border-b-[1.5px] border-[var(--nb-border)] nb-mono text-[10.5px] sm:text-[11px] font-extrabold uppercase tracking-[0.08em] flex items-center justify-between ${
              isCurrent
                ? "bg-[var(--nb-lime)] text-[#17131F]"
                : isFeatured
                ? "bg-[var(--nb-violet)] text-white"
                : "bg-[var(--nb-coral)] text-[#17131F]"
            }`}
          >
            <span>
              {isCurrent
                ? "Votre formule active"
                : isFeatured
                ? "Recommandé · Semestre complet"
                : "Concours & Internat · Priorité"}
            </span>
            <span>{card.tier}</span>
          </div>
        )}

        <div className="p-5 sm:p-7 flex-1 flex flex-col justify-between gap-6">
          <div className="space-y-4 sm:space-y-5">
            {/* Identity Row */}
            <div className="flex items-center gap-3.5">
              <PlanTierIconBadge tier={card.tier} size="md" />
              <div className="min-w-0">
                <div
                  className={`nb-mono text-[10.5px] sm:text-[11px] font-extrabold uppercase tracking-[0.06em] ${
                    isMajor
                      ? "text-[#D9FB52]"
                      : isFeatured
                      ? "text-[var(--nb-violet)] dark:text-[var(--nb-lime)]"
                      : "text-[var(--nb-coral)] dark:text-[var(--nb-lime)]"
                  }`}
                >
                  {card.badgeTag}
                </div>
                <h2 className="nb-display text-[25px] sm:text-[28px] mt-0.5">
                  {card.name}
                </h2>
              </div>
            </div>

            <p
              className={`text-[13.5px] sm:text-[14px] leading-[1.58] ${
                isMajor ? "text-[#BEB4D2]" : "text-[var(--nb-ink-muted)]"
              }`}
            >
              {card.description}
            </p>

            {/* Kinetic 3D Slot-Flip Tabular Price Block */}
            <div
              className={`py-4 sm:py-5 border-y ${
                isMajor ? "border-white/15" : "border-[var(--nb-border-soft)]"
              }`}
            >
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${card.planCode}-${billing}`}
                  initial={
                    reduced ? undefined : { opacity: 0, y: 12, rotateX: -24 }
                  }
                  animate={
                    reduced ? undefined : { opacity: 1, y: 0, rotateX: 0 }
                  }
                  exit={
                    reduced ? undefined : { opacity: 0, y: -12, rotateX: 24 }
                  }
                  transition={{ duration: 0.24, ease: MOTION_EASE }}
                  className="space-y-2"
                >
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <span
                      className={`nb-display nb-mono tabular-nums text-[30px] sm:text-[36px] leading-none ${
                        isMajor ? "text-[#D9FB52]" : ""
                      }`}
                    >
                      {formatXof(offer.amountXof)}
                    </span>
                    <span
                      className={`text-[12.5px] sm:text-[13px] font-semibold ${
                        isMajor ? "text-white/70" : "text-[var(--nb-ink-muted)]"
                      }`}
                    >
                      {isFree
                        ? "/ illimité"
                        : billing === "monthly"
                        ? "/ 30 jours"
                        : "/ 6 mois"}
                    </span>
                  </div>

                  {isFree ? (
                    <p className="nb-mono text-[11px] sm:text-[11.5px] text-[var(--nb-ink-muted)]">
                      Découverte immédiate · Aucune carte requise
                    </p>
                  ) : billing === "semester" && savings ? (
                    <p
                      className={`nb-mono text-[11px] sm:text-[11.5px] font-bold tabular-nums ${
                        isMajor
                          ? "text-[#D9FB52]"
                          : "text-[var(--nb-coral)] dark:text-[var(--nb-lime)]"
                      }`}
                    >
                      -{savings.discountPercent}% · Économisez{" "}
                      {formatXof(savings.savedXof)} (~
                      {formatXof(savings.monthlyEquivalentXof)}/mois)
                    </p>
                  ) : (
                    <p
                      className={`nb-mono text-[11px] sm:text-[11.5px] font-bold tabular-nums ${
                        isMajor ? "text-white/80" : "text-[var(--nb-ink-muted)]"
                      }`}
                    >
                      +{offer.creditsGranted.toLocaleString("fr-FR")} crédits
                      inclus · 30 jours
                    </p>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Perks List */}
            <ul className="space-y-2.5 sm:space-y-3 text-[13.5px]">
              {card.perks.map((perk) => (
                <li key={perk} className="flex items-start gap-2.5">
                  <Check
                    aria-hidden="true"
                    className={`h-4 w-4 shrink-0 mt-0.5 ${
                      isMajor
                        ? "text-[#D9FB52]"
                        : isFeatured
                        ? "text-[var(--nb-violet)] dark:text-[var(--nb-lime)]"
                        : "text-[var(--nb-coral)] dark:text-[var(--nb-lime)]"
                    }`}
                  />
                  <span
                    className={`leading-[1.45] ${
                      isMajor ? "text-[#FAF6EC]/90" : "text-[var(--nb-ink)]"
                    }`}
                  >
                    {perk}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Tactile Action Footer */}
          <div className="pt-2">
            {isFree ? (
              <button
                type="button"
                disabled={Boolean(sessionEmail)}
                onClick={onSelectFreePlan}
                className="nb-btn-secondary w-full justify-center disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer"
              >
                {ctaLabel}
              </button>
            ) : isIncludedInHigher ? (
              <button
                type="button"
                disabled
                className="nb-btn-secondary w-full justify-center opacity-60 cursor-not-allowed"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>{ctaLabel}</span>
              </button>
            ) : (
              <div className="w-full [&>div]:w-full">
                <MagneticRollingButton
                  label={ctaLabel}
                  variant={isMajor ? "lime" : isFeatured ? "primary" : "plum"}
                  className="w-full justify-center"
                  onClick={() => onSelectPaidSku(sku as PaidSku)}
                  icon={<ArrowUpRight className="h-4 w-4" aria-hidden="true" />}
                />
              </div>
            )}
          </div>
        </div>
      </>
    );
  };

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* ================================================================
          MOBILE & TABLET (< lg): ONE-THUMB TACTILE 3D SWIPEABLE PLAN DECK
          ================================================================ */}
      <div className="lg:hidden space-y-5">
        {/* Fast One-Thumb Tier Selector */}
        <div
          role="tablist"
          aria-label="Choisir un palier à consulter"
          className="grid grid-cols-3 rounded-[13px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] p-1.5 gap-1 shadow-[3px_3px_0px_var(--nb-border)]"
        >
          {PRICING_PLAN_CARDS.map((card, idx) => {
            const active = idx === mobileActiveIdx;
            return (
              <button
                key={card.planCode}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMobileActiveIdx(idx)}
                className={`relative min-h-[44px] px-2 rounded-[9px] text-[12.5px] font-extrabold whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? card.imperialDark
                      ? "text-[#D9FB52]"
                      : "text-[#FAF6EC]"
                    : "text-[var(--nb-ink-muted)]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobilePlanTabIndicator"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className={`absolute inset-0 rounded-[9px] border border-[var(--nb-border)] ${
                      card.featured ? "bg-[var(--nb-violet)]" : "bg-[var(--nb-plum)]"
                    }`}
                  />
                )}
                <span className="relative z-10 inline-flex items-center justify-center gap-1">
                  <span>{card.name}</span>
                  {card.featured && (
                    <span
                      aria-hidden="true"
                      className="text-[10px] text-[#D9FB52]"
                    >
                      ★
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {/* Swipe Hint & Arrows */}
        <div className="flex items-center justify-between px-1">
          <span className="nb-mono text-[10.5px] font-extrabold text-[var(--nb-ink-muted)] inline-flex items-center gap-1.5">
            <MoveHorizontal
              className="h-3.5 w-3.5 text-[var(--nb-coral)]"
              aria-hidden="true"
            />
            Balayez la carte ← → pour comparer
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={goPrev}
              aria-label="Formule précédente"
              className="h-9 w-9 rounded-full border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] text-[var(--nb-ink)] inline-flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Formule suivante"
              className="h-9 w-9 rounded-full border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] text-[var(--nb-ink)] inline-flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
            >
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 3D Tactile Fanned Deck Stage (Mobile) */}
        <div
          className="relative rounded-[18px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface-alt)] px-3 pt-5 pb-6 overflow-hidden"
          style={{
            backgroundImage:
              "linear-gradient(to right, var(--nb-border-soft) 1px, transparent 1px), linear-gradient(to bottom, var(--nb-border-soft) 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        >
          <div className="relative mx-auto min-h-[590px] w-full max-w-[360px]">
            {PRICING_PLAN_CARDS.map((card, idx) => {
              let rel = idx - mobileActiveIdx;
              if (rel > 1) rel -= count;
              if (rel < -1) rel += count;
              const isActive = rel === 0;
              const isMajor = Boolean(card.imperialDark);
              const isFeatured = Boolean(card.featured);
              const backplateColor = isMajor
                ? "#D9FB52"
                : isFeatured
                ? "#6D4AFF"
                : "#F2644E";

              return (
                <motion.div
                  key={card.planCode}
                  animate={{
                    x: rel * 24,
                    y: isActive ? 0 : 14,
                    rotate: rel * 4.5,
                    scale: isActive ? 1 : 0.93,
                    opacity: isActive ? 1 : 0.62,
                  }}
                  style={{ zIndex: isActive ? 30 : 15 }}
                  transition={
                    reduced
                      ? { duration: 0.15 }
                      : {
                          type: "spring",
                          stiffness: 260,
                          damping: 24,
                          mass: 0.72,
                        }
                  }
                  drag={isActive && !reduced ? "x" : false}
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.42}
                  onDragEnd={isActive ? handleMobileDragEnd : undefined}
                  whileDrag={isActive ? { scale: 1.02 } : undefined}
                  onClick={!isActive ? () => setMobileActiveIdx(idx) : undefined}
                  className={`absolute inset-x-0 top-0 select-none ${
                    isActive
                      ? "cursor-grab active:cursor-grabbing"
                      : "cursor-pointer"
                  }`}
                >
                  <div
                    aria-hidden="true"
                    style={{ backgroundColor: backplateColor }}
                    className="absolute inset-0 translate-x-[6px] translate-y-[6px] rounded-[16px] border-[1.5px] border-[var(--nb-border)] pointer-events-none"
                  />
                  <article
                    className={`relative rounded-[16px] border-[1.5px] border-[var(--nb-border)] overflow-hidden flex flex-col justify-between ${
                      isMajor
                        ? "bg-[var(--nb-plum)] text-[#FAF6EC]"
                        : "bg-[var(--nb-surface)] text-[var(--nb-ink)]"
                    }`}
                  >
                    {renderPlanBody(card)}
                  </article>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ================================================================
          DESKTOP (>= lg): SCROLL-UNFURLING 3D ARCHITECTURAL TRIPTYCH
          ================================================================ */}
      <div
        ref={desktopStageRef}
        className="hidden lg:grid lg:grid-cols-3 gap-7 items-stretch"
      >
        {PRICING_PLAN_CARDS.map((card, idx) => {
          const isFeatured = Boolean(card.featured);
          const isMajor = Boolean(card.imperialDark);
          const backplateColor = isMajor
            ? "#D9FB52"
            : isFeatured
            ? "#6D4AFF"
            : "#F2644E";
          const restRotate = idx === 0 ? -1.1 : idx === 2 ? 1.1 : 0;

          const scrollMotionStyle = reduced
            ? undefined
            : idx === 0
            ? { x: leftCardX, rotate: leftCardRotate }
            : idx === 2
            ? { x: rightCardX, rotate: rightCardRotate }
            : { y: centerCardY };

          return (
            <motion.div
              key={card.planCode}
              style={scrollMotionStyle}
              className={idx === 1 ? "relative z-20 lg:-mt-3 lg:mb-3" : "relative z-10"}
            >
              <KineticEditorialCard
                backplateColor={backplateColor}
                restRotate={restRotate}
                delay={idx * 0.08}
                className={`overflow-hidden flex flex-col justify-between ${
                  isMajor
                    ? "bg-[var(--nb-plum)] text-[#FAF6EC]"
                    : "bg-[var(--nb-surface)] text-[var(--nb-ink)]"
                }`}
              >
                {renderPlanBody(card)}
              </KineticEditorialCard>
            </motion.div>
          );
        })}
      </div>

      {/* ================================================================
          3-STEP MOBILE PAYMENT REASSURANCE STRIP (Wave / Orange Money / Carte)
          ================================================================ */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {[
          {
            step: "01",
            title: "Choisissez votre palier",
            detail: "Prépayé en FCFA, zéro prélèvement automatique.",
            icon: Zap,
          },
          {
            step: "02",
            title: "Wave, Orange Money ou Carte",
            detail: "Paiement mobile instantané via passerelle Chariow PCI-DSS.",
            icon: Smartphone,
          },
          {
            step: "03",
            title: "Studio débloqué en 10 s",
            detail: "Crédits et badge activés immédiatement sur votre compte.",
            icon: ShieldCheck,
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.step}
              className="rounded-[12px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface)] px-4 py-3.5 flex items-start gap-3"
            >
              <span className="h-9 w-9 shrink-0 rounded-[9px] border-[1.5px] border-[var(--nb-border)] bg-[var(--nb-surface-alt)] text-[var(--nb-ink)] inline-flex items-center justify-center">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="nb-mono text-[10px] font-extrabold text-[var(--nb-coral)] dark:text-[var(--nb-lime)]">
                  ÉTAPE {item.step}
                </div>
                <div className="font-extrabold text-[13.5px] text-[var(--nb-ink)] leading-snug">
                  {item.title}
                </div>
                <p className="text-[12px] text-[var(--nb-ink-muted)] leading-snug mt-0.5">
                  {item.detail}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* ================================================================
          PACK RECHARGE +500 CRÉDITS — KINETIC EDITORIAL STRIP
          ================================================================ */}
      <KineticEditorialCard
        backplateColor="#D9FB52"
        restRotate={0}
        delay={0.12}
        className="bg-[var(--nb-surface)] p-5 sm:p-6 sm:px-8 flex flex-col md:flex-row md:items-center justify-between gap-5 sm:gap-6"
      >
        <div className="flex items-start sm:items-center gap-4">
          <div className="h-12 w-12 shrink-0 rounded-[10px] border-[1.5px] border-[var(--nb-border)] bg-[#D9FB52] text-[#17131F] flex items-center justify-center">
            <Zap className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 className="nb-heading text-[18px] sm:text-[19px] text-[var(--nb-ink)]">
                {CREDIT_PACK_OFFER.name}
              </h3>
              <span className="nb-mono text-[13.5px] sm:text-[14px] font-extrabold text-[var(--nb-coral)] dark:text-[var(--nb-lime)] tabular-nums">
                {formatXof(CREDIT_PACK_OFFER.amountXof)} · Recharge ponctuelle
              </span>
            </div>
            <p className="text-[13.5px] sm:text-[14px] text-[var(--nb-ink-muted)] leading-relaxed max-w-2xl">
              Ajoute immédiatement +{CREDIT_PACK_OFFER.creditsGranted} crédits à
              votre solde sans modifier votre formule ni sa date
              d&apos;échéance.
            </p>
          </div>
        </div>

        <div className="shrink-0">
          <MagneticRollingButton
            label="Recharger +500 crédits"
            variant="plum"
            size="sm"
            className="w-full md:w-auto justify-center"
            onClick={() =>
              onSelectPaidSku(CREDIT_PACK_OFFER.sku as PaidSku)
            }
            icon={<ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />}
          />
        </div>
      </KineticEditorialCard>
    </div>
  );
};
