// src/components/flashcards/CourseLibraryModal.tsx
// Sélecteur de bibliothèque interne aligné sur Library.tsx (Dossiers / Grille / Liste, ExpandableSearch, Tri)

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowUpDown,
  BookOpen,
  Check,
  Folder,
  LayoutGrid,
  List as ListIcon,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ExpandableSearch } from "@/components/ui/ExpandableSearch";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatCourseDate } from "@/pages/Library";
import {
  buildCleanCoursePreview,
  groupItemsBySubject,
  normalizeEntityKey,
} from "@/lib/studioLibraryHelpers";
import type { LibraryCourseItem } from "@/lib/flashcards/libraryAdapter";

type ModalViewMode = "folders" | "grid" | "list";
type ModalSortMode = "recent" | "title" | "length";

interface CourseLibraryModalProps {
  open: boolean;
  courses: LibraryCourseItem[];
  selectedCourseId: string;
  onSelect: (course: LibraryCourseItem) => void;
  onClose: () => void;
}

export const CourseLibraryModal: React.FC<CourseLibraryModalProps> = ({
  open,
  courses,
  selectedCourseId,
  onSelect,
  onClose,
}) => {
  const [viewMode, setViewMode] = useState<ModalViewMode>("folders");
  const [sortMode, setSortMode] = useState<ModalSortMode>("recent");
  const [openedFolder, setOpenedFolder] = useState<string | null>(null);
  const [selectedSubject, setSelectedSubject] = useState<string>("Tous");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Réinitialise la recherche à chaque réouverture
  useEffect(() => {
    if (open) {
      setSearchQuery("");
    }
  }, [open]);

  // Même regroupement exact que Library.tsx (groupItemsBySubject)
  const subjectGroups = useMemo(
    () => groupItemsBySubject(courses, "Médecine Générale"),
    [courses]
  );

  const availableSubjects = useMemo(
    () => ["Tous", ...subjectGroups.map((g) => g.name)],
    [subjectGroups]
  );

  // Réconcilie le dossier ouvert et la matière sélectionnée si la bibliothèque évolue en arrière-plan
  useEffect(() => {
    if (openedFolder && !subjectGroups.some((g) => g.name === openedFolder)) {
      setOpenedFolder(null);
    }
    if (selectedSubject !== "Tous" && !availableSubjects.includes(selectedSubject)) {
      setSelectedSubject("Tous");
    }
  }, [openedFolder, selectedSubject, subjectGroups, availableSubjects]);

  const activeSubjectFilter =
    openedFolder || (viewMode === "folders" ? "Tous" : selectedSubject);
  const showingFoldersGrid =
    viewMode === "folders" && !openedFolder && !searchQuery.trim();

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = courses.filter((c) => {
      const matchesSubject =
        activeSubjectFilter === "Tous" ||
        normalizeEntityKey(c.subject) === normalizeEntityKey(activeSubjectFilter);
      const matchesSearch =
        !q ||
        (c.title || "").toLowerCase().includes(q) ||
        (c.subject || "").toLowerCase().includes(q);
      return matchesSubject && matchesSearch;
    });

    if (sortMode === "title") {
      return [...list].sort((a, b) => a.title.localeCompare(b.title, "fr"));
    }
    if (sortMode === "length") {
      return [...list].sort((a, b) => (b.wordCount || 0) - (a.wordCount || 0));
    }
    return list;
  }, [courses, activeSubjectFilter, searchQuery, sortMode]);

  const handlePickCourse = (course: LibraryCourseItem) => {
    onSelect(course);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent
        onEscapeKeyDown={(e) => {
          const activeEl = document.activeElement as HTMLElement | null;
          const isSearchFocused =
            activeEl?.getAttribute("aria-label") === "Rechercher dans la bibliothèque";
          if (searchQuery.trim().length > 0 || isSearchFocused) {
            e.preventDefault();
            setSearchQuery("");
            activeEl?.blur();
          }
        }}
        className="sm:max-w-[820px] max-h-[86dvh] flex flex-col p-0 sm:p-0 overflow-hidden rounded-2xl border border-border bg-card gap-0"
      >
        {/* En-tête */}
        <DialogHeader className="pl-5 pr-12 pt-5 pb-3.5 border-b border-border/70 shrink-0">
          <DialogTitle className="font-display text-base sm:text-lg font-semibold tracking-tight flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Bibliothèque de cours ({courses.length})</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Choisissez un support classé par matière pour générer vos flashcards.
          </DialogDescription>
        </DialogHeader>

        {/* Barre de navigation interne calquée sur Library.tsx */}
        <div className="px-5 py-3 border-b border-border/60 bg-background/40 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {openedFolder ? (
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setOpenedFolder(null)}
                  aria-label="Revenir aux dossiers"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-card text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <span className="font-display text-sm font-semibold text-foreground truncate">
                  {openedFolder}
                </span>
              </div>
            ) : (
              <div
                role="group"
                aria-label="Mode d'affichage de la bibliothèque"
                className="inline-flex items-center rounded-xl border border-border/80 bg-muted/60 p-0.5"
              >
                {[
                  { id: "folders" as const, label: "Dossiers", icon: Folder },
                  { id: "grid" as const, label: "Grille", icon: LayoutGrid },
                  { id: "list" as const, label: "Liste", icon: ListIcon },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const active = viewMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setViewMode(tab.id);
                        if (tab.id === "folders") {
                          setSelectedSubject("Tous");
                        } else {
                          setOpenedFolder(null);
                        }
                      }}
                      className={cn(
                        "inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        active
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
            )}

            <div className="flex items-center gap-2 shrink-0">
              <ExpandableSearch
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Rechercher un cours, une matière…"
                ariaLabel="Rechercher dans la bibliothèque"
                align="right"
                expandedWidthClass="w-[190px] sm:w-[240px]"
              />

              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="Trier les cours"
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border/80 bg-card px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:border-foreground/25 hover:text-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">
                      {sortMode === "recent"
                        ? "Récents"
                        : sortMode === "title"
                        ? "A–Z"
                        : "Longueur"}
                    </span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44 rounded-xl p-1">
                  {[
                    { id: "recent" as const, label: "Plus récents" },
                    { id: "title" as const, label: "Ordre alphabétique" },
                    { id: "length" as const, label: "Plus complets" },
                  ].map((opt) => (
                    <DropdownMenuItem
                      key={opt.id}
                      onClick={() => setSortMode(opt.id)}
                      className="rounded-lg text-xs cursor-pointer flex items-center justify-between py-2"
                    >
                      <span>{opt.label}</span>
                      {sortMode === opt.id && (
                        <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      )}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Pilules de matières (hors vue dossiers racine, identique à Library.tsx) */}
          {!showingFoldersGrid && !openedFolder && availableSubjects.length > 2 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
              {availableSubjects.map((subj) => {
                const active = selectedSubject === subj;
                return (
                  <button
                    key={subj}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedSubject(subj)}
                    className={cn(
                      "inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      active
                        ? "bg-foreground text-background"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/70"
                    )}
                  >
                    {subj}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Corps scrollable */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 bg-background/25">
          {courses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/60 px-6 py-12 text-center space-y-2">
              <p className="text-sm font-semibold text-foreground">
                Votre bibliothèque est vide
              </p>
              <p className="text-xs text-muted-foreground">
                Fermez cette fenêtre et utilisez le bouton Importer pour charger directement un document.
              </p>
            </div>
          ) : showingFoldersGrid ? (
            /* VUE DOSSIERS PAR MATIÈRE / THÈME (identique à Library.tsx) */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {subjectGroups.map((folder) => {
                const hasSelectedInside = folder.items.some((c) => c.id === selectedCourseId);
                const previewTitles = folder.items.slice(0, 2).map((c) => c.title);
                const linkedCount = folder.items.filter((c) => Boolean(c.linkedSummaryId)).length;

                return (
                  <button
                    key={folder.key}
                    type="button"
                    onClick={() => setOpenedFolder(folder.name)}
                    className={cn(
                      "group rounded-2xl border bg-card p-4 text-left flex flex-col justify-between gap-3 transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:border-foreground/25 hover:shadow-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      hasSelectedInside ? "border-primary/60 ring-1 ring-primary/20" : "border-border/80"
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={cn(
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors",
                          hasSelectedInside
                            ? "bg-primary/15 text-primary"
                            : "bg-secondary text-foreground group-hover:bg-primary/10 group-hover:text-primary"
                        )}
                      >
                        <Folder className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-display text-sm font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                          {folder.name}
                        </h3>
                        <p className="text-[11.5px] text-muted-foreground tabular-nums">
                          {folder.items.length} cours
                          {linkedCount > 0 ? ` · ${linkedCount} synthèse${linkedCount > 1 ? "s" : ""}` : ""}
                        </p>
                      </div>
                    </div>

                    {previewTitles.length > 0 && (
                      <ul className="space-y-1 border-t border-border/50 pt-2.5">
                        {previewTitles.map((t, i) => (
                          <li key={i} className="truncate text-[11.5px] text-muted-foreground/90">
                            {t}
                          </li>
                        ))}
                      </ul>
                    )}
                  </button>
                );
              })}
            </div>
          ) : filteredCourses.length === 0 ? (
            <div className="rounded-2xl border border-border/80 bg-card px-6 py-12 text-center space-y-3">
              <p className="text-sm font-semibold text-foreground">
                Aucun cours trouvé pour « {searchQuery || activeSubjectFilter} »
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedSubject("Tous");
                  setOpenedFolder(null);
                }}
                className="rounded-xl text-xs"
              >
                Réinitialiser les filtres
              </Button>
            </div>
          ) : viewMode === "list" ? (
            /* VUE LISTE DENSE */
            <div className="rounded-2xl border border-border/80 bg-card divide-y divide-border/70 overflow-hidden">
              {filteredCourses.map((course) => {
                const isSelected = course.id === selectedCourseId;
                return (
                  <button
                    key={course.id}
                    type="button"
                    aria-current={isSelected ? "true" : undefined}
                    onClick={() => handlePickCourse(course)}
                    className={cn(
                      "w-full flex items-center justify-between gap-3 px-4 py-3 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                      isSelected ? "bg-primary/[0.07]" : "hover:bg-muted/40"
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="truncate text-[13.5px] font-semibold text-foreground">
                          {course.title}
                        </span>
                        {course.linkedSummaryId && (
                          <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                            Synthèse
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground tabular-nums">
                        {course.subject} · {formatCourseDate(course.updatedAt)}
                        {course.wordCount > 0 ? ` · ${course.wordCount.toLocaleString("fr-FR")} mots` : ""}
                      </p>
                    </div>
                    {isSelected && <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          ) : (
            /* VUE GRILLE (ou contenu d'un dossier ouvert) */
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {filteredCourses.map((course) => {
                const isSelected = course.id === selectedCourseId;
                const preview = buildCleanCoursePreview(course.content, 115);

                return (
                  <button
                    key={course.id}
                    type="button"
                    aria-current={isSelected ? "true" : undefined}
                    onClick={() => handlePickCourse(course)}
                    className={cn(
                      "group rounded-2xl border bg-card p-4 text-left flex flex-col justify-between gap-3 transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isSelected
                        ? "border-primary ring-2 ring-primary/20 bg-primary/[0.03]"
                        : "border-border/80 hover:border-foreground/25 hover:shadow-sm"
                    )}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[11.5px] font-medium text-muted-foreground">
                          {course.subject}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {course.linkedSummaryId && (
                            <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                              Synthèse
                            </span>
                          )}
                          {isSelected && <Check className="h-4 w-4 text-primary" aria-hidden="true" />}
                        </div>
                      </div>

                      <h3 className="font-display text-sm font-semibold leading-snug text-foreground group-hover:text-primary transition-colors line-clamp-2">
                        {course.title}
                      </h3>

                      {preview && (
                        <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                          {preview}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between border-t border-border/50 pt-2.5 text-[11px] text-muted-foreground/85 tabular-nums">
                      <span>{formatCourseDate(course.updatedAt)}</span>
                      {course.wordCount > 0 && (
                        <span>{course.wordCount.toLocaleString("fr-FR")} mots</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
