// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, act, cleanup, waitFor } from "@testing-library/react";
import {
  clearDomHighlights,
  highlightQuotesInDom,
  normalizeDomSearchText,
} from "@/lib/viewer/domTextHighlighter";
import { detectViewerDocFormat } from "@/components/viewer/CoursePdfSidebar";

const mockInvoke = vi.fn();
const mockUpload = vi.fn();
const mockCreateSignedUrl = vi.fn();
const mockGetUser = vi.fn();
const mockDeleteCachedPdfBytes = vi.fn();
const mockDocxRenderAsync = vi.fn();
const mockPptxInit = vi.fn();
const mockPptxPreview = vi.fn();
const mockPptxDestroy = vi.fn();

const mockCourseSelectResult = { data: null as unknown, error: null as unknown };
const mockCourseUpdatePayloads: Array<Record<string, unknown>> = [];
const mockCourseUpdateEqCalls: Array<[string, unknown]> = [];
let mockCourseUpdateError: { message: string } | null = null;
const mockUploadBuckets: string[] = [];
const mockSignedUrlBuckets: string[] = [];

vi.mock("docx-preview", () => ({
  renderAsync: (...args: unknown[]) => mockDocxRenderAsync(...args),
}));

vi.mock("pptx-preview", () => ({
  init: (...args: unknown[]) => mockPptxInit(...args),
}));

vi.mock("@/lib/pdf/pdfCache", async () => {
  const actual = await vi.importActual<typeof import("@/lib/pdf/pdfCache")>("@/lib/pdf/pdfCache");
  return {
    ...actual,
    deleteCachedPdfBytes: (...args: unknown[]) => mockDeleteCachedPdfBytes(...args),
  };
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getUser: (...args: unknown[]) => mockGetUser(...args),
    },
    storage: {
      from: (bucket: string) => ({
        upload: (...args: unknown[]) => {
          mockUploadBuckets.push(bucket);
          return mockUpload(bucket, ...args);
        },
        createSignedUrl: (...args: unknown[]) => {
          mockSignedUrlBuckets.push(bucket);
          return mockCreateSignedUrl(bucket, ...args);
        },
      }),
    },
    functions: {
      invoke: (...args: unknown[]) => mockInvoke(...args),
    },
    from: () => ({
      insert: () => ({
        select: () => ({
          single: async () => ({
            data: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" },
            error: null,
          }),
        }),
      }),
    }),
  },
}));

vi.mock("@/lib/untypedDb", () => ({
  untypedTable: () => ({
    select: () => {
      const selectChain = {
        eq: (col: string, val: unknown) => {
          mockCourseUpdateEqCalls.push([`select:${col}`, val]);
          return selectChain;
        },
        maybeSingle: async () => mockCourseSelectResult,
        order: () => ({
          limit: async () => ({ data: [], error: null }),
        }),
      };
      return selectChain;
    },
    update: (payload: Record<string, unknown>) => {
      mockCourseUpdatePayloads.push(payload);
      const chain = {
        eq: (col: string, val: unknown) => {
          mockCourseUpdateEqCalls.push([`update:${col}`, val]);
          return chain;
        },
        select: () => ({
          maybeSingle: async () =>
            mockCourseUpdateError
              ? { data: null, error: mockCourseUpdateError }
              : {
                  data: {
                    id: "11111111-1111-4111-8111-111111111111",
                    title: "HSA_2026",
                    original_file_path: payload.original_file_path ?? "u1/1111/original.docx",
                    file_path: payload.file_path ?? "u1/1111/original.docx",
                    viewer_pdf_path: payload.viewer_pdf_path ?? null,
                    conversion_status: payload.conversion_status ?? "ready",
                    conversion_error: payload.conversion_error ?? null,
                    page_count: null,
                  },
                  error: null,
                },
        }),
        then: (resolve: (val: { error: { message: string } | null }) => void) =>
          resolve({ error: mockCourseUpdateError }),
      };
      return chain;
    },
  }),
}));

import {
  ORIGINALS_BUCKET_PREFIX,
  mapCourseRowToViewerMeta,
  supabaseCourseViewerAdapter,
} from "@/lib/pdf/supabaseCourseViewerAdapter";
import {
  CLIENT_RENDERABLE_COURSE_EXTS,
  archiveOriginalAndConvertCourse,
} from "@/lib/pdf/courseUploadPipeline";
import { DocxCourseRenderer } from "@/components/viewer/DocxCourseRenderer";
import { PptxCourseRenderer } from "@/components/viewer/PptxCourseRenderer";

const ROOT = path.resolve(__dirname, "..");
const originalScrollIntoView = Element.prototype.scrollIntoView;

beforeEach(() => {
  mockInvoke.mockReset().mockResolvedValue({ data: { status: "ready" }, error: null });
  mockUpload.mockReset().mockResolvedValue({ data: { path: "ok" }, error: null });
  mockCreateSignedUrl.mockReset().mockResolvedValue({
    data: { signedUrl: "https://storage.test/signed-file" },
    error: null,
  });
  mockGetUser.mockReset().mockResolvedValue({ data: { user: { id: "user-123" } } });
  mockDeleteCachedPdfBytes.mockReset().mockResolvedValue(undefined);
  mockDocxRenderAsync.mockReset();
  mockPptxPreview.mockReset().mockResolvedValue(undefined);
  mockPptxDestroy.mockReset();
  mockPptxInit.mockReset().mockImplementation((el: HTMLElement) => ({
    slideCount: 3,
    preview: async () => {
      await mockPptxPreview();
      el.innerHTML = `
        <div class="pptx-preview-wrapper">
          <div class="pptx-preview-slide-wrapper" data-slide="1"><p>Hémorragie méningée</p></div>
          <div class="pptx-preview-slide-wrapper" data-slide="2"><p>Échelle WFNS grade II</p></div>
          <div class="pptx-preview-slide-wrapper" data-slide="3"><p>Artériographie cérébrale</p></div>
        </div>
      `;
    },
    destroy: mockPptxDestroy,
  }));
  mockCourseSelectResult.data = null;
  mockCourseSelectResult.error = null;
  mockCourseUpdateError = null;
  mockCourseUpdatePayloads.length = 0;
  mockCourseUpdateEqCalls.length = 0;
  mockUploadBuckets.length = 0;
  mockSignedUrlBuckets.length = 0;
});

afterEach(() => {
  cleanup();
  Element.prototype.scrollIntoView = originalScrollIntoView;
});

describe("Surligneur DOM universel 0 € (domTextHighlighter)", () => {
  it("normalise les ligatures œ/æ, les accents NFD décomposés (macOS) et les apostrophes typographiques", () => {
    expect(normalizeDomSearchText("L’œdème papillaire & le cæcum — stade II")).toBe(
      "l oedeme papillaire le caecum stade ii",
    );
    // Important #6 : accents décomposés NFD (e + U+0301) ne doivent jamais couper le mot
    expect(normalizeDomSearchText("ce\u0301phale\u0301e brutale")).toBe("cephalee brutale");
  });

  it("surligne une citation traversant <strong>, une ligature œ, des accents NFD, des paires de substitution et un tableau HTML, puis défile sur le PREMIER mark", () => {
    const root = document.createElement("div");
    root.innerHTML = `
      <p>Signe clinique majeur : un <strong>œdème papillaire</strong> bilatéral associé à une <em>ce\u0301phale\u0301e</em> brutale (récepteur 𝛽).</p>
      <table>
        <tbody>
          <tr><td>Grade II</td><td>Céphalée modérée à sévère et raideur méningée</td></tr>
        </tbody>
      </table>
    `;

    const scrolledEls: HTMLElement[] = [];
    Element.prototype.scrollIntoView = function () {
      scrolledEls.push(this as HTMLElement);
    };

    const hits = highlightQuotesInDom(root, [
      "un oedeme papillaire bilateral associe a une cephalee brutale",
      "Grade II Cephalee moderee a severe",
    ]);

    expect(hits).toBe(2);
    const marks = root.querySelectorAll<HTMLElement>("mark[data-course-quote-highlight]");
    expect(marks.length).toBeGreaterThanOrEqual(4);
    expect(scrolledEls).toHaveLength(1);
    expect(scrolledEls[0]).toBe(marks[0]);

    clearDomHighlights(root);
    expect(root.querySelectorAll("mark[data-course-quote-highlight]")).toHaveLength(0);
    expect(root.textContent).toContain("œdème papillaire");
    expect(root.textContent).toContain("ce\u0301phale\u0301e");
  });

  it("retrouve une citation floue loin dans un long document sans famine de budget (Important #7)", () => {
    const root = document.createElement("div");
    // 600 paragraphes bruités en début de document partageant des mots médicaux fréquents ("patient", "diagnostic", "traitement")
    const noisyPrefix = Array.from(
      { length: 600 },
      (_, idx) => `<p>Paragraphe ${idx} : le patient presente un diagnostic clinique et un traitement standard.</p>`,
    ).join("");
    root.innerHTML = `${noisyPrefix}<p>Le patient presente un diagnostic specifique de vasospasme cerebral retarde au septieme jour avec traitement par nimodipine orale.</p>`;

    const hits = highlightQuotesInDom(root, [
      "patient presente diagnostic specifique de vasospasme cerebral retarde au 7e jour avec traitement nimodipine orale",
    ]);

    expect(hits).toBe(1);
    const marks = root.querySelectorAll<HTMLElement>("mark[data-course-quote-highlight]");
    expect(marks.length).toBeGreaterThanOrEqual(1);
    expect(marks[0].textContent).toContain("vasospasme");
  });
});

describe("Renderers DOCX / PPTX (Critical #1, #2 & Important #5, #8)", () => {
  it("PptxCourseRenderer omet options.height (anti-boîte 540px), force couleur sombre en Dark Mode et navigue sur activePage sans rebond sur le 1er mark", async () => {
    const scrolledEls: HTMLElement[] = [];
    Element.prototype.scrollIntoView = function () {
      scrolledEls.push(this as HTMLElement);
    };

    const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04]).buffer;
    const onPages = vi.fn();

    const { rerender, container } = render(
      <PptxCourseRenderer
        fileBytes={bytes}
        containerWidth={480}
        zoom={1}
        activePage={1}
        highlightQueries={["Hémorragie méningée"]}
        onPageCountResolved={onPages}
      />,
    );

    await waitFor(() => expect(onPages).toHaveBeenCalledWith(3));

    // Critical #1 : options.height NE DOIT PAS être passé en mode list
    expect(mockPptxInit).toHaveBeenCalledTimes(1);
    const initOpts = mockPptxInit.mock.calls[0][1] as Record<string, unknown>;
    expect(initOpts.mode).toBe("list");
    expect(initOpts.height).toBeUndefined();

    // Critical #1 & Important #8 : style défensif height: auto + color: #111827
    const styleText = container.querySelector("style")?.textContent ?? "";
    expect(styleText).toContain("height: auto !important");
    expect(styleText).toContain("overflow: visible !important");
    expect(styleText).toContain("color: #111827");

    // Critical #2 : changer activePage vers 3 doit scroller sur la slide 3 (pas rebondir sur mark de slide 1)
    scrolledEls.length = 0;
    rerender(
      <PptxCourseRenderer
        fileBytes={bytes}
        containerWidth={480}
        zoom={1}
        activePage={3}
        highlightQueries={["Hémorragie méningée"]}
        onPageCountResolved={onPages}
      />,
    );

    await waitFor(() => expect(scrolledEls.length).toBeGreaterThanOrEqual(1));
    expect(scrolledEls[scrolledEls.length - 1].getAttribute("data-slide")).toBe("3");
  });

  it("DocxCourseRenderer protège contre la course asynchrone (render détaché) et navigue sur activePage sans rebond (Critical #2 & Important #5)", async () => {
    const scrolledEls: HTMLElement[] = [];
    Element.prototype.scrollIntoView = function () {
      scrolledEls.push(this as HTMLElement);
    };

    let resolveFirst!: () => void;
    mockDocxRenderAsync
      .mockImplementationOnce(
        async (_bytes: ArrayBuffer, bodyTarget: HTMLElement) =>
          new Promise<void>((resolve) => {
            resolveFirst = () => {
              bodyTarget.innerHTML = `<section class="dawjang-docx">ANCIEN DOC</section>`;
              resolve();
            };
          }),
      )
      .mockImplementationOnce(async (_bytes: ArrayBuffer, bodyTarget: HTMLElement) => {
        bodyTarget.innerHTML = `
          <div class="dawjang-docx-wrapper">
            <section class="dawjang-docx" data-page="1"><p>Citation page une</p></section>
            <section class="dawjang-docx" data-page="2"><p>Contenu page deux</p></section>
          </div>
        `;
      });

    const bytesA = new Uint8Array([1, 2, 3, 4]).buffer;
    const bytesB = new Uint8Array([5, 6, 7, 8]).buffer;

    const { rerender, container } = render(
      <DocxCourseRenderer
        fileBytes={bytesA}
        containerWidth={480}
        zoom={1}
        activePage={1}
        highlightQueries={["Citation page une"]}
      />,
    );

    // Changement rapide de document avant fin du 1er renderAsync
    rerender(
      <DocxCourseRenderer
        fileBytes={bytesB}
        containerWidth={480}
        zoom={1}
        activePage={1}
        highlightQueries={["Citation page une"]}
      />,
    );

    await waitFor(() => expect(container.textContent).toContain("Citation page une"));

    // Le 1er rendu annulé se termine en retard : il ne doit PAS écraser le 2e document
    await act(async () => {
      resolveFirst();
      await Promise.resolve();
    });
    expect(container.textContent).toContain("Citation page une");
    expect(container.textContent).not.toContain("ANCIEN DOC");

    // Critical #2 : clic sur p.2 dans la barre multi-diapos scroll sur la section 2
    scrolledEls.length = 0;
    rerender(
      <DocxCourseRenderer
        fileBytes={bytesB}
        containerWidth={480}
        zoom={1}
        activePage={2}
        highlightQueries={["Citation page une"]}
      />,
    );
    await waitFor(() => expect(scrolledEls.length).toBeGreaterThanOrEqual(1));
    expect(scrolledEls[scrolledEls.length - 1].getAttribute("data-page")).toBe("2");
  });
});

describe("Lecteur universel client-side 0 € (adapter + upload + sécurité + cache)", () => {
  it("résout immédiatement en ready un ancien .docx bloqué en failed et échoue proprement sur .xlsx/.rtf non rendables (Important #9)", async () => {
    mockCourseSelectResult.data = {
      id: "11111111-1111-4111-8111-111111111111",
      title: "HSA_2026.docx",
      original_file_path: "user-123/11111111-1111-4111-8111-111111111111/original.docx",
      file_path: null,
      viewer_pdf_path: null,
      conversion_status: "failed",
      conversion_error: "GOTENBERG_PASS manquant",
      page_count: null,
    };

    const meta = await supabaseCourseViewerAdapter.resolveDocumentMeta(
      "11111111-1111-4111-8111-111111111111",
    );

    expect(meta?.conversionStatus).toBe("ready");
    expect(meta?.conversionError).toBeNull();
    expect(meta?.viewerPdfPath).toBe(
      `${ORIGINALS_BUCKET_PREFIX}user-123/11111111-1111-4111-8111-111111111111/original.docx`,
    );
    // Important #10 : filtrage user_id appliqué sur la requête directe
    expect(mockCourseUpdateEqCalls).toContainEqual(["select:user_id", "user-123"]);

    // Important #9 : .xlsx ou .rtf en pending passe immédiatement en failed explicite (pas de polling infini)
    const xlsxMeta = mapCourseRowToViewerMeta({
      id: "22222222-2222-4222-8222-222222222222",
      title: "Tableau.xlsx",
      original_file_path: "user-123/2222/original.xlsx",
      viewer_pdf_path: null,
      conversion_status: "pending",
      conversion_error: null,
    });
    expect(xlsxMeta.conversionStatus).toBe("failed");
    expect(xlsxMeta.conversionError).toContain(".xlsx");
  });

  it("invalide le cache IndexedDB et vide viewer_pdf_path lors d'un remplacement/upload (Critical #3 & #4)", async () => {
    expect(CLIENT_RENDERABLE_COURSE_EXTS.has("docx")).toBe(true);
    expect(CLIENT_RENDERABLE_COURSE_EXTS.has("pptx")).toBe(true);

    // Simule un cours existant déjà possédé avec un ancien viewer_pdf_path à purger
    mockCourseSelectResult.data = {
      id: "11111111-1111-4111-8111-111111111111",
      viewer_pdf_path: "user-123/11111111-1111-4111-8111-111111111111/old-viewer.pdf",
    };

    const docxFile = new File(["PK\x03\x04"], "HSA_2026.docx", {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    const meta = await supabaseCourseViewerAdapter.attachOriginalFile!(
      "11111111-1111-4111-8111-111111111111",
      "HSA_2026",
      docxFile,
    );

    expect(mockUploadBuckets).toEqual(["course-originals"]);
    expect(mockInvoke).not.toHaveBeenCalled();
    expect(meta?.conversionStatus).toBe("ready");
    // Critical #3 : cache IndexedDB purgé pour l'ancien original ET l'ancien viewer_pdf_path
    expect(mockDeleteCachedPdfBytes).toHaveBeenCalledWith(
      `${ORIGINALS_BUCKET_PREFIX}user-123/11111111-1111-4111-8111-111111111111/original.docx`,
    );
    expect(mockDeleteCachedPdfBytes).toHaveBeenCalledWith(
      "user-123/11111111-1111-4111-8111-111111111111/old-viewer.pdf",
    );

    // Critical #4 : archiveOriginalAndConvertCourse efface aussi viewer_pdf_path et invalide le cache
    mockUploadBuckets.length = 0;
    mockCourseUpdatePayloads.length = 0;
    mockDeleteCachedPdfBytes.mockClear();

    const pptxFile = new File(["PK\x03\x04"], "Cardio.pptx", {
      type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    });

    await archiveOriginalAndConvertCourse({
      userId: "user-123",
      courseId: "11111111-1111-4111-8111-111111111111",
      file: pptxFile,
    });

    expect(mockUploadBuckets).toEqual(["course-originals"]);
    expect(mockCourseUpdatePayloads[0]?.conversion_status).toBe("ready");
    expect(mockCourseUpdatePayloads[0]?.viewer_pdf_path).toBeNull();
    expect(mockDeleteCachedPdfBytes).toHaveBeenCalledWith(
      `${ORIGINALS_BUCKET_PREFIX}user-123/11111111-1111-4111-8111-111111111111/original.pptx`,
    );
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it("triggerConversion filtre par user_id, vide viewer_pdf_path sur .docx et propage les erreurs DB (Critical #4 & Important #10)", async () => {
    mockCourseSelectResult.data = {
      id: "11111111-1111-4111-8111-111111111111",
      title: "HSA_2026.docx",
      original_file_path: "user-123/11111111-1111-4111-8111-111111111111/original.docx",
      viewer_pdf_path: "user-123/11111111-1111-4111-8111-111111111111/viewer.pdf",
      conversion_status: "failed",
    };

    await supabaseCourseViewerAdapter.triggerConversion("11111111-1111-4111-8111-111111111111");

    expect(mockCourseUpdateEqCalls).toContainEqual(["select:user_id", "user-123"]);
    expect(mockCourseUpdateEqCalls).toContainEqual(["update:user_id", "user-123"]);
    expect(mockCourseUpdatePayloads[0]?.viewer_pdf_path).toBeNull();

    // Erreur DB remontée au lieu d'être avalée silencieusement
    mockCourseUpdateError = { message: "RLS denied" };
    await expect(
      supabaseCourseViewerAdapter.triggerConversion("11111111-1111-4111-8111-111111111111"),
    ).rejects.toThrow("RLS denied");
  });

  it("getSignedUrl signe originals:: depuis course-originals avec repli sur course-files", async () => {
    mockCreateSignedUrl
      .mockResolvedValueOnce({ data: null, error: { message: "Object not found" } })
      .mockResolvedValueOnce({
        data: { signedUrl: "https://storage.test/fallback-course-files.docx" },
        error: null,
      });

    const url = await supabaseCourseViewerAdapter.getSignedUrl(
      `${ORIGINALS_BUCKET_PREFIX}user-123/doc/original.docx`,
    );

    expect(url).toBe("https://storage.test/fallback-course-files.docx");
    expect(mockSignedUrlBuckets).toEqual(["course-originals", "course-files"]);
  });

  it("detectViewerDocFormat, Edge Function, Vite config et CourseViewerWorkspace respectent les invariants 0 € et anti-slop", () => {
    const zipBytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04]).buffer;
    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]).buffer;
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer;

    expect(detectViewerDocFormat("originals::u/d/original.docx", zipBytes)).toBe("docx");
    expect(detectViewerDocFormat("originals::u/d/original.pptx", zipBytes)).toBe("pptx");
    expect(detectViewerDocFormat("originals::u/d/original.png", pngBytes)).toBe("image");
    expect(detectViewerDocFormat("u/d/viewer.pdf", pdfBytes)).toBe("pdf");

    const edgeSrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/convert-course-to-pdf/index.ts"),
      "utf8",
    );
    expect(edgeSrc).toContain("CLIENT_SIDE_EXTS");
    expect(edgeSrc).toContain("clientRendered: true");
    expect(edgeSrc).toContain("viewer_pdf_path: null");

    const wsSrc = fs.readFileSync(
      path.join(ROOT, "src/components/viewer/CourseViewerWorkspace.tsx"),
      "utf8",
    );
    expect(wsSrc).toContain(".pdf,.docx,.pptx,.png,.jpg,.jpeg,.webp");
    expect(wsSrc).not.toContain(".xlsx,.xls");

    const viteSrc = fs.readFileSync(path.join(ROOT, "vite.config.ts"), "utf8");
    expect(viteSrc).toContain('"pptx-preview"');
    expect(viteSrc).toContain("office-viewer-vendor");

    for (const rel of [
      "src/lib/viewer/domTextHighlighter.ts",
      "src/components/viewer/DocxCourseRenderer.tsx",
      "src/components/viewer/PptxCourseRenderer.tsx",
      "src/components/viewer/CoursePdfSidebar.tsx",
    ]) {
      const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
      expect(src, `${rel} interdit font-serif`).not.toContain("font-serif");
      expect(src, `${rel} interdit transition-all`).not.toContain("transition-all");
      expect(src, `${rel} interdit shadow-xs`).not.toContain("shadow-xs");
      expect(src, `${rel} interdit shadow-2xs`).not.toContain("shadow-2xs");
    }
  });
});
