import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import useEmblaCarousel from "embla-carousel-react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Brain,
  CheckSquare,
  FileSearch,
  Lock,
  Timer,
} from "lucide-react";

interface ModuleSlide {
  id: string;
  title: string;
  description: string;
  to: string;
  cta: string;
  surfaceVar: string;
  icon: React.ComponentType<{ className?: string }>;
  preview: React.ReactNode;
}

const SLIDES: ModuleSlide[] = [
  {
    id: "annales",
    title: "Calibrage sur les annales du professeur",
    description:
      "Téléversez vos anciens sujets de faculté : le studio extrait la répartition exacte des formats et la signature des pièges pour interroger votre nouveau cours.",
    to: "/qcm",
    cta: "Calibrer une série",
    surfaceVar: "var(--dj-surface-sage)",
    icon: FileSearch,
    preview: (
      <div className="rounded-2xl bg-[var(--dj-surface)] border border-[var(--dj-line)] p-4 space-y-2.5 text-[12.5px]">
        <div className="flex items-center justify-between font-mono-metric text-[11.5px] text-[var(--dj-brand)]">
          <span>Profil extrait · Hématologie FMPO</span>
          <span>3 sujets lus</span>
        </div>
        <div className="grid grid-cols-3 gap-2 pt-1">
          <div className="rounded-xl bg-[var(--dj-surface-sage)] p-2.5">
            <div className="font-mono-metric font-bold text-[15px] text-[var(--dj-ink)]">
              40 %
            </div>
            <div className="text-[11.5px] text-[var(--dj-ink-muted)]">
              Groupage
            </div>
          </div>
          <div className="rounded-xl bg-[var(--dj-surface-soft)] p-2.5">
            <div className="font-mono-metric font-bold text-[15px] text-[var(--dj-ink)]">
              35 %
            </div>
            <div className="text-[11.5px] text-[var(--dj-ink-muted)]">
              Censure
            </div>
          </div>
          <div className="rounded-xl bg-[var(--dj-surface-soft)] p-2.5">
            <div className="font-mono-metric font-bold text-[15px] text-[var(--dj-ink)]">
              25 %
            </div>
            <div className="text-[11.5px] text-[var(--dj-ink-muted)]">
              Cas cliniques
            </div>
          </div>
        </div>
      </div>
    ),
  },
  {
    id: "formats",
    title: "Les 7 formats officiels francophones",
    description:
      "Élection, Censure, Complément multiple, Groupage au barème optique fixe, Jumelage fluide, Association à deux colonnes côte à côte et Cas cliniques.",
    to: "/qcm",
    cta: "Choisir mes formats",
    surfaceVar: "var(--dj-surface-butter)",
    icon: CheckSquare,
    preview: (
      <div className="rounded-2xl bg-[var(--dj-surface)] border border-[var(--dj-line)] p-4 flex flex-wrap gap-1.5">
        {[
          "Élection",
          "Censure",
          "Complément multiple",
          "Groupage UCAD",
          "Jumelage",
          "Association 1-5 / A-E",
          "Cas cliniques",
        ].map((fmt, i) => (
          <span
            key={fmt}
            className={`rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${
              i < 4
                ? "bg-[var(--dj-ink)] text-[var(--dj-bg)]"
                : "bg-[var(--dj-surface-soft)] text-[var(--dj-ink)]"
            }`}
          >
            {fmt}
          </span>
        ))}
      </div>
    ),
  },
  {
    id: "cas-progressifs",
    title: "Cas cliniques progressifs à tiroirs verrouillés",
    description:
      "Validez d'abord le résumé syndromique et vos hypothèses avant de débloquer l'hémogramme ou l'imagerie, sans retour arrière possible.",
    to: "/qcm",
    cta: "Ouvrir un dossier",
    surfaceVar: "var(--dj-surface-iris)",
    icon: Lock,
    preview: (
      <div className="rounded-2xl bg-[var(--dj-surface)] border border-[var(--dj-line)] p-4 space-y-2 text-[12.5px]">
        <div className="flex items-center justify-between text-[var(--dj-brand)] font-semibold">
          <span>Temps 1 · Terrain &amp; Syndrome</span>
          <span className="font-mono-metric text-[11px]">Validé</span>
        </div>
        <div className="flex items-center justify-between text-[var(--dj-ink)] font-medium pt-1.5 border-t border-[var(--dj-line)]">
          <span>Temps 2 · Révélation du bilan biologique</span>
          <span className="font-mono-metric text-[11px] text-[var(--dj-vermilion)]">
            En cours
          </span>
        </div>
        <div className="flex items-center justify-between text-[var(--dj-ink-muted)] pt-1.5 border-t border-[var(--dj-line)]">
          <span>Temps 3 · Traitement &amp; Surveillance</span>
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
        </div>
      </div>
    ),
  },
  {
    id: "fiches",
    title: "Fiches structurées & rappel actif sur seuils",
    description:
      "Chaque polycopié devient une fiche claire organisée par objectifs d'examen, avec masquage interactif des valeurs biologiques et critères diagnostiques.",
    to: "/summaries",
    cta: "Générer une fiche",
    surfaceVar: "var(--dj-surface-sand)",
    icon: BookOpen,
    preview: (
      <div className="rounded-2xl bg-[var(--dj-surface)] border border-[var(--dj-line)] p-4 space-y-2 text-[12.5px]">
        <div className="font-mono-metric text-[11px] text-[var(--dj-ink-muted)]">
          Objectif prioritaire · Néphrologie
        </div>
        <p className="text-[var(--dj-ink)] leading-relaxed">
          Syndrome néphrotique défini par une protéinurie supérieure à{" "}
          <span className="rounded bg-[var(--dj-surface-sage)] px-1.5 py-0.5 font-mono-metric font-semibold text-[var(--dj-brand)]">
            3 g/24 h
          </span>{" "}
          et une albuminémie sous{" "}
          <span className="rounded bg-[var(--dj-surface-sage)] px-1.5 py-0.5 font-mono-metric font-semibold text-[var(--dj-brand)]">
            30 g/L
          </span>
          .
        </p>
      </div>
    ),
  },
  {
    id: "examen-fsrs",
    title: "Épreuve Faculté 45 QCM & Mémoire FSRS-6",
    description:
      "Simulez l'heure d'examen officiel (1 min 20 par QCM), puis laissez FSRS-6 programmer automatiquement la reprise de vos seules erreurs.",
    to: "/examen-blanc",
    cta: "Lancer l'examen blanc",
    surfaceVar: "var(--dj-surface)",
    icon: Timer,
    preview: (
      <div className="rounded-2xl bg-[var(--dj-bg)] border border-[var(--dj-line)] p-4 flex items-center justify-between gap-3">
        <div>
          <div className="font-mono-metric text-[18px] font-bold text-[var(--dj-ink)]">
            45 QCM · 60:00
          </div>
          <div className="text-[12px] text-[var(--dj-ink-muted)]">
            Cadence officielle FMPO / Internat
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--dj-surface-sage)] px-3 py-1.5 text-[12px] font-semibold text-[var(--dj-brand)]">
          <Brain className="h-3.5 w-3.5" aria-hidden="true" />
          <span>FSRS-6 actif</span>
        </div>
      </div>
    ),
  },
];

export const ModulesDeckCarousel: React.FC = () => {
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: "start",
    containScroll: "trimSnaps",
    dragFree: true,
  });

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(true);

  const onSelect = useCallback(() => {
    if (!emblaApi) return;
    setSelectedIndex(emblaApi.selectedScrollSnap());
    setCanPrev(emblaApi.canScrollPrev());
    setCanNext(emblaApi.canScrollNext());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    onSelect();
    emblaApi.on("select", onSelect);
    emblaApi.on("reInit", onSelect);
    return () => {
      emblaApi.off("select", onSelect);
      emblaApi.off("reInit", onSelect);
    };
  }, [emblaApi, onSelect]);

  return (
    <section
      id="modules"
      className="py-24 sm:py-32 overflow-hidden"
      aria-label="Modules clés du studio DawJang"
    >
      <div className="mx-auto max-w-6xl px-5 sm:px-8 mb-12 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
        <div className="max-w-xl space-y-3">
          <h2 className="dj-display text-[36px] sm:text-[50px] leading-[1.04] text-[var(--dj-ink)]">
            Conçu autour de vos{" "}
            <span className="dj-display-italic text-[var(--dj-brand)]">
              vraies épreuves de faculté.
            </span>
          </h2>
          <p className="text-[16px] leading-[1.6] text-[var(--dj-ink-muted)]">
            Faites glisser les cartes pour parcourir les cinq moteurs qui
            composent votre atelier.
          </p>
        </div>

        {/* Tactile Carousel Controls */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => emblaApi?.scrollPrev()}
            disabled={!canPrev}
            aria-label="Module précédent"
            className="h-11 w-11 rounded-full border border-[var(--dj-line-strong)] bg-[var(--dj-surface)] text-[var(--dj-ink)] inline-flex items-center justify-center disabled:opacity-35 hover:border-[var(--dj-brand)] hover:text-[var(--dj-brand)] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => emblaApi?.scrollNext()}
            disabled={!canNext}
            aria-label="Module suivant"
            className="h-11 w-11 rounded-full border border-[var(--dj-line-strong)] bg-[var(--dj-surface)] text-[var(--dj-ink)] inline-flex items-center justify-center disabled:opacity-35 hover:border-[var(--dj-brand)] hover:text-[var(--dj-brand)] transition-colors"
          >
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Draggable Embla Horizontal Deck */}
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div ref={emblaRef} className="overflow-visible cursor-grab active:cursor-grabbing">
          <div className="flex gap-5">
            {SLIDES.map((slide) => {
              const Icon = slide.icon;
              return (
                <article
                  key={slide.id}
                  style={{ backgroundColor: slide.surfaceVar }}
                  className="min-w-0 shrink-0 basis-[84vw] max-w-[344px] sm:max-w-none sm:basis-[400px] lg:basis-[420px] rounded-[28px] border border-[var(--dj-line)] p-5 sm:p-7 flex flex-col justify-between gap-6 transition-transform duration-300 hover:-translate-y-1"
                >
                  <div className="space-y-5">
                    <div className="h-11 w-11 rounded-2xl bg-[var(--dj-surface)] border border-[var(--dj-line)] inline-flex items-center justify-center text-[var(--dj-brand)]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>

                    {slide.preview}

                    <div className="space-y-2.5">
                      <h3 className="text-[21px] font-semibold leading-[1.28] text-[var(--dj-ink)]">
                        {slide.title}
                      </h3>
                      <p className="text-[14.5px] leading-[1.65] text-[var(--dj-ink-muted)]">
                        {slide.description}
                      </p>
                    </div>
                  </div>

                  <div>
                    <Link
                      to={slide.to}
                      className="inline-flex items-center gap-2 text-[14.5px] font-semibold text-[var(--dj-brand)] hover:underline"
                    >
                      <span>{slide.cta}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Snap indicator pills */}
        <div className="mt-8 flex items-center justify-center gap-2">
          {SLIDES.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => emblaApi?.scrollTo(idx)}
              aria-label={`Aller au module ${idx + 1}`}
              className={`h-2 rounded-full transition-[width,background-color] duration-300 ${
                selectedIndex === idx
                  ? "w-8 bg-[var(--dj-brand)]"
                  : "w-2 bg-[var(--dj-line-strong)] hover:bg-[var(--dj-ink-muted)]"
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
};

export default ModulesDeckCarousel;
