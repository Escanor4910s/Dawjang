// tests/flashcardsLibraryBridge.test.ts
import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ROOT = path.resolve(__dirname, "..");

const mockGetSavedCoursesAsync = vi.fn();
const mockGetLocalSummaries = vi.fn();
const mockFilterOutTombstoned = vi.fn((_kind: string, items: unknown[]) => items);
const mockIsItemTombstoned = vi.fn((_kind: string, _id: string, _title?: string) => false);
const mockGetUser = vi.fn();
const mockCoursesFrom = vi.fn();

vi.mock("@/pages/Library", () => ({
  getSavedCoursesAsync: () => mockGetSavedCoursesAsync(),
  formatCourseDate: (d?: string) => (d ? `date:${d.slice(0, 10)}` : "Récent"),
}));

vi.mock("@/lib/summaryStorage", () => ({
  getLocalSummaries: () => mockGetLocalSummaries(),
}));

vi.mock("@/lib/syncEngine", () => ({
  filterOutTombstoned: (kind: string, items: unknown[]) =>
    mockFilterOutTombstoned(kind, items),
  isItemTombstoned: (kind: string, id: string, title?: string) =>
    mockIsItemTombstoned(kind, id, title),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getUser: () => mockGetUser(),
    },
    from: (table: string) => mockCoursesFrom(table),
  },
}));

import {
  ACTIVE_COURSE_SHORTCUT_KEY,
  consumeActiveCourseShortcut,
  loadFullLibraryCourseContent,
  loadLibraryCoursesForFlashcards,
  subscribeLibraryCoursesUpdated,
} from "../src/lib/flashcards/libraryAdapter";

const VALID_UUID_1 = "11111111-1111-4111-8111-111111111111";
const VALID_UUID_2 = "22222222-2222-4222-8222-222222222222";
const VALID_UUID_3 = "33333333-3333-4333-8333-333333333333";

describe("Passerelle Bibliothèque ↔ Flashcards v3", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetLocalSummaries.mockReturnValue([]);
    mockGetUser.mockResolvedValue({ data: { user: null } });
    mockFilterOutTombstoned.mockImplementation((_kind, items) => items);
    mockIsItemTombstoned.mockReturnValue(false);
  });

  describe("libraryAdapter (IndexedDB + Supabase exact + Synthèses liées)", () => {
    it("fusionne IndexedDB et Supabase sans jamais demander la colonne inexistante `subject`, et relie les synthèses existantes", async () => {
      mockGetSavedCoursesAsync.mockResolvedValue([
        {
          id: VALID_UUID_1,
          code: "HEMA",
          title: "Hémophilie et autres déficits",
          subject: "Hématologie",
          updatedAt: "Aujourd'hui",
          wordCount: 1850,
          content: "Texte complet non tronqué du polycopié d'hémophilie A et B...".repeat(10),
        },
      ]);

      mockGetUser.mockResolvedValue({
        data: { user: { id: "user-123" } },
      });

      const selectSpy = vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          order: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue({
              data: [
                {
                  id: VALID_UUID_2,
                  title: "Insuffisance cardiaque chronique",
                  content:
                    "L'insuffisance cardiaque chronique se manifeste par une dyspnée d'effort, des œdèmes des membres inférieurs et une élévation du NT-proBNP.",
                  file_name: "ic_chronique.pdf",
                  created_at: "2026-12-20T10:00:00Z",
                },
                {
                  id: VALID_UUID_3,
                  title: "Hémophilie et autres déficits",
                  content: "Contenu cloud court.",
                  file_name: "hemo.pdf",
                  created_at: "2026-12-21T10:00:00Z",
                },
              ],
              error: null,
            }),
          }),
        }),
      });

      mockCoursesFrom.mockReturnValue({ select: selectSpy });

      mockGetLocalSummaries.mockReturnValue([
        {
          id: "sum-hemo-1",
          title: "Hémophilie et autres déficits",
          subject: "Hématologie",
        },
      ]);

      const courses = await loadLibraryCoursesForFlashcards();

      expect(mockCoursesFrom).toHaveBeenCalledWith("courses");
      expect(selectSpy).toHaveBeenCalledWith(
        "id, title, content, file_name, created_at, viewer_pdf_path, conversion_status, original_file_path"
      );
      expect(selectSpy.mock.calls[0]?.[0]).not.toContain("subject");
      expect(courses).toHaveLength(2);
      expect(courses[0].id).toBe(VALID_UUID_1);
      expect(courses[0].linkedSummaryId).toBe("sum-hemo-1");
      expect(courses[1].id).toBe(VALID_UUID_2);
      expect(courses[1].wordCount).toBeGreaterThan(10);
      expect(mockFilterOutTombstoned).toHaveBeenCalledWith("course", expect.any(Array));
    });

    it("met à niveau un cours local tronqué par le quota localStorage avec la version intégrale Supabase", async () => {
      mockGetSavedCoursesAsync.mockResolvedValue([
        {
          id: VALID_UUID_1,
          code: "NEURO",
          title: "Épilepsies de l'adulte",
          subject: "Neurologie",
          updatedAt: "Hier",
          wordCount: 5,
          content: "Extrait tronqué localement.",
        },
      ]);
      mockGetUser.mockResolvedValue({ data: { user: { id: "user-123" } } });
      const fullCloudText = "Polycopié intégral d'épileptologie avec classification ILAE et traitements. ".repeat(20);
      mockCoursesFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockReturnValue({
              limit: vi.fn().mockResolvedValue({
                data: [
                  {
                    id: VALID_UUID_1,
                    title: "Épilepsies de l'adulte",
                    content: fullCloudText,
                    file_name: "epilepsies.pdf",
                    created_at: "2026-12-22T10:00:00Z",
                  },
                ],
                error: null,
              }),
            }),
          }),
        }),
      });

      const courses = await loadLibraryCoursesForFlashcards();
      expect(courses).toHaveLength(1);
      expect(courses[0].content).toBe(fullCloudText);
      expect(courses[0].wordCount).toBeGreaterThan(100);
    });

    it("privilégie IndexedDB, refuse les cours tombstonés, évite les 400 PostgREST sur les IDs non-UUID et conserve le repli local court", async () => {
      // 1. Cours supprimé (tombstone) -> retourne "" immédiatement sans toucher Supabase
      mockIsItemTombstoned.mockReturnValueOnce(true);
      const deletedRes = await loadFullLibraryCourseContent(VALID_UUID_1);
      expect(deletedRes).toBe("");
      expect(mockCoursesFrom).not.toHaveBeenCalled();

      // 2. Cours présent en entier dans IndexedDB
      const longLocal = "Contenu intégral IndexedDB du cours complet sans aucune troncature ".repeat(5);
      mockGetSavedCoursesAsync.mockResolvedValue([
        {
          id: VALID_UUID_1,
          code: "CARDIO",
          title: "Cardiologie",
          subject: "Cardiologie",
          updatedAt: "Hier",
          wordCount: 50,
          content: longLocal,
        },
      ]);
      const localText = await loadFullLibraryCourseContent(VALID_UUID_1);
      expect(localText).toBe(longLocal);
      expect(mockCoursesFrom).not.toHaveBeenCalled();

      // 3. ID local non-UUID (ex. "course-230") -> ne doit JAMAIS appeler Supabase .eq("id", ...)
      mockGetSavedCoursesAsync.mockResolvedValue([
        {
          id: "course-230",
          code: "LOCAL",
          title: "Notes rapides",
          subject: "Général",
          updatedAt: "Hier",
          wordCount: 4,
          content: "Court texte local.",
        },
      ]);
      const nonUuidText = await loadFullLibraryCourseContent("course-230");
      expect(nonUuidText).toBe("Court texte local.");
      expect(mockCoursesFrom).not.toHaveBeenCalled();

      // 4. UUID cloud absent en local -> récupère depuis Supabase
      mockGetSavedCoursesAsync.mockResolvedValue([]);
      mockCoursesFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { content: "Texte complet récupéré depuis Supabase." },
              error: null,
            }),
          }),
        }),
      });
      const cloudText = await loadFullLibraryCourseContent(VALID_UUID_2);
      expect(cloudText).toBe("Texte complet récupéré depuis Supabase.");

      // 5. UUID présent localement (< 40 chars) mais Supabase renvoie { data: null, error } -> conserve le texte local
      mockGetSavedCoursesAsync.mockResolvedValue([
        {
          id: VALID_UUID_3,
          code: "SHORT",
          title: "Mémo court",
          subject: "Général",
          updatedAt: "Hier",
          wordCount: 3,
          content: "Mémo court local.",
        },
      ]);
      mockCoursesFrom.mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: { message: "offline" } }),
          }),
        }),
      });
      const shortFallback = await loadFullLibraryCourseContent(VALID_UUID_3);
      expect(shortFallback).toBe("Mémo court local.");
    });

    it("subscribeLibraryCoursesUpdated écoute dawjang_courses_updated et dawjang_summaries_updated et se désabonne proprement", () => {
      const addSpy = vi.fn();
      const removeSpy = vi.fn();
      const origWindow = globalThis.window;
      Object.defineProperty(globalThis, "window", {
        value: { addEventListener: addSpy, removeEventListener: removeSpy },
        configurable: true,
      });

      try {
        const cb = vi.fn();
        const unsub = subscribeLibraryCoursesUpdated(cb);
        expect(addSpy).toHaveBeenCalledWith("dawjang_courses_updated", cb);
        expect(addSpy).toHaveBeenCalledWith("dawjang_summaries_updated", cb);

        unsub();
        expect(removeSpy).toHaveBeenCalledWith("dawjang_courses_updated", cb);
        expect(removeSpy).toHaveBeenCalledWith("dawjang_summaries_updated", cb);
      } finally {
        Object.defineProperty(globalThis, "window", {
          value: origWindow,
          configurable: true,
        });
      }
    });

    it("consumeActiveCourseShortcut valide, nettoie localStorage après lecture et rejette les cours tombstonés", () => {
      const store = new Map<string, string>();
      const origStorage = globalThis.localStorage;
      Object.defineProperty(globalThis, "localStorage", {
        value: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => store.set(k, v),
          removeItem: (k: string) => store.delete(k),
        },
        configurable: true,
      });

      try {
        // 1. Raccourci valide -> retourné assaini et supprimé de localStorage
        store.set(
          ACTIVE_COURSE_SHORTCUT_KEY,
          JSON.stringify({
            id: VALID_UUID_1,
            title: "  Sémiologie respiratoire  ",
            content: "Dyspnée, toux, hémoptysie et râles crépitants.",
          })
        );
        const valid = consumeActiveCourseShortcut(VALID_UUID_1);
        expect(valid.rejectedByTombstone).toBe(false);
        expect(valid.course?.id).toBe(VALID_UUID_1);
        expect(valid.course?.title).toBe("Sémiologie respiratoire");
        expect(valid.course?.wordCount).toBeGreaterThan(0);
        expect(store.has(ACTIVE_COURSE_SHORTCUT_KEY)).toBe(false);

        // 2. Cours tombstoné -> rejeté et localStorage nettoyé
        store.set(
          ACTIVE_COURSE_SHORTCUT_KEY,
          JSON.stringify({ id: VALID_UUID_2, title: "Cours supprimé" })
        );
        mockIsItemTombstoned.mockReturnValueOnce(false).mockReturnValueOnce(true);
        const tombstoned = consumeActiveCourseShortcut(VALID_UUID_2);
        expect(tombstoned.rejectedByTombstone).toBe(true);
        expect(tombstoned.course).toBeNull();
        expect(store.has(ACTIVE_COURSE_SHORTCUT_KEY)).toBe(false);

        // 3. JSON corrompu -> aucun crash et clé purgée
        store.set(ACTIVE_COURSE_SHORTCUT_KEY, "{broken json");
        const broken = consumeActiveCourseShortcut(VALID_UUID_3);
        expect(broken.course).toBeNull();
        expect(store.has(ACTIVE_COURSE_SHORTCUT_KEY)).toBe(false);
      } finally {
        Object.defineProperty(globalThis, "localStorage", {
          value: origStorage,
          configurable: true,
        });
      }
    });
  });

  describe("Intégration UI, Robustesse & A11y — Library ↔ Flashcards", () => {
    it("implémente CourseLibraryModal sans double padding, avec gestion Escape recherche, réconciliation dossiers et sémantique ARIA propre", () => {
      const modalPath = path.join(ROOT, "src", "components", "flashcards", "CourseLibraryModal.tsx");
      expect(fs.existsSync(modalPath)).toBe(true);
      const src = fs.readFileSync(modalPath, "utf8");
      expect(src).toContain("groupItemsBySubject");
      expect(src).toContain("buildCleanCoursePreview");
      expect(src).toContain("ExpandableSearch");
      expect(src).toContain("p-0 sm:p-0");
      expect(src).toContain("pr-12");
      expect(src).toContain("onEscapeKeyDown");
      expect(src).toContain('role="group"');
      expect(src).toContain("aria-pressed=");
      expect(src).toContain("aria-current=");
      expect(src).not.toContain("transition-all");
    });

    it("relie Library.tsx et CourseDocumentReader.tsx vers /flashcards?courseId=...&action=create (Flashcards FSRS-6)", () => {
      const libSrc = fs.readFileSync(path.join(ROOT, "src", "pages", "Library.tsx"), "utf8");
      expect(libSrc).toContain('"/flashcards"');
      expect(libSrc).toContain("Flashcards (FSRS-6)");
      expect(libSrc).toContain("onLaunchRemFlashcards");
      expect(libSrc).toContain("action=create");

      const readerSrc = fs.readFileSync(
        path.join(ROOT, "src", "components", "courses", "CourseDocumentReader.tsx"),
        "utf8"
      );
      expect(readerSrc).toContain("onLaunchRemFlashcards");
      expect(readerSrc).toContain("Flashcards (FSRS-6)");
    });

    it("connecte Flashcards.tsx et FlashcardStudio.tsx sans fuite de shortcut, sans écrasement de fichier importé et sans resolvedCourse obsolète", () => {
      const flashcardsSrc = fs.readFileSync(path.join(ROOT, "src", "pages", "Flashcards.tsx"), "utf8");
      expect(flashcardsSrc).toContain("loadLibraryCoursesForFlashcards");
      expect(flashcardsSrc).toContain("loadFullLibraryCourseContent");
      expect(flashcardsSrc).toContain("subscribeLibraryCoursesUpdated");
      expect(flashcardsSrc).toContain("useSearchParams");
      expect(flashcardsSrc).toContain("consumeActiveCourseShortcut");
      expect(flashcardsSrc).toContain("isItemTombstoned");
      // Ne doit jamais passer courses[0]?.id comme defaultCourseId externe
      expect(flashcardsSrc).not.toMatch(/defaultCourseId=\{[\s\S]{0,220}courses\[0\]\?\.id/);

      const studioSrc = fs.readFileSync(
        path.join(ROOT, "src", "components", "flashcards", "FlashcardStudio.tsx"),
        "utf8"
      );
      expect(studioSrc).toContain("CourseLibraryModal");
      expect(studioSrc).toContain("defaultCourseId");
      expect(studioSrc).toContain("loadCourseContent");
      expect(studioSrc).toContain('aria-haspopup="dialog"');
      // Ne doit pas détruire uploadedCourse au simple clic d'ouverture du modal
      expect(studioSrc).not.toMatch(/setUploadedCourse\(null\);\s*setLibraryModalOpen\(true\)/);
      // Doit garder activeCourse cohérent avec selectedCourseId
      expect(studioSrc).toContain("resolvedCourse?.id === selectedCourseId");
    });
  });
});
