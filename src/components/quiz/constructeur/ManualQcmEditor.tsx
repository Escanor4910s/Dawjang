import React, { useEffect, useRef, useState } from "react";
import type {
  CourseSourceItem,
  OptionLetter,
  QuizQuestion,
  QuizSeriesSession,
} from "@/types/quiz";
import {
  createEmptyManualDraft,
  createUuid,
  formatMinuteTimestamp,
  LETTERS,
  type ManualQuestionDraft,
} from "@/lib/qcmConstructeurHelpers";
import {
  AlertCircle,
  Check,
  ChevronDown,
  Copy,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";

const MANUAL_DRAFT_KEY = "dawjang_qcm_manual_draft_v4";

interface PersistedManualDraft {
  title: string;
  drafts: ManualQuestionDraft[];
}

function loadSavedManualDraft(): PersistedManualDraft | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(MANUAL_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedManualDraft>;
    if (!Array.isArray(parsed.drafts) || parsed.drafts.length === 0) return null;
    return {
      title: typeof parsed.title === "string" ? parsed.title : "",
      drafts: parsed.drafts,
    };
  } catch {
    return null;
  }
}

interface ManualQcmEditorProps {
  selectedCourse: CourseSourceItem | null;
  onSaveSeries: (series: QuizSeriesSession) => void;
}

const FORMAT_META: Array<{
  id: ManualQuestionDraft["format"];
  label: string;
}> = [
  { id: "election", label: "Élection" },
  { id: "censure", label: "Censure" },
  { id: "complement_multiple", label: "QRM (1–5)" },
];

export const ManualQcmEditor: React.FC<ManualQcmEditorProps> = ({
  selectedCourse,
  onSaveSeries,
}) => {
  const initialDraft = useRef<PersistedManualDraft | null>(loadSavedManualDraft());

  const [seriesTitle, setSeriesTitle] = useState<string>(
    () => initialDraft.current?.title || ""
  );
  const [drafts, setDrafts] = useState<ManualQuestionDraft[]>(() =>
    initialDraft.current?.drafts && initialDraft.current.drafts.length > 0
      ? initialDraft.current.drafts
      : [createEmptyManualDraft(0)]
  );
  const [validationErrors, setValidationErrors] = useState<Record<string, string[]>>({});
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);

  // Empêche l'effet de sauvegarde de ressusciter un brouillon juste après enregistrement ou reset
  const suppressPersistRef = useRef(false);

  useEffect(() => {
    if (suppressPersistRef.current) {
      suppressPersistRef.current = false;
      return;
    }
    const hasContent =
      seriesTitle.trim().length > 0 ||
      drafts.some(
        (d) =>
          d.stem.trim().length > 0 ||
          d.options.some((o) => o.trim().length > 0) ||
          d.explanation.trim().length > 0
      );

    const timer = window.setTimeout(() => {
      try {
        if (!hasContent) {
          localStorage.removeItem(MANUAL_DRAFT_KEY);
          setDraftSavedAt(null);
          return;
        }
        const payload: PersistedManualDraft = { title: seriesTitle, drafts };
        localStorage.setItem(MANUAL_DRAFT_KEY, JSON.stringify(payload));
        const now = new Date();
        setDraftSavedAt(
          `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
        );
      } catch {
        // ignore storage quota
      }
    }, 800);

    return () => window.clearTimeout(timer);
  }, [seriesTitle, drafts]);

  const updateDraft = (id: string, updater: (d: ManualQuestionDraft) => ManualQuestionDraft) => {
    setDrafts((prev) => prev.map((d) => (d.id === id ? updater(d) : d)));
    setValidationErrors((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setGlobalError(null);
  };

  const toggleCorrectLetter = (id: string, letter: OptionLetter) => {
    updateDraft(id, (d) => {
      if (d.format === "election" || d.format === "censure") {
        return { ...d, correctLetters: [letter] };
      }
      const exists = d.correctLetters.includes(letter);
      const next = exists
        ? d.correctLetters.filter((l) => l !== letter)
        : [...d.correctLetters, letter].sort();
      return { ...d, correctLetters: next };
    });
  };

  const handleFormatChange = (id: string, format: ManualQuestionDraft["format"]) => {
    updateDraft(id, (d) => ({
      ...d,
      format,
      correctLetters:
        format === "complement_multiple"
          ? d.correctLetters.length > 0
            ? d.correctLetters
            : ["A"]
          : [d.correctLetters[0] || "A"],
    }));
  };

  const handleAddQuestion = () => {
    const nextDraft = createEmptyManualDraft(drafts.length);
    setDrafts((prev) => [...prev, nextDraft]);
    window.setTimeout(() => {
      document
        .getElementById(`manual-card-${nextDraft.id}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
  };

  const handleDuplicateQuestion = (draft: ManualQuestionDraft) => {
    const clone: ManualQuestionDraft = {
      ...draft,
      id: `draft_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      options: [...draft.options] as [string, string, string, string, string],
      correctLetters: [...draft.correctLetters],
      optionRationales: [...draft.optionRationales] as [string, string, string, string, string],
    };
    setDrafts((prev) => {
      const idx = prev.findIndex((d) => d.id === draft.id);
      if (idx === -1) return [...prev, clone];
      const next = [...prev];
      next.splice(idx + 1, 0, clone);
      return next;
    });
  };

  const handleRemoveQuestion = (id: string) => {
    setDrafts((prev) => {
      if (prev.length <= 1) return [createEmptyManualDraft(0)];
      return prev.filter((d) => d.id !== id);
    });
  };

  const handleResetAll = () => {
    suppressPersistRef.current = true;
    try {
      localStorage.removeItem(MANUAL_DRAFT_KEY);
    } catch {
      // ignore
    }
    setSeriesTitle("");
    setDrafts([createEmptyManualDraft(0)]);
    setValidationErrors({});
    setGlobalError(null);
    setDraftSavedAt(null);
  };

  const handleSave = () => {
    const errorsByCard: Record<string, string[]> = {};
    const effectiveTitle =
      seriesTitle.trim() || selectedCourse?.cleanRootName || "Série rédigée manuellement";

    drafts.forEach((d) => {
      const errs: string[] = [];
      if (d.stem.trim().length < 8) {
        errs.push("L'énoncé doit contenir au moins 8 caractères.");
      }
      const emptyLetters = LETTERS.filter((_, idx) => d.options[idx].trim().length === 0);
      if (emptyLetters.length > 0) {
        errs.push(
          `Complétez les propositions manquantes : ${emptyLetters.join(", ")} (5 propositions A–E requises).`
        );
      }
      if (d.correctLetters.length === 0) {
        errs.push("Sélectionnez au moins une proposition attendue.");
      }
      if (
        (d.format === "election" || d.format === "censure") &&
        d.correctLetters.length !== 1
      ) {
        errs.push("Ce format attend exactement 1 lettre sélectionnée.");
      }
      if (errs.length > 0) {
        errorsByCard[d.id] = errs;
      }
    });

    if (Object.keys(errorsByCard).length > 0) {
      setValidationErrors(errorsByCard);
      const firstId = Object.keys(errorsByCard)[0];
      setGlobalError(
        `Corrigez ${Object.keys(errorsByCard).length} question${
          Object.keys(errorsByCard).length > 1 ? "s" : ""
        } incomplète${Object.keys(errorsByCard).length > 1 ? "s" : ""} avant d'enregistrer.`
      );
      document
        .getElementById(`manual-card-${firstId}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    const seriesId = createUuid();
    const questions: QuizQuestion[] = drafts.map((d, idx) => ({
      id: `${seriesId}_q_${idx + 1}`,
      index: idx + 1,
      archetype: d.format,
      cognitiveTier: "mecanismes",
      stem: d.stem.trim(),
      conceptTag: effectiveTitle,
      options: LETTERS.map((letter, oi) => ({
        letter,
        text: d.options[oi].trim(),
        rationale: d.optionRationales[oi]?.trim() || undefined,
      })),
      correctLetter: d.correctLetters[0],
      correctLetters: [...d.correctLetters],
      globalExplanation:
        d.explanation.trim() ||
        `Réponse attendue : ${d.correctLetters.join(", ")}.`,
    }));

    const archetypes = Array.from(new Set(questions.map((q) => q.archetype)));

    const newSeries: QuizSeriesSession = {
      id: seriesId,
      courseRootTitle: selectedCourse?.cleanRootName || effectiveTitle,
      seriesNumber: 1,
      displayTitle: effectiveTitle,
      createdAt: formatMinuteTimestamp(),
      archetypes,
      cognitiveTier: "mecanismes",
      questions,
      userAnswers: {},
    };

    suppressPersistRef.current = true;
    try {
      localStorage.removeItem(MANUAL_DRAFT_KEY);
    } catch {
      // ignore
    }
    setSeriesTitle("");
    setDrafts([createEmptyManualDraft(0)]);
    setValidationErrors({});
    setGlobalError(null);
    setDraftSavedAt(null);

    onSaveSeries(newSeries);
  };

  return (
    <div className="mx-auto max-w-[760px] pb-28">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[24px] font-semibold tracking-[-0.02em] text-foreground">
            Rédiger des QCM
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Composez vos propres items A–E (annales papier, fiches de TD) avec correction détaillée.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {draftSavedAt && (
            <span className="text-xs text-muted-foreground tabular-nums">
              Brouillon sauvegardé à {draftSavedAt}
            </span>
          )}
          <button
            type="button"
            onClick={handleResetAll}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Réinitialiser
          </button>
        </div>
      </div>

      {/* Titre de la série */}
      <div className="mb-5 rounded-xl border border-border bg-card p-5">
        <label
          htmlFor="manual-series-title"
          className="block text-sm font-semibold text-foreground"
        >
          Titre de la série
        </label>
        <input
          id="manual-series-title"
          type="text"
          value={seriesTitle}
          onChange={(e) => {
            setSeriesTitle(e.target.value);
            setGlobalError(null);
          }}
          placeholder={
            selectedCourse
              ? `Ex : Annales ${selectedCourse.cleanRootName}`
              : "Ex : Sémiologie cardiaque — TD n°3"
          }
          className="mt-2 h-11 w-full rounded-lg border border-border bg-secondary/40 px-3.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:bg-card focus:outline-none focus:ring-2 focus:ring-ring/20"
        />
        {selectedCourse && (
          <p className="mt-2 text-xs text-muted-foreground">
            Rattachée au cours : <span className="font-medium text-foreground">{selectedCourse.cleanRootName}</span>
          </p>
        )}
      </div>

      {globalError && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-500/10 px-4 py-3 text-sm text-rose-800 dark:border-rose-800 dark:text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{globalError}</span>
        </div>
      )}

      {/* Liste des questions rédigées */}
      <div className="space-y-5">
        {drafts.map((draft, qIdx) => {
          const cardErrors = validationErrors[draft.id] || [];
          const isCensure = draft.format === "censure";
          return (
            <section
              key={draft.id}
              id={`manual-card-${draft.id}`}
              aria-label={`Question ${qIdx + 1}`}
              className={`rounded-xl border bg-card p-5 transition-colors ${
                cardErrors.length > 0
                  ? "border-rose-400 dark:border-rose-700"
                  : "border-border"
              }`}
            >
              {/* En-tête de la question */}
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-7 min-w-[28px] items-center justify-center rounded-md bg-secondary px-2 text-xs font-semibold text-foreground tabular-nums">
                    Q{qIdx + 1}
                  </span>

                  <div
                    role="radiogroup"
                    aria-label={`Format de la question ${qIdx + 1}`}
                    className="inline-flex rounded-lg border border-border bg-secondary/50 p-0.5"
                  >
                    {FORMAT_META.map((fmt) => {
                      const active = draft.format === fmt.id;
                      return (
                        <button
                          key={fmt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => handleFormatChange(draft.id, fmt.id)}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            active
                              ? "bg-card text-foreground shadow-sm"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {fmt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleDuplicateQuestion(draft)}
                    aria-label={`Dupliquer la question ${qIdx + 1}`}
                    title="Dupliquer"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Copy className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveQuestion(draft.id)}
                    aria-label={`Supprimer la question ${qIdx + 1}`}
                    title="Supprimer"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-rose-500/10 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {cardErrors.length > 0 && (
                <ul className="mb-4 space-y-1 rounded-lg border border-rose-300 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-800 dark:border-rose-800 dark:text-rose-200">
                  {cardErrors.map((err, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{err}</span>
                    </li>
                  ))}
                </ul>
              )}

              {/* Énoncé */}
              <div className="mb-4">
                <label
                  htmlFor={`stem-${draft.id}`}
                  className="mb-1.5 block text-xs font-medium text-muted-foreground"
                >
                  Énoncé
                </label>
                <textarea
                  id={`stem-${draft.id}`}
                  rows={2}
                  value={draft.stem}
                  onChange={(e) =>
                    updateDraft(draft.id, (d) => ({ ...d, stem: e.target.value }))
                  }
                  placeholder={
                    isCensure
                      ? "Ex : Parmi les signes suivants, tous orientent vers une anémie ferriprive SAUF UN, lequel ?"
                      : "Ex : Quel examen biologique confirme le mieux la carence martiale pure ?"
                  }
                  className="w-full resize-y min-h-[120px] rounded-lg border border-border bg-secondary/40 px-3.5 py-2.5 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:border-primary focus:bg-card focus:outline-none focus:ring-2 focus:ring-ring/20"
                />
              </div>

              {/* Propositions A-E */}
              <div className="mb-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    Propositions A–E{" "}
                    <span className="font-normal">
                      ({isCensure
                        ? "cliquez la lettre de l'intrus faux"
                        : draft.format === "complement_multiple"
                        ? "cliquez toutes les réponses exactes"
                        : "cliquez la lettre exacte"})
                    </span>
                  </span>
                  <span className="text-xs font-semibold text-foreground tabular-nums">
                    Attendu : {draft.correctLetters.length > 0 ? draft.correctLetters.join(", ") : "—"}
                  </span>
                </div>

                <div className="space-y-2">
                  {LETTERS.map((letter, oi) => {
                    const isSelected = draft.correctLetters.includes(letter);
                    return (
                      <div key={letter} className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            aria-pressed={isSelected}
                            aria-label={`Marquer ${letter} comme ${
                              isCensure ? "intrus faux" : "réponse exacte"
                            }`}
                            onClick={() => toggleCorrectLetter(draft.id, letter)}
                            className={`inline-flex h-9 min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-lg border text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                              isSelected
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-border bg-secondary/40 text-foreground hover:border-primary"
                            }`}
                          >
                            <span>{letter}</span>
                            {isSelected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                          </button>

                          <input
                            id={`manual-qcm-${draft.id}-opt-${letter}`}
                            name={`option-${draft.id}-${letter}`}
                            type="text"
                            value={draft.options[oi]}
                            aria-label={`Texte de la proposition ${letter}`}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateDraft(draft.id, (d) => {
                                const nextOpts = [...d.options] as [
                                  string,
                                  string,
                                  string,
                                  string,
                                  string
                                ];
                                nextOpts[oi] = val;
                                return { ...d, options: nextOpts };
                              });
                            }}
                            placeholder={`Proposition ${letter}`}
                            className="h-9 flex-1 rounded-lg border border-border bg-secondary/40 px-3 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:bg-card focus:outline-none focus:ring-2 focus:ring-ring/20"
                          />
                        </div>

                        {draft.showPerItemRationales && (
                          <div className="pl-[52px]">
                            <input
                              id={`manual-qcm-${draft.id}-rat-${letter}`}
                              name={`rationale-${draft.id}-${letter}`}
                              type="text"
                              value={draft.optionRationales[oi]}
                              aria-label={`Justification de la proposition ${letter}`}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateDraft(draft.id, (d) => {
                                  const nextRat = [...d.optionRationales] as [
                                    string,
                                    string,
                                    string,
                                    string,
                                    string
                                  ];
                                  nextRat[oi] = val;
                                  return { ...d, optionRationales: nextRat };
                                });
                              }}
                              placeholder={`Pourquoi ${letter} est ${isSelected ? "attendue" : "écartée"}…`}
                              className="h-8 w-full rounded-md border border-border bg-card px-2.5 text-xs text-muted-foreground placeholder:text-muted-foreground/70 focus:border-primary focus:text-foreground focus:outline-none"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    updateDraft(draft.id, (d) => ({
                      ...d,
                      showPerItemRationales: !d.showPerItemRationales,
                    }))
                  }
                  className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      draft.showPerItemRationales ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                  {draft.showPerItemRationales
                    ? "Masquer les justifications par proposition"
                    : "Ajouter des justifications par proposition (A–E)"}
                </button>
              </div>

              {/* Correction globale */}
              <div>
                <label
                  htmlFor={`expl-${draft.id}`}
                  className="mb-1.5 block text-xs font-medium text-muted-foreground"
                >
                  Correction commentée (facultatif)
                </label>
                <textarea
                  id={`expl-${draft.id}`}
                  rows={2}
                  value={draft.explanation}
                  onChange={(e) =>
                    updateDraft(draft.id, (d) => ({ ...d, explanation: e.target.value }))
                  }
                  placeholder="Rappel physiopathologique ou règle de cours à retenir…"
                  className="w-full resize-y rounded-lg border border-border bg-secondary/40 px-3.5 py-2 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus:border-primary focus:bg-card focus:outline-none focus:ring-2 focus:ring-ring/20"
                />
              </div>
            </section>
          );
        })}
      </div>

      {/* Barre d'actions finale */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-5 py-4">
        <button
          type="button"
          onClick={handleAddQuestion}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-border bg-secondary/50 px-4 text-sm font-medium text-foreground transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Ajouter une question
        </button>

        <button
          type="button"
          onClick={handleSave}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          Enregistrer la série ({drafts.length} QCM)
        </button>
      </div>
    </div>
  );
};
