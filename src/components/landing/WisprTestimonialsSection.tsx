import React, { useCallback } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { ArrowLeft, ArrowRight } from "lucide-react";

type TestimonialCardItem =
  | {
      kind: "landscape";
      id: string;
      quote: string;
      author: string;
      role: string;
      image: string;
      surfaceVar: string;
      stats: Array<{ value: string; label: string }>;
      waveOffsetClass: string;
    }
  | {
      kind: "square";
      id: string;
      quote: string;
      author: string;
      role: string;
      avatar?: string;
      surfaceVar: string;
      waveOffsetClass: string;
    }
  | {
      kind: "photo-overlay";
      id: string;
      quote: string;
      author: string;
      role: string;
      image: string;
      waveOffsetClass: string;
    };

const TESTIMONIALS: TestimonialCardItem[] = [
  {
    kind: "landscape",
    id: "t-awa",
    quote:
      "“En uploadant mes annales d'hématologie avec le cours de LLC, j'ai retrouvé exactement les Groupages et les pièges de seuils du professeur le jour du partiel.”",
    author: "Awa Ndiaye",
    role: "Master 1 Médecine · FMPO UCAD Dakar",
    image: "/images/landing/student-awa.jpg",
    surfaceVar: "var(--dj-surface-iris)",
    stats: [
      { value: "16,5/20", label: "au partiel S8" },
      { value: "2 h", label: "gagnées / cours" },
    ],
    waveOffsetClass: "md:-translate-y-2",
  },
  {
    kind: "square",
    id: "t-cheikh",
    quote:
      "“Le mode Niveau Concours ne pose aucune définition cadeau : il oblige à croiser le terrain, le bilan biologique et la contre-indication comme à l'Internat.”",
    author: "Dr. Cheikh Tidiane Sow",
    role: "Interne des Hôpitaux · Dakar",
    avatar: "/images/landing/intern-cheikh.jpg",
    surfaceVar: "var(--dj-surface-sage)",
    waveOffsetClass: "md:translate-y-4",
  },
  {
    kind: "photo-overlay",
    id: "t-ines",
    quote:
      "“Je ne relis plus jamais un polycopié trois fois à vide. Mes erreurs de la veille reviennent toutes seules dans FSRS-6.”",
    author: "Inès Benali",
    role: "4e année Médecine · Rabat",
    image: "/images/landing/student-ines.jpg",
    waveOffsetClass: "md:-translate-y-3",
  },
  {
    kind: "landscape",
    id: "t-lucas",
    quote:
      "“Les cas cliniques progressifs à tiroirs verrouillés changent tout : impossible de tricher avec le bilan du Temps 2 avant d'avoir posé ses hypothèses.”",
    author: "Lucas Meyer",
    role: "Externe en Médecine · Lyon",
    image: "/images/landing/extern-lucas.jpg",
    surfaceVar: "var(--dj-surface-sand)",
    stats: [
      { value: "45 QCM", label: "bouclés en 48 min" },
      { value: "91 %", label: "sur les reprises" },
    ],
    waveOffsetClass: "md:translate-y-3",
  },
  {
    kind: "square",
    id: "t-mariama",
    quote:
      "“La présentation des séries chapitre par chapitre sans la conclusion évite de se noyer sous cinquante quiz en vrac à deux semaines des examens.”",
    author: "Mariama Ba",
    role: "Master 2 Médecine · UFR 2S Saint-Louis",
    surfaceVar: "var(--dj-surface-butter)",
    waveOffsetClass: "md:-translate-y-1",
  },
];

/**
 * Wispr Flow AI-inspired Testimonials Wave Section (modeled on wisprflow.ai section_new-testi).
 * Features a sweeping background SVG ribbon curve + mixed Landscape Portrait+Stats cards,
 * Tinted Editorial Square cards, and Photo-Overlay cards gliding along a subtle wave arc.
 */
export const WisprTestimonialsSection: React.FC = () => {
  const [emblaRef, emblaApi] = useEmblaCarousel({
    align: "center",
    loop: true,
    dragFree: true,
  });

  const scrollPrev = useCallback(() => emblaApi?.scrollPrev(), [emblaApi]);
  const scrollNext = useCallback(() => emblaApi?.scrollNext(), [emblaApi]);

  return (
    <section
      id="avis"
      className="relative py-24 sm:py-32 overflow-hidden"
      aria-label="Avis des étudiants et internes en médecine"
    >
      {/* Sweeping organic Wispr Flow wave ribbon behind the cards */}
      <svg
        viewBox="0 0 1440 360"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute left-0 right-0 top-1/2 -translate-y-1/2 w-full h-[290px] sm:h-[340px] z-0 opacity-75"
      >
        <path
          d="M -60 250 C 260 60, 520 330, 820 165 C 1090 15, 1280 265, 1500 130"
          fill="none"
          stroke="var(--dj-brand)"
          strokeOpacity="0.13"
          strokeWidth="36"
          strokeLinecap="round"
        />
      </svg>

      <div className="relative z-10 mx-auto max-w-6xl px-5 sm:px-8 mb-14 text-center space-y-3">
        <h2 className="dj-display text-[38px] sm:text-[56px] leading-[1.03] text-[var(--dj-ink)]">
          Adopté par ceux qui{" "}
          <span className="dj-display-italic text-[var(--dj-brand)]">
            jouent leur semestre.
          </span>
        </h2>
        <p className="max-w-xl mx-auto text-[16px] leading-[1.6] text-[var(--dj-ink-muted)]">
          Étudiants en médecine et internes racontent comment DawJang a remplacé
          leurs nuits de relecture passive.
        </p>
      </div>

      {/* Horizontal Wave Slider */}
      <div className="relative z-10">
        <div
          ref={emblaRef}
          className="overflow-visible cursor-grab active:cursor-grabbing px-4 sm:px-8"
        >
          <div className="flex items-stretch gap-6 py-4">
            {TESTIMONIALS.map((item) => {
              if (item.kind === "landscape") {
                return (
                  <article
                    key={item.id}
                    style={{ backgroundColor: item.surfaceVar }}
                    className={`dj-testi-card shrink-0 w-[86vw] max-w-[344px] sm:max-w-none sm:w-[530px] p-5 sm:p-7 grid grid-cols-1 sm:grid-cols-12 gap-5 items-stretch ${item.waveOffsetClass}`}
                  >
                    <div className="sm:col-span-7 flex flex-col justify-between gap-5">
                      <p className="text-[16px] sm:text-[17px] font-medium leading-[1.55] text-[var(--dj-ink)]">
                        {item.quote}
                      </p>
                      <div>
                        <div className="text-[15px] font-semibold text-[var(--dj-ink)]">
                          {item.author}
                        </div>
                        <div className="text-[13px] text-[var(--dj-ink-muted)]">
                          {item.role}
                        </div>
                      </div>
                    </div>

                    <div className="sm:col-span-5 relative rounded-2xl overflow-hidden min-h-[210px] bg-[var(--dj-surface)]">
                      <img
                        src={item.image}
                        alt={item.author}
                        loading="lazy"
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                      <div className="absolute inset-x-2.5 bottom-2.5 grid grid-cols-2 gap-1.5">
                        {item.stats.map((st) => (
                          <div
                            key={st.label}
                            className="rounded-xl bg-black/70 backdrop-blur-md px-2.5 py-2 text-[#FFFFFF]"
                          >
                            <div className="font-mono-metric text-[15px] font-bold leading-tight">
                              {st.value}
                            </div>
                            <div className="text-[11px] leading-tight text-white/85">
                              {st.label}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </article>
                );
              }

              if (item.kind === "photo-overlay") {
                return (
                  <article
                    key={item.id}
                    className={`dj-testi-card shrink-0 w-[84vw] max-w-[330px] sm:max-w-none sm:w-[370px] min-h-[340px] relative flex flex-col justify-end p-4 ${item.waveOffsetClass}`}
                  >
                    <img
                      src={item.image}
                      alt={item.author}
                      loading="lazy"
                      className="absolute inset-0 w-full h-full object-cover"
                    />
                    <div
                      style={{ backgroundColor: "var(--dj-surface-butter)" }}
                      className="relative z-10 rounded-2xl p-5 border border-black/10 space-y-3 shadow-lg"
                    >
                      <p className="text-[15px] font-medium leading-[1.5] text-[#121615]">
                        {item.quote}
                      </p>
                      <div>
                        <div className="text-[14px] font-semibold text-[#121615]">
                          {item.author}
                        </div>
                        <div className="text-[12.5px] text-[#505754]">
                          {item.role}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              }

              return (
                <article
                  key={item.id}
                  style={{ backgroundColor: item.surfaceVar }}
                  className={`dj-testi-card shrink-0 w-[84vw] max-w-[330px] sm:max-w-none sm:w-[370px] p-5 sm:p-7 flex flex-col justify-between gap-6 ${item.waveOffsetClass}`}
                >
                  <p className="text-[16px] sm:text-[17px] font-medium leading-[1.58] text-[var(--dj-ink)]">
                    {item.quote}
                  </p>
                  <div className="flex items-center gap-3">
                    {item.avatar && (
                      <img
                        src={item.avatar}
                        alt={item.author}
                        loading="lazy"
                        className="h-11 w-11 rounded-full object-cover border border-[var(--dj-line-strong)] shrink-0"
                      />
                    )}
                    <div>
                      <div className="text-[15px] font-semibold text-[var(--dj-ink)]">
                        {item.author}
                      </div>
                      <div className="text-[13px] text-[var(--dj-ink-muted)]">
                        {item.role}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Navigation Buttons */}
        <div className="mt-8 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={scrollPrev}
            aria-label="Témoignage précédent"
            className="h-11 w-11 rounded-full border border-[var(--dj-line-strong)] bg-[var(--dj-surface)] text-[var(--dj-ink)] inline-flex items-center justify-center hover:border-[var(--dj-brand)] hover:text-[var(--dj-brand)] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={scrollNext}
            aria-label="Témoignage suivant"
            className="h-11 w-11 rounded-full border border-[var(--dj-line-strong)] bg-[var(--dj-surface)] text-[var(--dj-ink)] inline-flex items-center justify-center hover:border-[var(--dj-brand)] hover:text-[var(--dj-brand)] transition-colors"
          >
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>
  );
};

export default WisprTestimonialsSection;
