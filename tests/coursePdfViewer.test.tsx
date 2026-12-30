// @vitest-environment jsdom
import React from "react";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, act, fireEvent, cleanup } from "@testing-library/react";
import type { PDFPageProxy } from "pdfjs-dist";
import { normalizeCourseTitleKey } from "@/lib/pdf/courseSourceRef";
import {
  clearDomHighlights,
  highlightQuotesInDom,
} from "@/lib/viewer/domTextHighlighter";
import {
  ORIGINALS_BUCKET_PREFIX,
  mapCourseRowToViewerMeta,
} from "@/lib/pdf/supabaseCourseViewerAdapter";
import {
  findQuoteRectsOnPage,
  mergeLineRects,
  normalizePdfText,
  type HighlightRect,
} from "@/lib/pdf/textMatcher";
import {
  formatPagesWithMarkers,
  reconstructPageText,
} from "../supabase/functions/_shared/pdfPageTextUtils";
import {
  CourseViewerProvider,
  useCourseViewer,
  useSyncCourseSource,
  type CourseViewerAdapter,
  type CourseViewerRef,
  type DocumentViewerMeta,
} from "@/contexts/CourseViewerContext";
import { CourseViewerWorkspace } from "@/components/viewer/CourseViewerWorkspace";
import { usePinchToZoom } from "@/hooks/usePinchToZoom";
import {
  tryLoadIndexedCourseText,
  validateUserStorageSourcePath,
} from "../supabase/functions/_shared/pdfPageTextUtils";

function createMockPdfPage(
  items: Array<{ str: string; x: number; y: number; width: number; height?: number }>,
  pageWidth = 600,
  pageHeight = 800,
): PDFPageProxy {
  return {
    getViewport: () => ({
      width: pageWidth,
      height: pageHeight,
      // Convertit les coordonnées PDF (origine bas-gauche) vers viewport (origine haut-gauche)
      convertToViewportRectangle: ([x1, y1, x2, y2]: [number, number, number, number]) => [
        x1,
        pageHeight - y2,
        x2,
        pageHeight - y1,
      ],
    }),
    getTextContent: async () => ({
      items: items.map((it) => ({
        str: it.str,
        dir: "ltr",
        width: it.width,
        height: it.height ?? 12,
        transform: [12, 0, 0, 12, it.x, it.y],
        fontName: "g_d0_f1",
        hasEOL: false,
      })),
      styles: {},
    }),
  } as unknown as PDFPageProxy;
}

describe("Moteur de surlignage PDF résilient (textMatcher)", () => {
  it("normalise les accents, la ponctuation et les césures en fin de ligne", () => {
    expect(normalizePdfText("Physio-\npathologie de l’hémophilie A !")).toBe(
      "physiopathologie de l hemophilie a",
    );
    expect(normalizePdfText("Épidémiologie — taux ≥ 30 %")).toBe("epidemiologie taux 30");
  });

  it("trouve un extrait exact et fusionne les mots sur la même ligne en pourcentages", async () => {
    const page = createMockPdfPage([
      { str: "Introduction", x: 50, y: 740, width: 80 },
      { str: "Le", x: 50, y: 700, width: 15 },
      { str: "système", x: 70, y: 700, width: 55 },
      { str: "rénine-angiotensine", x: 130, y: 700, width: 120 },
      { str: "régule", x: 50, y: 675, width: 45 },
      { str: "la pression artérielle.", x: 100, y: 675, width: 140 },
    ]);

    const rects = await findQuoteRectsOnPage(
      page,
      "Le système rénine-angiotensine régule la pression artérielle",
    );

    expect(rects).toHaveLength(2);
    expect(rects[0].left).toBeGreaterThan(0);
    expect(rects[0].left).toBeLessThan(20);
    expect(rects[0].width).toBeGreaterThan(25);
    expect(rects[1].top).toBeGreaterThan(rects[0].top);
  });

  it("tolère les césures et légères dérives OCR via le fallback Levenshtein", async () => {
    const page = createMockPdfPage([
      { str: "La transmission est", x: 40, y: 600, width: 120 },
      { str: "récessive liée à l'X", x: 165, y: 600, width: 130 },
      { str: "avec trente pourcent", x: 40, y: 580, width: 130 },
      { str: "de mutations de novo.", x: 175, y: 580, width: 130 },
    ]);

    // Légère variation orthographique ("30 pourcent" / typo OCR)
    const rects = await findQuoteRectsOnPage(
      page,
      "transmission est recessive liee a l X avec trent pourcent de mutations de novo",
    );

    expect(rects.length).toBeGreaterThanOrEqual(2);
  });

  it("renvoie un tableau vide sur une page scannée sans texte ou une citation trop courte", async () => {
    const emptyPage = createMockPdfPage([]);
    expect(await findQuoteRectsOnPage(emptyPage, "Hémophilie sévère inférieure à 1 %")).toEqual([]);
    const nonEmpty = createMockPdfPage([{ str: "Test", x: 20, y: 700, width: 30 }]);
    expect(await findQuoteRectsOnPage(nonEmpty, "abc")).toEqual([]);
  });

  it("mergeLineRects fusionne les boîtes proches d'une même ligne et sépare les lignes distinctes", () => {
    const input: HighlightRect[] = [
      { left: 10, top: 20, width: 12, height: 2 },
      { left: 23, top: 20.4, width: 15, height: 2 },
      { left: 10, top: 26, width: 20, height: 2 },
    ];
    const merged = mergeLineRects(input);
    expect(merged).toHaveLength(2);
    expect(merged[0].width).toBeCloseTo(28, 1);
    expect(merged[1].top).toBe(26);
  });
});

describe("Extraction serveur PDF par page (pdfPageTextUtils)", () => {
  it("normalise les ligatures, recolle les césures et détecte les sauts de colonnes PPTX", () => {
    const text = reconstructPageText([
      { str: "Dé\uFB01nition de la physio-", transform: [12, 0, 0, 12, 40, 700], width: 140, height: 12 },
      { str: "pathologie clinique", transform: [12, 0, 0, 12, 40, 686], width: 120, height: 12 },
      // Saut vers le haut = nouvelle colonne / boîte PPTX
      { str: "Boîte droite", transform: [12, 0, 0, 12, 320, 720], width: 80, height: 12 },
    ]);

    expect(text).toContain("Définition de la physiopathologie clinique");
    expect(text).toContain("\n\nBoîte droite");
  });

  it("formate les marqueurs [PAGE N] et identifie les pages scannées", () => {
    const out = formatPagesWithMarkers([
      { page_number: 1, raw_text: "Critères d'Asherson 2003", is_scanned: false },
      { page_number: 2, raw_text: "", is_scanned: true },
    ]);

    expect(out).toBe(
      "[PAGE 1]\nCritères d'Asherson 2003\n\n[PAGE 2]\n[Page visuelle ou scan sans texte sélectionnable]",
    );
  });
});

describe("CourseViewerContext : ouverture, cache, timeout pending et relance", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  const Harness: React.FC<{
    syncRef?: CourseViewerRef | null;
    onReady: (ctx: ReturnType<typeof useCourseViewer>) => void;
  }> = ({ syncRef = null, onReady }) => {
    const ctx = useCourseViewer();
    useSyncCourseSource(syncRef);
    onReady(ctx);
    return (
      <div>
        <span data-testid="open">{String(ctx.isOpen)}</span>
        <span data-testid="page">{ctx.activeSource?.page ?? "none"}</span>
        <span data-testid="quote">{ctx.activeSource?.quote ?? "none"}</span>
        <span data-testid="status">{ctx.activeMeta?.conversionStatus ?? "none"}</span>
        <span data-testid="timedout">{String(ctx.pollTimedOut)}</span>
        <button type="button" onClick={() => void ctx.retryConversion()}>
          retry
        </button>
      </div>
    );
  };

  it("ouvre sur la page et la citation exactes et met en cache les métadonnées", async () => {
    const resolveDocumentMeta = vi.fn(
      async (): Promise<DocumentViewerMeta> => ({
        id: "11111111-1111-4111-8111-111111111111",
        title: "Hémophilie M1",
        hasOriginalFile: true,
        viewerPdfPath: "user/doc/viewer.pdf",
        conversionStatus: "ready",
        pageCount: 24,
      }),
    );

    const adapter: CourseViewerAdapter = {
      resolveDocumentMeta,
      getSignedUrl: vi.fn(async () => "https://example.com/signed.pdf"),
      triggerConversion: vi.fn(async () => {}),
    };

    let latestCtx!: ReturnType<typeof useCourseViewer>;
    const { getByTestId } = render(
      <CourseViewerProvider adapter={adapter}>
        <Harness onReady={(c) => { latestCtx = c; }} />
      </CourseViewerProvider>,
    );

    await act(async () => {
      await latestCtx.openCourseAt({
        documentId: "11111111-1111-4111-8111-111111111111",
        page: 7,
        quote: "1 UI de facteur VIII par kg augmente le taux de 2 pourcent",
      });
    });

    expect(getByTestId("open").textContent).toBe("true");
    expect(getByTestId("page").textContent).toBe("7");
    expect(getByTestId("quote").textContent).toContain("facteur VIII");
    expect(resolveDocumentMeta).toHaveBeenCalledTimes(1);

    // Deuxième ouverture sur une autre page du même cours : zéro requête réseau supplémentaire
    await act(async () => {
      await latestCtx.openCourseAt({
        documentId: "11111111-1111-4111-8111-111111111111",
        page: 12,
        quote: "Hémarthrose récidivante du genou",
      });
    });

    expect(getByTestId("page").textContent).toBe("12");
    expect(resolveDocumentMeta).toHaveBeenCalledTimes(1);
  });

  it("court-circuite le polling sur un ancien cours en pending et permet la relance retryConversion", async () => {
    let converted = false;
    const resolveDocumentMeta = vi.fn(
      async (): Promise<DocumentViewerMeta> =>
        converted
          ? {
              id: "22222222-2222-4222-8222-222222222222",
              title: "SAPL M1",
              hasOriginalFile: true,
              viewerPdfPath: "user/doc2/viewer.pdf",
              conversionStatus: "ready",
              pageCount: 18,
            }
          : {
              id: "22222222-2222-4222-8222-222222222222",
              title: "SAPL M1",
              hasOriginalFile: true,
              viewerPdfPath: null,
              conversionStatus: "pending",
            },
    );
    const triggerConversion = vi.fn(async () => {
      converted = true;
    });

    const adapter: CourseViewerAdapter = {
      resolveDocumentMeta,
      getSignedUrl: vi.fn(async () => "https://example.com/signed2.pdf"),
      triggerConversion,
    };

    let latestCtx!: ReturnType<typeof useCourseViewer>;
    const { getByTestId, getByText } = render(
      <CourseViewerProvider adapter={adapter}>
        <Harness onReady={(c) => { latestCtx = c; }} />
      </CourseViewerProvider>,
    );

    await act(async () => {
      await latestCtx.openCourseAt({
        documentId: "22222222-2222-4222-8222-222222222222",
        page: 3,
      });
    });

    // Avance de 2 intervalles (4s) -> pollTimedOut devient true
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2100);
    });

    expect(getByTestId("timedout").textContent).toBe("true");
    expect(getByTestId("page").textContent).toBe("none");

    // Clic sur "Préparer le support" -> triggerConversion -> bascule en ready
    await act(async () => {
      fireEvent.click(getByText("retry"));
    });

    expect(triggerConversion).toHaveBeenCalledWith("22222222-2222-4222-8222-222222222222");
    expect(getByTestId("status").textContent).toBe("ready");
    expect(getByTestId("page").textContent).toBe("3");
  });

  it("synchronise passivement avec useSyncCourseSource et ouvre la bonne page sur toggleViewer", async () => {
    const adapter: CourseViewerAdapter = {
      resolveDocumentMeta: vi.fn(
        async (): Promise<DocumentViewerMeta> => ({
          id: "33333333-3333-4333-8333-333333333333",
          title: "Cardiologie HTA",
          hasOriginalFile: true,
          viewerPdfPath: "user/doc3/viewer.pdf",
          conversionStatus: "ready",
          pageCount: 15,
        }),
      ),
      getSignedUrl: vi.fn(async () => "https://example.com/signed3.pdf"),
      triggerConversion: vi.fn(async () => {}),
    };

    let latestCtx!: ReturnType<typeof useCourseViewer>;
    const syncedRef: CourseViewerRef = {
      documentId: "33333333-3333-4333-8333-333333333333",
      page: 5,
      quote: "Système rénine angiotensine aldostérone",
      title: "Cardiologie HTA",
    };

    const { getByTestId } = render(
      <CourseViewerProvider adapter={adapter}>
        <Harness syncRef={syncedRef} onReady={(c) => { latestCtx = c; }} />
      </CourseViewerProvider>,
    );

    // Ne force jamais l'ouverture tant que la sidebar est fermée
    expect(getByTestId("open").textContent).toBe("false");
    expect(adapter.resolveDocumentMeta).not.toHaveBeenCalled();

    // Appuyer sur V / toggleViewer ouvre directement sur la page 5 synchronisée
    await act(async () => {
      latestCtx.toggleViewer();
      await Promise.resolve();
    });

    expect(getByTestId("open").textContent).toBe("true");
    expect(getByTestId("page").textContent).toBe("5");
    expect(getByTestId("quote").textContent).toContain("aldostérone");
  });

  it("ne démonte jamais les enfants de CourseViewerWorkspace entre fermé, pending, ready et fermé (Critical #2)", async () => {
    let status: "pending" | "ready" = "ready";
    const adapter: CourseViewerAdapter = {
      resolveDocumentMeta: vi.fn(async () => ({
        id: "44444444-4444-4444-8444-444444444444",
        title: "Neurologie",
        hasOriginalFile: true,
        viewerPdfPath: status === "ready" ? "u/d/viewer.pdf" : null,
        conversionStatus: status,
      })),
      getSignedUrl: vi.fn(async () => "https://example.com/signed4.pdf"),
      triggerConversion: vi.fn(async () => {}),
    };

    let mountCount = 0;
    let latestCtx!: ReturnType<typeof useCourseViewer>;

    const StatefulChild: React.FC = () => {
      const [count, setCount] = React.useState(0);
      const ctx = useCourseViewer();
      latestCtx = ctx;
      React.useEffect(() => {
        mountCount += 1;
      }, []);
      return (
        <button type="button" data-testid="inc" onClick={() => setCount((c) => c + 1)}>
          {count}
        </button>
      );
    };

    const { getByTestId } = render(
      <CourseViewerProvider adapter={adapter}>
        <CourseViewerWorkspace>
          <StatefulChild />
        </CourseViewerWorkspace>
      </CourseViewerProvider>,
    );

    fireEvent.click(getByTestId("inc"));
    expect(getByTestId("inc").textContent).toBe("1");
    expect(mountCount).toBe(1);

    status = "pending";
    await act(async () => {
      await latestCtx.openCourseAt({ documentId: "44444444-4444-4444-8444-444444444444", page: 1 });
    });
    expect(getByTestId("inc").textContent).toBe("1");
    expect(mountCount).toBe(1);

    status = "ready";
    latestCtx.invalidateDocumentMeta("44444444-4444-4444-8444-444444444444");
    await act(async () => {
      await latestCtx.openCourseAt({ documentId: "44444444-4444-4444-8444-444444444444", page: 2 });
    });
    expect(getByTestId("inc").textContent).toBe("1");
    expect(mountCount).toBe(1);

    await act(async () => {
      latestCtx.closeViewer();
    });
    expect(getByTestId("inc").textContent).toBe("1");
    expect(mountCount).toBe(1);
  });

  it("annule une résolution en vol sur closeViewer et n'ouvre pas toggleViewer sans source (Important #1)", async () => {
    let resolveMeta!: (v: DocumentViewerMeta) => void;
    const adapter: CourseViewerAdapter = {
      resolveDocumentMeta: vi.fn(
        () =>
          new Promise<DocumentViewerMeta>((res) => {
            resolveMeta = res;
          }),
      ),
      getSignedUrl: vi.fn(async () => "https://example.com/signed.pdf"),
      triggerConversion: vi.fn(async () => {}),
    };

    let latestCtx!: ReturnType<typeof useCourseViewer>;
    const { getByTestId } = render(
      <CourseViewerProvider adapter={adapter}>
        <Harness onReady={(c) => { latestCtx = c; }} />
      </CourseViewerProvider>,
    );

    // toggleViewer sans aucune source synchronisée ne doit pas ouvrir un panneau vide
    await act(async () => {
      latestCtx.toggleViewer();
    });
    expect(getByTestId("open").textContent).toBe("false");

    // Lance une résolution lente puis ferme avant qu'elle ne revienne
    let openPromise!: Promise<void>;
    await act(async () => {
      openPromise = latestCtx.openCourseAt({
        documentId: "55555555-5555-4555-8555-555555555555",
        page: 2,
      });
    });
    await act(async () => {
      latestCtx.closeViewer();
    });
    await act(async () => {
      resolveMeta({
        id: "55555555-5555-4555-8555-555555555555",
        title: "Late Doc",
        hasOriginalFile: true,
        viewerPdfPath: null,
        conversionStatus: "processing",
      });
      await openPromise;
    });

    // Ne doit pas avoir lancé de polling en arrière-plan après fermeture
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(adapter.resolveDocumentMeta).toHaveBeenCalledTimes(1);
  });

  it("attache le pinch-to-zoom même quand contentRef monte après le chargement du PDF (Critical #3)", () => {
    const onCommitZoom = vi.fn();

    const PinchHarness: React.FC<{ ready: boolean }> = ({ ready }) => {
      const scrollRef = React.useRef<HTMLDivElement>(null);
      const contentRef = React.useRef<HTMLDivElement>(null);
      usePinchToZoom({
        scrollContainerRef: scrollRef,
        contentRef,
        zoom: 1,
        onCommitZoom,
      });
      return (
        <div ref={scrollRef} data-testid="scroll">
          {ready && <div ref={contentRef} data-testid="content" />}
        </div>
      );
    };

    const { rerender, getByTestId } = render(<PinchHarness ready={false} />);
    rerender(<PinchHarness ready={true} />);

    const scrollEl = getByTestId("scroll");
    const makeTouchEvent = (type: string, touches: Array<{ clientX: number; clientY: number }>) => {
      const ev = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(ev, "touches", { value: touches });
      return ev;
    };

    act(() => {
      scrollEl.dispatchEvent(
        makeTouchEvent("touchstart", [
          { clientX: 0, clientY: 0 },
          { clientX: 100, clientY: 0 },
        ]),
      );
      scrollEl.dispatchEvent(
        makeTouchEvent("touchmove", [
          { clientX: 0, clientY: 0 },
          { clientX: 150, clientY: 0 },
        ]),
      );
      scrollEl.dispatchEvent(makeTouchEvent("touchend", []));
    });

    expect(onCommitZoom).toHaveBeenCalledWith(1.5);
  });
});

describe("Sécurité multi-tenant & cas réels PDF (Critical #4/#5, Important #4/#5)", () => {
  it("refuse les buckets hors liste blanche, les traversées .. et les préfixes d'un autre utilisateur (Critical #4)", () => {
    const uid = "aaaa1111-1111-4111-8111-111111111111";
    expect(validateUserStorageSourcePath(uid, `${uid}/doc/original.pdf`, "course-originals")).toEqual({
      ok: true,
      bucket: "course-originals",
      normalizedPath: `${uid}/doc/original.pdf`,
    });
    expect(validateUserStorageSourcePath(uid, `${uid}/doc/original.pdf`, "avatars").ok).toBe(false);
    expect(validateUserStorageSourcePath(uid, `${uid}/../victim/secret.pdf`, "course-originals").ok).toBe(false);
    expect(validateUserStorageSourcePath(uid, "victim-uid/doc/original.pdf", "course-originals").ok).toBe(false);
  });

  it("filtre toujours par user_id dans tryLoadIndexedCourseText lorsque userId est fourni (Critical #5)", async () => {
    const eqCalls: Array<[string, string]> = [];
    const fakeClient = {
      from: () => ({
        select: () => ({
          eq: (col: string, val: string) => {
            eqCalls.push([col, val]);
            const chain = {
              eq: (c2: string, v2: string) => {
                eqCalls.push([c2, v2]);
                return chain;
              },
              order: () =>
                Promise.resolve({
                  data: [{ page_number: 1, raw_text: "Texte suffisamment long pour le test unitaire.", is_scanned: false }],
                  error: null,
                }),
            };
            return chain;
          },
        }),
      }),
    };

    const res = await tryLoadIndexedCourseText(
      fakeClient,
      "11111111-1111-4111-8111-111111111111",
      { userId: "aaaa1111-1111-4111-8111-111111111111" },
    );
    expect(res?.pageCount).toBe(1);
    expect(eqCalls).toContainEqual(["user_id", "aaaa1111-1111-4111-8111-111111111111"]);
  });

  it("gère les ligatures ﬁ/ﬂ, les coupures de crénage et ne fusionne pas deux colonnes distinctes (Important #4)", async () => {
    // 1. Ligature + crénage fragmenté ("Dé" + "ﬁnition" sans espace)
    expect(normalizePdfText("Dé\uFB01nition de la \uFB02ore")).toBe("definition de la flore");

    const kernedPage = createMockPdfPage([
      { str: "Dé", x: 40, y: 700, width: 15 },
      { str: "\uFB01nition", x: 55, y: 700, width: 40 },
      { str: "clinique", x: 102, y: 700, width: 48 },
    ]);
    const rects = await findQuoteRectsOnPage(kernedPage, "Définition clinique");
    expect(rects.length).toBeGreaterThanOrEqual(1);

    // 2. Deux colonnes : la boîte droite a top=20.0, la boîte gauche a top=20.1 -> NE DOIT PAS fusionner
    const twoCol: HighlightRect[] = [
      { left: 70, top: 20.0, width: 20, height: 2 },
      { left: 10, top: 20.1, width: 20, height: 2 },
    ];
    const merged = mergeLineRects(twoCol);
    expect(merged).toHaveLength(2);
    expect(merged[0].left).toBe(10);
    expect(merged[1].left).toBe(70);
  });

  it("ne double pas les sauts de ligne quand PDF.js met hasEOL: true (Important #5)", () => {
    const text = reconstructPageText([
      { str: "Ligne un", transform: [12, 0, 0, 12, 40, 700], width: 60, height: 12, hasEOL: true },
      { str: "Ligne deux", transform: [12, 0, 0, 12, 40, 686], width: 65, height: 12, hasEOL: true },
    ]);
    expect(text).toBe("Ligne un\nLigne deux");
  });
});

describe("Unification Visionneuse PDF : résolution par titre, attachement 1-clic et contrats multi-modules", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("normalise les titres de cours indépendamment des accents, extensions (PDF/Word/PPT) et séparateurs", () => {
    expect(normalizeCourseTitleKey("HEMOPHILIE_ET_AUTRES.pptx")).toBe("hemophilie et autres");
    expect(normalizeCourseTitleKey("  Hémophilie et autres.pdf ")).toBe("hemophilie et autres");
    expect(normalizeCourseTitleKey("Hémophilie — et autres.docx")).toBe("hemophilie et autres");
  });

  it("résout un cours ancien non-UUID via titleHint et permet d'associer le fichier d'origine en un clic", async () => {
    const resolveDocumentMeta = vi.fn(
      async (docId: string, titleHint?: string): Promise<DocumentViewerMeta | null> => {
        if (docId === "upload_123456" && titleHint === "HEMOPHILIE ET AUTRES") {
          return {
            id: "9e2153f7-4915-43a1-b33c-fcd2c494a8bf",
            title: "HEMOPHILIE ET AUTRES",
            hasOriginalFile: true,
            viewerPdfPath: "user/9e2153f7/viewer.pdf",
            conversionStatus: "ready",
            pageCount: 35,
          };
        }
        return null;
      },
    );

    const attachOriginalFile = vi.fn(
      async (_docId: string | null, title: string, _file: File): Promise<DocumentViewerMeta> => ({
        id: "77777777-7777-4777-8777-777777777777",
        title,
        hasOriginalFile: true,
        viewerPdfPath: "user/77777777/viewer.pdf",
        conversionStatus: "ready",
        pageCount: 14,
      }),
    );

    const adapter: CourseViewerAdapter = {
      resolveDocumentMeta,
      getSignedUrl: vi.fn(async () => "https://example.com/slides.pdf"),
      triggerConversion: vi.fn(async () => {}),
      attachOriginalFile,
    };

    let ctx!: ReturnType<typeof useCourseViewer>;
    const Probe: React.FC = () => {
      ctx = useCourseViewer();
      return (
        <div>
          <span data-testid="doc-id">{ctx.activeSource?.documentId ?? "none"}</span>
          <span data-testid="page">{ctx.activeSource?.page ?? "none"}</span>
          <span data-testid="quote">{ctx.activeSource?.quote ?? "none"}</span>
        </div>
      );
    };

    const { getByTestId } = render(
      <CourseViewerProvider adapter={adapter}>
        <Probe />
      </CourseViewerProvider>,
    );

    // 1. Un ID local non-UUID (`upload_...`) est résolu par titre vers le vrai UUID PDF `ready`
    await act(async () => {
      await ctx.openCourseAt({
        documentId: "upload_123456",
        title: "HEMOPHILIE ET AUTRES",
        page: 27,
        quote: "Déficits hétérozygotes peu ou pas hémorragiques",
      });
    });

    expect(resolveDocumentMeta).toHaveBeenCalledWith("upload_123456", "HEMOPHILIE ET AUTRES");
    expect(getByTestId("doc-id").textContent).toBe("9e2153f7-4915-43a1-b33c-fcd2c494a8bf");
    expect(getByTestId("page").textContent).toBe("27");
    expect(getByTestId("quote").textContent).toContain("hétérozygotes");

    // 2. Un ancien cours introuvable peut recevoir son fichier d'origine directement depuis le panneau
    await act(async () => {
      await ctx.openCourseAt({
        documentId: "",
        title: "Cours ancien non archivé",
        page: 4,
        quote: "Extrait conservé après attachement",
      });
    });
    expect(getByTestId("doc-id").textContent).toBe("none");

    const fakeFile = new File(["%PDF-1.7"], "cours-ancien.pdf", { type: "application/pdf" });
    await act(async () => {
      await ctx.attachOriginalFile(fakeFile);
    });

    expect(attachOriginalFile).toHaveBeenCalledTimes(1);
    expect(getByTestId("doc-id").textContent).toBe("77777777-7777-4777-8777-777777777777");
    expect(getByTestId("page").textContent).toBe("4");
    expect(getByTestId("quote").textContent).toContain("Extrait conservé");
  });

  it("garantit le branchement unifié de CourseViewer sans repli texte legacy sur QCM, Flashcards, Smart, Résumés et Examens", () => {
    const readSrc = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");

    // QCM : jamais de repli SyncedCourseViewer quand pdfViewer est présent + Supabase chargé avant localStorage
    const qcmPass = readSrc("src/components/quiz/constructeur/PassationWorkspace.tsx");
    expect(qcmPass).toContain("isOpen={!useUnifiedPdfViewer && courseViewerOpen && !examMode}");
    expect(qcmPass).not.toContain("const hasCloudPdfCourse");

    const qcmRoot = readSrc("src/components/quiz/ConstructeurQCM.tsx");
    const supabaseIdx = qcmRoot.indexOf('untypedTable("courses")');
    const localIdx = qcmRoot.indexOf("const saved = getSavedCourses();");
    expect(supabaseIdx).toBeGreaterThan(-1);
    expect(localIdx).toBeGreaterThan(supabaseIdx);
    expect(qcmRoot).toContain("conversion_status");

    // Flashcards : CourseViewer prioritaire si PDF canonique disponible, fallback CourseSourceHighlightSheet sinon
    const fcPlayer = readSrc("src/components/flashcards/StudySessionPlayer.tsx");
    expect(fcPlayer).toContain("hasCanonicalPdfCandidate");
    expect(fcPlayer).toContain("pdfViewer.openCourseAt(syncedCourseRef)");
    expect(fcPlayer).toContain("<CourseSourceHighlightSheet");
    expect(fcPlayer).toContain("Voir dans le cours");

    // Smart Flashcards : pas de CourseSourceSidebar si pdfViewer est actif
    const smartBridge = readSrc("src/hooks/useSmartCourseBridge.ts");
    expect(smartBridge).toContain("useUnifiedPdfViewer");
    const smartPage = readSrc("src/pages/SmartFlashcardsPage.tsx");
    expect(smartPage).toContain("{!useUnifiedPdfViewer && sourceSidebarOpen && activeDeck && (");

    // Résumés : plus de masquage de "Voir le cours" sur les synthèses sans courseId UUID + raccourci direct
    const summaryView = readSrc("src/pages/SummaryView.tsx");
    expect(summaryView).toContain("canOpenCourseViewer");
    const editorView = readSrc("src/components/synthesis/EditorView.tsx");
    expect(editorView).toContain('data-summary-viewer-trigger="true"');

    // Examen Blanc & Examens : enveloppés dans CourseViewerWorkspace + intégrité épreuve respectée
    const eb = readSrc("src/pages/ExamenBlanc.tsx");
    expect(eb).toContain("<CourseViewerWorkspace>");
    expect(eb).toContain("Voir le cours");
    expect(eb).toContain("if (activeView === \"exam\" && activeSession && !revealed)");

    const exams = readSrc("src/pages/Exams.tsx");
    expect(exams).toContain("<CourseViewerWorkspace>");
    expect(exams).toContain("Voir le cours");
    expect(exams).toContain('if (phase === "running")');
  });

  it("garantit le défilement indépendant du panneau gauche, le plein écran bord-à-bord et l'en-tête PDF anti-chevauchement", async () => {
    const adapter: CourseViewerAdapter = {
      resolveDocumentMeta: vi.fn(async () => ({
        id: "88888888-8888-4888-8888-888888888888",
        title: "Diagnostic des pathologies de l'hémostase primaire",
        hasOriginalFile: true,
        viewerPdfPath: "u/d/viewer.pdf",
        conversionStatus: "ready",
        pageCount: 39,
      })),
      getSignedUrl: vi.fn(async () => "https://example.com/hemostase.pdf"),
      triggerConversion: vi.fn(async () => {}),
    };

    let ctx!: ReturnType<typeof useCourseViewer>;
    const Probe: React.FC = () => {
      ctx = useCourseViewer();
      return <div data-testid="left-content">Contenu long</div>;
    };

    const { container } = render(
      <CourseViewerProvider adapter={adapter}>
        <CourseViewerWorkspace>
          <Probe />
        </CourseViewerWorkspace>
      </CourseViewerProvider>,
    );

    await act(async () => {
      await ctx.openCourseAt({
        documentId: "88888888-8888-4888-8888-888888888888",
        page: 1,
      });
    });

    // Le conteneur interne de défilement existe DANS le Panel gauche avec overflow-y-auto + overscroll-contain
    const scrollPane = container.querySelector('[data-study-scroll-pane="true"]');
    expect(scrollPane).not.toBeNull();
    expect(scrollPane?.className).toContain("overflow-y-auto");
    expect(scrollPane?.className).toContain("overscroll-contain");
    expect(scrollPane?.querySelector('[data-testid="left-content"]')).not.toBeNull();

    // Contrats Layout edge-to-edge et en-tête CoursePdfSidebar anti-collision
    const readSrc = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
    const layoutSrc = readSrc("src/components/Layout.tsx");
    expect(layoutSrc).toContain('"/flashcards"');
    expect(layoutSrc).toContain('"/review"');
    expect(layoutSrc).toContain('"/exam"');
    expect(layoutSrc).toContain("md:overflow-hidden");
    expect(layoutSrc).toContain("md:p-0 md:max-w-none");

    const pdfSidebarSrc = readSrc("src/components/viewer/CoursePdfSidebar.tsx");
    expect(pdfSidebarSrc).toContain("showFollowLabel");
    expect(pdfSidebarSrc).toContain("overflow-hidden border-b border-border");
  });

  it("surligne une citation Word traversant <strong>, une ligature œ et un tableau HTML, et débloque un .docx précédemment en failed", () => {
    const container = document.createElement("div");
    container.innerHTML = `
      <p>Examen du fond d'œil : <strong>œdème papillaire</strong> bilatéral typique.</p>
      <table><tr><td>Grade III</td><td>Somnolence ou déficit focal modéré</td></tr></table>
    `;

    const hits = highlightQuotesInDom(container, [
      "oedeme papillaire bilateral typique",
      "Grade III Somnolence ou deficit focal modere",
    ]);
    expect(hits).toBe(2);
    expect(container.querySelectorAll("mark[data-course-quote-highlight]").length).toBeGreaterThanOrEqual(2);
    clearDomHighlights(container);
    expect(container.querySelectorAll("mark[data-course-quote-highlight]")).toHaveLength(0);

    const meta = mapCourseRowToViewerMeta({
      id: "11111111-1111-4111-8111-111111111111",
      title: "HSA_2026.docx",
      original_file_path: "u1/11111111-1111-4111-8111-111111111111/original.docx",
      viewer_pdf_path: null,
      conversion_status: "failed",
      conversion_error: "GOTENBERG_PASS manquant",
      page_count: null,
    });
    expect(meta.conversionStatus).toBe("ready");
    expect(meta.conversionError).toBeNull();
    expect(meta.viewerPdfPath).toBe(
      `${ORIGINALS_BUCKET_PREFIX}u1/11111111-1111-4111-8111-111111111111/original.docx`,
    );
  });
});
