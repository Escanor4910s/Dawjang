import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  FileUp,
  FileText,
  BookOpen,
  Play,
  Loader2,
  AlertCircle,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useFileReader } from "@/hooks/useFileReader";
import { getSavedCourses } from "@/pages/Library";
import { supabase } from "@/integrations/supabase/client";
import { untypedTable } from "@/lib/untypedDb";
import { normalizeCourseTitleKey } from "@/lib/pdf/courseSourceRef";
import type { SavedRemSummaryItem } from "@/lib/smart-flashcards/remSummaryBridge";
import type { SmartGenerationError } from "@/lib/smart-flashcards/smartAiGenerator";
import type { GenerateDeckRequest } from "@/hooks/useSmartSession";
import type { SmartQuotaInfo } from "@/lib/smart-flashcards/types";

interface CourseLite {
  id: string;
  title: string;
  subject: string;
  wordCount: number;
}

const BUILDER_COUNT_CHOICES = [4, 8, 12] as const;

interface SmartBuilderViewProps {
  remSummaries: SavedRemSummaryItem[];
  isGenerating: boolean;
  generationError: SmartGenerationError | null;
  quotaInfo: SmartQuotaInfo | null;
  cardsPerCycle?: number;
  isFreePlan?: boolean;
  hasExistingDecks?: boolean;
  onTrySampleChapter?: () => void;
  onChangeCardsPerCycle?: (count: 4 | 8 | 12) => void;
  onClearError: () => void;
  onGenerate: (req: GenerateDeckRequest) => Promise<unknown>;
}

export const SmartBuilderView: React.FC<SmartBuilderViewProps> = ({
  remSummaries,
  isGenerating,
  generationError,
  quotaInfo,
  cardsPerCycle = 8,
  isFreePlan = false,
  hasExistingDecks = false,
  onTrySampleChapter,
  onChangeCardsPerCycle,
  onClearError,
  onGenerate,
}) => {
  const effectiveCount: 4 | 8 | 12 =
    cardsPerCycle === 4 || cardsPerCycle === 12
      ? isFreePlan && cardsPerCycle > 8
        ? 8
        : cardsPerCycle
      : 8;
  const navigate = useNavigate();
  const { readFile, isReading } = useFileReader();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [sourceTab, setSourceTab] = useState<"document" | "summaries" | "library">("document");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [libraryCourses, setLibraryCourses] = useState<CourseLite[]>([]);
  const [loadingCourseId, setLoadingCourseId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadLibrary = async () => {
      const map = new Map<string, CourseLite>();
      const seenTitles = new Set<string>();

      const addItem = (item: CourseLite) => {
        const titleKey = normalizeCourseTitleKey(item.title);
        if (map.has(item.id) || (titleKey && seenTitles.has(titleKey))) return;
        map.set(item.id, item);
        if (titleKey) seenTitles.add(titleKey);
      };

      // 1. Priorité aux cours Supabase avec PDF converti (`ready`) pour toujours relier l'UUID cloud
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const uid = sessionData.session?.user?.id;
        if (uid) {
          const { data } = await untypedTable("courses")
            .select(
              "id, title, file_name, viewer_pdf_path, conversion_status, original_file_path"
            )
            .eq("user_id", uid)
            .order("created_at", { ascending: false })
            .limit(80);
          if (Array.isArray(data)) {
            const rows = (
              data as Array<{
                id: string;
                title?: string;
                file_name?: string;
                viewer_pdf_path?: string | null;
                conversion_status?: string | null;
                original_file_path?: string | null;
              }>
            ).slice();

            const rankRow = (r: (typeof rows)[number]) => {
              if (r.conversion_status === "ready" && r.viewer_pdf_path) return 3;
              if (r.original_file_path) return 2;
              return 1;
            };
            rows.sort((a, b) => rankRow(b) - rankRow(a));

            for (const row of rows) {
              if (!row?.id) continue;
              addItem({
                id: row.id,
                title: row.title || row.file_name || "Cours",
                subject: "Bibliothèque",
                wordCount: 0,
              });
            }
          }
        }
      } catch {
        // fallback local courses
      }

      // 2. Repli localStorage uniquement pour les cours absents du cloud
      for (const c of getSavedCourses()) {
        addItem({
          id: c.id,
          title: c.title,
          subject: c.subject || "Général",
          wordCount: c.wordCount || 0,
        });
      }

      if (active) setLibraryCourses(Array.from(map.values()));
    };
    void loadLibrary();
    return () => {
      active = false;
    };
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadError(null);
    onClearError();

    const result = await readFile(file);
    // Correction P0 : vérifie strictement result.success et la longueur du texte extrait
    if (!result || !result.success || !result.content || result.content.trim().length < 30) {
      setSourceFile(null);
      setUploadError(
        result?.error ||
          "Impossible d'extraire du texte exploitable de ce fichier (30 caractères minimum)."
      );
      return;
    }

    setSourceFile(file);
    setTitle(file.name.replace(/\.[^.]+$/, ""));
    setContent(result.content);
  };

  const handleSubmitText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (content.trim().length < 30 || isGenerating) return;
    setUploadError(null);
    try {
      await onGenerate({
        title: title.trim() || "Cours Universitaire",
        content: content.trim(),
        count: effectiveCount,
        sourceType: "text",
        originalFile: sourceFile,
      });
    } catch {
      // affiché via generationError
    }
  };

  const handleGenerateFromSummary = async (summary: SavedRemSummaryItem) => {
    if (isGenerating) return;
    setUploadError(null);
    try {
      await onGenerate({
        title: summary.title,
        content: summary.content,
        count: effectiveCount,
        objectives: summary.objectives,
        sourceType: "summary_rem",
        sourceSummaryId: summary.id,
      });
    } catch {
      // affiché via generationError
    }
  };

  const handleGenerateFromCourse = async (course: CourseLite) => {
    if (isGenerating || loadingCourseId) return;
    setUploadError(null);
    setLoadingCourseId(course.id);

    try {
      let fullContent = getSavedCourses().find((c) => c.id === course.id)?.content || "";
      if (fullContent.trim().length < 60) {
        const { data } = await untypedTable("courses")
          .select("content")
          .eq("id", course.id)
          .maybeSingle();
        fullContent = String((data as { content?: unknown } | null)?.content || "");
      }
      if (fullContent.trim().length < 30) {
        setUploadError(
          "Ce cours ne contient pas encore assez de texte extrait. Importez le document d'origine."
        );
        return;
      }
      await onGenerate({
        title: course.title,
        content: fullContent,
        count: effectiveCount,
        sourceType: "course",
        sourceCourseId: course.id,
      });
    } catch {
      // affiché via generationError
    } finally {
      setLoadingCourseId(null);
    }
  };

  const activeError = uploadError || generationError?.message || null;

  return (
    <div className="mx-auto max-w-3xl overflow-x-hidden space-y-5">
      {/* Commutateur de source + Sélecteur exact du nombre de cartes (4 / 8 / 12) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Source du paquet Smart"
          className="inline-flex flex-wrap items-center rounded-xl border border-border bg-secondary/60 p-1"
        >
          {[
            { id: "document" as const, label: "Importer ou coller", icon: FileUp },
            {
              id: "summaries" as const,
              label: `Résumés Rem (${remSummaries.length})`,
              icon: FileText,
            },
            {
              id: "library" as const,
              label: `Bibliothèque (${libraryCourses.length})`,
              icon: BookOpen,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={sourceTab === tab.id}
                onClick={() => {
                  setSourceTab(tab.id);
                  setUploadError(null);
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                  sourceTab === tab.id
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label="Nombre de Smart Flashcards"
          className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-secondary/60 p-1"
        >
          <span className="px-2 text-[11px] font-medium text-muted-foreground">Cartes</span>
          <div className="grid grid-cols-3 gap-1">
            {BUILDER_COUNT_CHOICES.map((n) => {
              const locked = isFreePlan && n > 8;
              const active = effectiveCount === n;
              return (
                <button
                  key={n}
                  type="button"
                  aria-pressed={active}
                  disabled={locked || isGenerating}
                  title={locked ? "Disponible à partir du plan Taoïste" : `${n} Smart Flashcards`}
                  onClick={() => onChangeCardsPerCycle?.(n)}
                  className={cn(
                    "h-11 sm:h-9 min-w-[2.75rem] rounded-lg px-2.5 font-mono text-xs font-semibold tabular-nums transition-colors disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "bg-card text-primary shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {n}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Alerte d'erreur claire et actionnable */}
      {activeError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{activeError}</span>
          </div>
          {generationError?.upgradeRequired && (
            <Button
              type="button"
              size="sm"
              onClick={() => navigate("/tarifs")}
              className="h-8 rounded-lg text-xs"
            >
              Voir les offres
            </Button>
          )}
        </div>
      )}

      {/* SOURCE 1 : Document ou Texte */}
      {sourceTab === "document" && (
        <form
          onSubmit={(e) => void handleSubmitText(e)}
          className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row gap-2.5">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Titre du cours ou du chapitre…"
              className="h-10 flex-1 rounded-xl text-sm"
            />
            <input
              id="smart-builder-file-upload"
              name="smartBuilderFile"
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.pptx,.ppt,.txt,.md"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <Button
              type="button"
              variant="outline"
              disabled={isReading || isGenerating}
              onClick={() => fileInputRef.current?.click()}
              className="h-10 shrink-0 rounded-xl text-xs gap-1.5"
            >
              {isReading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isReading ? "Lecture du fichier…" : "Importer PDF / PPTX / DOCX"}</span>
            </Button>
          </div>

          <Textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={8}
            placeholder="Collez votre cours, vos notes ou importez un fichier ci-dessus…"
            className="rounded-xl text-sm leading-relaxed"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-muted-foreground tabular-nums">
              <span>{content.trim().length.toLocaleString("fr-FR")} caractères</span>
              {sourceFile && (
                <span className="inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-0.5 font-sans text-[11px] text-foreground">
                  <FileText className="h-3 w-3 text-primary" aria-hidden="true" />
                  <span className="max-w-[180px] truncate">{sourceFile.name}</span>
                </span>
              )}
              {quotaInfo && (
                <span>
                  Reste aujourd&apos;hui : {quotaInfo.remainingDay}/{quotaInfo.dailyLimit}
                </span>
              )}
            </div>

            <Button
              type="submit"
              disabled={content.trim().length < 30 || isGenerating || isReading}
              className="min-h-[44px] sm:min-h-0 sm:h-10 rounded-xl px-5 text-xs font-semibold gap-2"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Création du paquet…</span>
                </>
              ) : (
                <>
                  <span>Lancer Smart Flashcards</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </Button>
          </div>

          {!hasExistingDecks && onTrySampleChapter && (
            <div className="flex items-center justify-between gap-3 border-t border-border/70 pt-3.5 text-xs">
              <span className="text-muted-foreground">
                Pas encore de cours sous la main ?
              </span>
              <button
                type="button"
                disabled={isGenerating}
                onClick={onTrySampleChapter}
                className="inline-flex min-h-[44px] sm:min-h-0 items-center gap-1.5 rounded-lg px-2 py-1 font-medium text-primary hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                <span>Essayer sur un chapitre exemple</span>
              </button>
            </div>
          )}
        </form>
      )}

      {/* SOURCE 2 : Pont 1-clic Résumés Rem */}
      {sourceTab === "summaries" && (
        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          {remSummaries.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-foreground">
                Aucun résumé Rem trouvé pour l&apos;instant
              </p>
              <p className="text-xs text-muted-foreground">
                Créez une synthèse dans l&apos;onglet Résumés : elle apparaîtra automatiquement ici
                pour une conversion 1-clic.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/70">
              {remSummaries.map((sum) => (
                <div
                  key={sum.id}
                  className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-secondary/35 transition-colors"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-medium text-foreground truncate">{sum.title}</p>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
                      <span>{sum.subject}</span>
                      <span className="font-mono">{sum.wordCount} mots</span>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={isGenerating}
                    onClick={() => void handleGenerateFromSummary(sum)}
                    className="h-8 rounded-xl text-xs font-semibold gap-1.5 shrink-0"
                  >
                    {isGenerating ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <>
                        <span>Créer</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </>
                    )}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SOURCE 3 : Pont 1-clic Bibliothèque */}
      {sourceTab === "library" && (
        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          {libraryCourses.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-foreground">
                Votre bibliothèque de cours est vide
              </p>
              <p className="text-xs text-muted-foreground">
                Importez directement un PDF ou un PowerPoint dans l&apos;onglet « Importer ou coller ».
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/70">
              {libraryCourses.map((course) => {
                const isBusy = loadingCourseId === course.id;
                return (
                  <div
                    key={course.id}
                    className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-secondary/35 transition-colors"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-sm font-medium text-foreground truncate">{course.title}</p>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground tabular-nums">
                        <span>{course.subject}</span>
                        {course.wordCount > 0 && (
                          <span className="font-mono">{course.wordCount} mots</span>
                        )}
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      disabled={isGenerating || Boolean(loadingCourseId)}
                      onClick={() => void handleGenerateFromCourse(course)}
                      className="h-8 rounded-xl text-xs font-semibold gap-1.5 shrink-0"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <>
                          <span>Créer</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </>
                      )}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
