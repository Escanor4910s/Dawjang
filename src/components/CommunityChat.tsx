// src/components/CommunityChat.tsx
import React, { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Wrench,
  BookOpen,
  Megaphone,
  Pin,
  Plus,
  Trash2,
  Edit3,
  ArrowUpRight,
  Check,
  Clock,
  ShieldCheck,
  Eye,
  Sparkles,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ExpandableSearch } from "@/components/ui/ExpandableSearch";
import { useUserRole } from "@/hooks/useUserRole";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { WhatsAppWidget } from "@/components/TelegramWidget";
import { recordStudyAction } from "@/hooks/useGamification";

export const WHATSAPP_CHANNEL_URL =
  "https://whatsapp.com/channel/0029Vb9DSDxAYlUE4HhmiN3b";

export type DispatchCategory =
  | "feature"
  | "maintenance"
  | "content"
  | "announcement";

export type SystemStatusType = "operational" | "maintenance" | "update";

export interface AdminDispatch {
  id: string;
  versionOrTag: string;
  category: DispatchCategory;
  title: string;
  summary: string;
  details: string[];
  publishedAt: string;
  isPinned?: boolean;
  actionLabel?: string;
  actionUrl?: string;
}

// Rétrocompatibilité
export type CommunityTopic = unknown;

interface SystemBannerState {
  status: SystemStatusType;
  headline: string;
  subtext: string;
  updatedAt: string;
}

const DISPATCH_STORAGE_KEY = "hippocampus_official_dispatches_v1";
const SYSTEM_BANNER_KEY = "hippocampus_system_banner_v1";
const READ_DISPATCHES_KEY = "hippocampus_read_dispatches_v1";

const DEFAULT_SYSTEM_BANNER: SystemBannerState = {
  status: "operational",
  headline: "Tous les services du studio sont opérationnels",
  subtext: "QCM, synthèses, flashcards et révision espacée FSRS disponibles.",
  updatedAt: "Aujourd'hui",
};

const INITIAL_DISPATCHES: AdminDispatch[] = [
  {
    id: "disp-maintenance-oct",
    versionOrTag: "INFRASTRUCTURE",
    category: "maintenance",
    title: "Fenêtre de maintenance programmée & optimisation des serveurs",
    summary:
      "L'accès à l'application sera temporairement fermé ce dimanche entre 02h00 et 03h30 GMT afin de déployer la nouvelle architecture de base de données et d'accélérer la génération des QCM.",
    details: [
      "Fermeture temporaire des sessions pendant 90 minutes sans perte de données.",
      "Vos flashcards et cours consultés récemment restent accessibles en cache local.",
      "Les alertes de réouverture seront diffusées en temps réel sur notre chaîne WhatsApp officielle.",
    ],
    publishedAt: "21 Oct. 2026",
    isPinned: true,
    actionLabel: "Suivre l'état sur WhatsApp",
    actionUrl: WHATSAPP_CHANNEL_URL,
  },
  {
    id: "disp-feature-v26",
    versionOrTag: "VERSION 2.6",
    category: "feature",
    title: "Refonte du Rédacteur visuel & des Flashcards par Nœuds de cours",
    summary:
      "Mise en ligne du nouveau studio de rédaction sans syntaxe Markdown parasite et restructuration complète des flashcards générées depuis vos leçons enregistrées.",
    details: [
      "Nouveau Rédacteur : mise en forme directe des titres, sous-titres et encadrés cliniques.",
      "Bibliothèque centralisée : déposez vos cours une seule fois pour les QCM, résumés et fiches.",
      "Simulateur d'examen : élimination d'hypothèses et calcul des discordances graves.",
    ],
    publishedAt: "20 Oct. 2026",
    isPinned: false,
    actionLabel: "Ouvrir mes cours",
    actionUrl: "/library",
  },
  {
    id: "disp-content-cardio",
    versionOrTag: "CONTENU R2C",
    category: "content",
    title: "Nouveaux dossiers QCM & fiches de synthèse disponibles",
    summary:
      "De nouvelles banques d'entraînement couvrant la Cardiologie (Item 230), la Néphrologie (Item 267) et l'Infectiologie (Amibiase & Choléra) ont été validées et intégrées.",
    details: [
      "Corrections détaillées proposition par proposition selon les derniers référentiels.",
      "Synchronisation immédiate avec votre file d'ancrage FSRS.",
    ],
    publishedAt: "18 Oct. 2026",
    isPinned: false,
    actionLabel: "Ouvrir les QCM",
    actionUrl: "/qcm",
  },
];

const CATEGORY_META: Record<
  DispatchCategory,
  {
    label: string;
    icon: React.ElementType;
    badgeClass: string;
    dotClass: string;
  }
> = {
  maintenance: {
    label: "Maintenance",
    icon: Wrench,
    badgeClass:
      "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
    dotClass: "bg-amber-500",
  },
  feature: {
    label: "Nouveauté",
    icon: Sparkles,
    badgeClass: "border-primary/30 bg-primary/10 text-primary",
    dotClass: "bg-primary",
  },
  content: {
    label: "Contenus & QCM",
    icon: BookOpen,
    badgeClass:
      "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    dotClass: "bg-emerald-500",
  },
  announcement: {
    label: "Communiqué",
    icon: Megaphone,
    badgeClass: "border-border bg-secondary text-foreground",
    dotClass: "bg-foreground",
  },
};

function isSafeActionUrl(url: string): boolean {
  const trimmed = url.trim();
  return (
    trimmed.startsWith("/") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://")
  );
}

function safeStorageSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export function CommunityChat({ className }: { className?: string }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const roleHook = useUserRole?.() as { isAdmin?: boolean; role?: string } | undefined;

  // Fail-closed : seuls les administrateurs authentifiés disposent de la console d'édition
  const isUserAdmin = Boolean(roleHook?.isAdmin);
  const [previewAsStudent, setPreviewAsStudent] = useState(false);
  const canManage = isUserAdmin && !previewAsStudent;

  const [dispatches, setDispatches] = useState<AdminDispatch[]>(INITIAL_DISPATCHES);
  const [banner, setBanner] = useState<SystemBannerState>(DEFAULT_SYSTEM_BANNER);
  const [readIds, setReadIds] = useState<string[]>([]);

  const [activeFilter, setActiveFilter] = useState<"all" | DispatchCategory>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [isStatusEditorOpen, setIsStatusEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [formTag, setFormTag] = useState("MISE À JOUR");
  const [formCategory, setFormCategory] = useState<DispatchCategory>("feature");
  const [formTitle, setFormTitle] = useState("");
  const [formSummary, setFormSummary] = useState("");
  const [formDetails, setFormDetails] = useState("");
  const [formPinned, setFormPinned] = useState(false);
  const [formActionLabel, setFormActionLabel] = useState("");
  const [formActionUrl, setFormActionUrl] = useState("");

  useEffect(() => {
    try {
      const savedDispatches = localStorage.getItem(DISPATCH_STORAGE_KEY);
      if (savedDispatches) {
        const parsed = JSON.parse(savedDispatches);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Migration douce des liens /quiz historiques vers /qcm
          const normalized = parsed.map((d: AdminDispatch) =>
            d.actionUrl === "/quiz" ? { ...d, actionUrl: "/qcm" } : d
          );
          setDispatches(normalized);
        }
      }

      const savedBanner = localStorage.getItem(SYSTEM_BANNER_KEY);
      if (savedBanner) setBanner(JSON.parse(savedBanner));

      const savedRead = localStorage.getItem(READ_DISPATCHES_KEY);
      if (savedRead) setReadIds(JSON.parse(savedRead));
    } catch {
      // keep defaults
    }
  }, []);

  const persistDispatches = (updated: AdminDispatch[]) => {
    setDispatches(updated);
    safeStorageSet(DISPATCH_STORAGE_KEY, JSON.stringify(updated));
  };

  const persistBanner = (updated: SystemBannerState) => {
    setBanner(updated);
    safeStorageSet(SYSTEM_BANNER_KEY, JSON.stringify(updated));
  };

  const markAsRead = (id: string) => {
    if (readIds.includes(id)) return;
    const updated = [...readIds, id];
    setReadIds(updated);
    safeStorageSet(READ_DISPATCHES_KEY, JSON.stringify(updated));
  };

  const markAllAsRead = () => {
    const hadUnread = dispatches.some((d) => !readIds.includes(d.id));
    const allIds = dispatches.map((d) => d.id);
    setReadIds(allIds);
    safeStorageSet(READ_DISPATCHES_KEY, JSON.stringify(allIds));
    if (hadUnread) {
      recordStudyAction({
        type: "community_help",
        label: "Notes de version & veille académique à jour",
      });
    }
    toast({
      title: "Journal à jour",
      description: "Toutes les annonces ont été marquées comme lues.",
    });
  };

  const openCreateModal = () => {
    setEditingId(null);
    setFormTag("ANNONCE");
    setFormCategory("feature");
    setFormTitle("");
    setFormSummary("");
    setFormDetails("");
    setFormPinned(false);
    setFormActionLabel("");
    setFormActionUrl("");
    setIsComposerOpen(true);
  };

  const openEditModal = (item: AdminDispatch) => {
    setEditingId(item.id);
    setFormTag(item.versionOrTag);
    setFormCategory(item.category);
    setFormTitle(item.title);
    setFormSummary(item.summary);
    setFormDetails(item.details.join("\n"));
    setFormPinned(Boolean(item.isPinned));
    setFormActionLabel(item.actionLabel || "");
    setFormActionUrl(item.actionUrl || "");
    setIsComposerOpen(true);
  };

  const handleSaveDispatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formSummary.trim()) {
      toast({
        title: "Champs requis",
        description: "Renseignez au minimum le titre et le résumé du communiqué.",
        variant: "destructive",
      });
      return;
    }

    const trimmedUrl = formActionUrl.trim();
    if (trimmedUrl && !isSafeActionUrl(trimmedUrl)) {
      toast({
        title: "Lien invalide",
        description: "Utilisez une route interne (/qcm) ou une adresse https://.",
        variant: "destructive",
      });
      return;
    }

    const detailLines = formDetails
      .split("\n")
      .map((l) => l.replace(/^[•\-*]\s*/, "").trim())
      .filter(Boolean);

    const todayLabel = new Date().toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });

    if (editingId) {
      const updated = dispatches.map((d) =>
        d.id === editingId
          ? {
              ...d,
              versionOrTag: formTag.trim().toUpperCase() || "NOTE",
              category: formCategory,
              title: formTitle.trim(),
              summary: formSummary.trim(),
              details: detailLines,
              isPinned: formPinned,
              actionLabel: formActionLabel.trim() || undefined,
              actionUrl: trimmedUrl || undefined,
            }
          : d
      );
      persistDispatches(updated);
      toast({ title: "Communiqué mis à jour" });
    } else {
      const created: AdminDispatch = {
        id: `disp-${Date.now()}`,
        versionOrTag: formTag.trim().toUpperCase() || "NOTE",
        category: formCategory,
        title: formTitle.trim(),
        summary: formSummary.trim(),
        details: detailLines,
        publishedAt: todayLabel,
        isPinned: formPinned,
        actionLabel: formActionLabel.trim() || undefined,
        actionUrl: trimmedUrl || undefined,
      };
      persistDispatches([created, ...dispatches]);
      recordStudyAction({ type: "community_help", label: created.title });
      toast({ title: "Communiqué publié" });
    }

    setIsComposerOpen(false);
  };

  const handleDeleteDispatch = (id: string) => {
    if (pendingDeleteId !== id) {
      setPendingDeleteId(id);
      return;
    }
    persistDispatches(dispatches.filter((d) => d.id !== id));
    setPendingDeleteId(null);
    toast({ title: "Communiqué retiré" });
  };

  const handleTogglePin = (id: string) => {
    persistDispatches(
      dispatches.map((d) => (d.id === id ? { ...d, isPinned: !d.isPinned } : d))
    );
  };

  const filteredDispatches = useMemo(() => {
    const q = (searchQuery || "").trim().toLowerCase();
    const list = dispatches.filter((d) => {
      const matchesCat = activeFilter === "all" || d.category === activeFilter;
      const matchesSearch =
        !q ||
        (d.title || "").toLowerCase().includes(q) ||
        (d.summary || "").toLowerCase().includes(q) ||
        (d.versionOrTag || "").toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });

    return [...list].sort((a, b) =>
      a.isPinned === b.isPinned ? 0 : a.isPinned ? -1 : 1
    );
  }, [dispatches, activeFilter, searchQuery]);

  const unreadCount = dispatches.filter((d) => !readIds.includes(d.id)).length;

  const handleActionClick = (id: string, url?: string) => {
    markAsRead(id);
    if (!url || !isSafeActionUrl(url)) return;
    if (url.startsWith("http://") || url.startsWith("https://")) {
      window.open(url, "_blank", "noopener,noreferrer");
    } else {
      navigate(url);
    }
  };

  return (
    <div className={cn("max-w-5xl mx-auto space-y-6 pb-20", className)}>
      {/* En-tête éditorial sobre avec pastille d'état intégrée */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border pb-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground">
            <span
              className={cn(
                "h-2 w-2 rounded-full shrink-0",
                banner.status === "operational"
                  ? "bg-emerald-500"
                  : banner.status === "maintenance"
                  ? "bg-amber-500"
                  : "bg-primary"
              )}
            />
            <span className="font-medium text-foreground">{banner.headline}</span>
          </div>

          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-foreground tracking-tight">
            Mises à jour & communiqués
          </h1>

          <p className="text-sm text-muted-foreground leading-relaxed">
            Évolutions de la plateforme, fenêtres de maintenance et nouveaux dossiers médicaux validés.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllAsRead}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card hover:bg-secondary/70 px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              <Check className="h-3.5 w-3.5 text-primary" />
              <span>Tout lire ({unreadCount})</span>
            </button>
          )}

          {isUserAdmin && (
            <>
              {canManage && (
                <button
                  type="button"
                  onClick={() => setIsStatusEditorOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card hover:bg-secondary px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
                >
                  <Wrench className="h-3.5 w-3.5 text-primary" />
                  <span>État</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setPreviewAsStudent((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors",
                  previewAsStudent
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                )}
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{previewAsStudent ? "Vue étudiant" : "Admin"}</span>
              </button>

              {canManage && (
                <Button onClick={openCreateModal} size="sm" className="rounded-xl">
                  <Plus className="h-4 w-4 mr-1" />
                  Publier
                </Button>
              )}
            </>
          )}
        </div>
      </header>

      {/* Éditeur rapide d'état (Admin uniquement) */}
      {canManage && isStatusEditorOpen && (
        <div className="rounded-2xl border border-primary/35 bg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">
              État global de la plateforme
            </h2>
            <button
              type="button"
              onClick={() => setIsStatusEditorOpen(false)}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Fermer
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(
              [
                {
                  id: "operational",
                  label: "Opérationnel",
                  defaultTitle: "Tous les services du studio sont opérationnels",
                },
                {
                  id: "maintenance",
                  label: "Maintenance programmée",
                  defaultTitle: "Maintenance programmée — Fermeture temporaire",
                },
                {
                  id: "update",
                  label: "Déploiement en cours",
                  defaultTitle: "Nouvelle version déployée",
                },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() =>
                  persistBanner({
                    ...banner,
                    status: st.id,
                    headline: st.defaultTitle,
                  })
                }
                className={cn(
                  "rounded-xl border p-3 text-left text-xs font-medium transition-colors",
                  banner.status === st.id
                    ? "border-primary bg-primary/10 text-foreground"
                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                )}
              >
                {st.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              value={banner.headline}
              onChange={(e) =>
                persistBanner({ ...banner, headline: e.target.value })
              }
              placeholder="Intitulé d'état…"
            />
            <Input
              value={banner.subtext}
              onChange={(e) =>
                persistBanner({ ...banner, subtext: e.target.value })
              }
              placeholder="Précision…"
            />
          </div>
        </div>
      )}

      {/* Console de publication (Admin uniquement) */}
      {canManage && isComposerOpen && (
        <div className="rounded-2xl border border-primary/35 bg-card p-6 space-y-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-border/70 pb-3.5">
            <h2 className="font-display text-base font-semibold text-foreground">
              {editingId ? "Modifier le communiqué" : "Nouveau communiqué"}
            </h2>
            <button
              type="button"
              onClick={() => setIsComposerOpen(false)}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              Fermer
            </button>
          </div>

          <form onSubmit={handleSaveDispatch} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="dispatch-category" className="text-xs font-medium text-muted-foreground">
                  Catégorie
                </label>
                <select
                  id="dispatch-category"
                  name="category"
                  value={formCategory}
                  onChange={(e) =>
                    setFormCategory(e.target.value as DispatchCategory)
                  }
                  className="w-full h-9 rounded-xl border border-border bg-background px-3 text-xs font-medium text-foreground focus:outline-none focus:border-primary"
                >
                  <option value="feature">Nouveauté</option>
                  <option value="maintenance">Maintenance</option>
                  <option value="content">Contenus & QCM</option>
                  <option value="announcement">Communiqué</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="dispatch-tag" className="text-xs font-medium text-muted-foreground">
                  Étiquette / Version
                </label>
                <Input
                  id="dispatch-tag"
                  name="tag"
                  value={formTag}
                  onChange={(e) => setFormTag(e.target.value)}
                  placeholder="Ex: VERSION 2.7"
                  className="font-mono uppercase text-xs"
                />
              </div>

              <div className="space-y-1.5 flex flex-col justify-end">
                <label htmlFor="dispatch-pinned" className="flex items-center gap-2.5 h-9 px-3 rounded-xl border border-border bg-background cursor-pointer text-xs font-medium text-foreground">
                  <input
                    id="dispatch-pinned"
                    name="pinned"
                    type="checkbox"
                    checked={formPinned}
                    onChange={(e) => setFormPinned(e.target.checked)}
                    className="accent-primary h-4 w-4"
                  />
                  <span>Épingler en tête</span>
                </label>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="dispatch-title" className="text-xs font-medium text-muted-foreground">
                Titre
              </label>
              <Input
                id="dispatch-title"
                name="title"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="Ex: Optimisation du moteur QCM et nouveaux dossiers"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="dispatch-summary" className="text-xs font-medium text-muted-foreground">
                Résumé
              </label>
              <Textarea
                id="dispatch-summary"
                name="summary"
                rows={3}
                value={formSummary}
                onChange={(e) => setFormSummary(e.target.value)}
                placeholder="Décrivez clairement ce qui change…"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="dispatch-details" className="text-xs font-medium text-muted-foreground">
                Points détaillés (1 par ligne, optionnel)
              </label>
              <Textarea
                id="dispatch-details"
                name="details"
                rows={3}
                value={formDetails}
                onChange={(e) => setFormDetails(e.target.value)}
                placeholder="Un point par ligne…"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="dispatch-action-label" className="text-xs font-medium text-muted-foreground">
                  Libellé du bouton (optionnel)
                </label>
                <Input
                  id="dispatch-action-label"
                  name="actionLabel"
                  value={formActionLabel}
                  onChange={(e) => setFormActionLabel(e.target.value)}
                  placeholder="Ex: Ouvrir les QCM"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="dispatch-action-url" className="text-xs font-medium text-muted-foreground">
                  Lien (ex: /qcm ou https://…)
                </label>
                <Input
                  id="dispatch-action-url"
                  name="actionUrl"
                  value={formActionUrl}
                  onChange={(e) => setFormActionUrl(e.target.value)}
                  placeholder="Ex: /qcm ou https://whatsapp.com/channel/..."
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-border/70">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setIsComposerOpen(false)}
              >
                Annuler
              </Button>
              <Button type="submit">
                {editingId ? "Enregistrer" : "Publier"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Filtres + loupe déroulante */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-1 sm:pb-0">
          {(
            [
              { id: "all", label: "Tout" },
              { id: "feature", label: "Nouveautés" },
              { id: "maintenance", label: "Maintenance" },
              { id: "content", label: "Contenus" },
              { id: "announcement", label: "Communiqués" },
            ] as const
          ).map((tab) => {
            const active = activeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveFilter(tab.id)}
                className={cn(
                  "px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors duration-150",
                  active
                    ? "bg-foreground text-background"
                    : "bg-card border border-border text-muted-foreground hover:text-foreground hover:border-foreground/30"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <ExpandableSearch
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Filtrer les annonces…"
          align="right"
        />
      </div>

      {/* Chronologie façon Linear Changelog + Relais WhatsApp */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-4">
          {filteredDispatches.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-foreground">
                Aucun communiqué ne correspond à ce filtre.
              </p>
              <p className="text-xs text-muted-foreground">
                Essayez une autre catégorie ou effacez votre recherche.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setActiveFilter("all");
                  setSearchQuery("");
                }}
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
                Réinitialiser les filtres
              </Button>
            </div>
          ) : (
            filteredDispatches.map((item) => {
              const meta = CATEGORY_META[item.category];
              const Icon = meta.icon;
              const isRead = readIds.includes(item.id);
              const confirmingDelete = pendingDeleteId === item.id;

              return (
                <article
                  key={item.id}
                  onClick={() => markAsRead(item.id)}
                  className={cn(
                    "group relative rounded-2xl border bg-card p-4 sm:p-6 transition-colors duration-150 hover:border-foreground/25",
                    item.isPinned ? "border-primary/40" : "border-border"
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-medium",
                          meta.badgeClass
                        )}
                      >
                        <Icon className="h-3 w-3" />
                        <span>{meta.label}</span>
                      </span>

                      <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-md bg-secondary text-foreground">
                        {item.versionOrTag}
                      </span>

                      {item.isPinned && (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-primary">
                          <Pin className="h-3 w-3" /> Épinglé
                        </span>
                      )}

                      {!isRead && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-primary">
                          <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                          Non lu
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-muted-foreground flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {item.publishedAt}
                      </span>

                      {canManage && (
                        <div
                          className="flex items-center gap-1 ml-1 border-l border-border pl-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => handleTogglePin(item.id)}
                            title={item.isPinned ? "Désépingler" : "Épingler"}
                            className={cn(
                              "p-1.5 rounded-lg transition-colors",
                              item.isPinned
                                ? "text-primary bg-primary/10"
                                : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                            )}
                          >
                            <Pin className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            title="Modifier"
                            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDispatch(item.id)}
                            onBlur={() => setPendingDeleteId(null)}
                            title={
                              confirmingDelete
                                ? "Cliquer à nouveau pour confirmer"
                                : "Supprimer"
                            }
                            className={cn(
                              "px-1.5 py-1 rounded-lg transition-colors inline-flex items-center gap-1 text-[11px] font-medium",
                              confirmingDelete
                                ? "bg-destructive text-destructive-foreground"
                                : "text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            )}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {confirmingDelete && <span>Confirmer</span>}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  <h2 className="font-display text-lg font-semibold text-foreground tracking-tight leading-snug mb-2">
                    {item.title}
                  </h2>

                  <p className="text-sm text-foreground/85 leading-relaxed">
                    {item.summary}
                  </p>

                  {item.details.length > 0 && (
                    <ul className="mt-4 space-y-1.5 pl-1">
                      {item.details.map((pt, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2.5 text-sm text-muted-foreground leading-relaxed"
                        >
                          <span
                            className={cn(
                              "h-1.5 w-1.5 rounded-full mt-2 shrink-0",
                              meta.dotClass
                            )}
                          />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {item.actionLabel && item.actionUrl && (
                    <div className="mt-5 pt-4 border-t border-border/60 flex justify-end">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleActionClick(item.id, item.actionUrl);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background hover:bg-foreground hover:text-background hover:border-foreground px-3.5 py-1.5 text-xs font-semibold text-foreground transition-colors duration-150"
                      >
                        <span>{item.actionLabel}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>

        <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-6">
          <WhatsAppWidget variant="card" />

          <div className="rounded-2xl border border-border bg-card p-5 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <span>Diffusion vérifiée</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Cet espace centralise exclusivement les annonces officielles, les maintenances et les nouveaux dossiers validés par l'équipe.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default CommunityChat;
