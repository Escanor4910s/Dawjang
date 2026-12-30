// @vitest-environment jsdom
import fs from "node:fs";
import path from "node:path";
import React from "react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, act, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import DefaultErrorBoundary, { ErrorBoundary } from "@/components/ErrorBoundary";
import Diagnostics from "@/pages/Diagnostics";

vi.mock("@/hooks/useUserRole", () => ({
  useUserRole: () => ({ isAdmin: true, loading: false }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        order: () => ({
          limit: async () => ({ data: [], error: null }),
        }),
      }),
    }),
  },
}));

const ROOT = path.resolve(__dirname, "..");

const ThrowOnRender: React.FC<{ shouldThrow: boolean; message?: string }> = ({
  shouldThrow,
  message = "Crash composant test",
}) => {
  if (shouldThrow) {
    throw new Error(message);
  }
  return <div data-testid="healthy-child">Vue fonctionnelle</div>;
};

describe("ErrorBoundary — Refonte autonome & micro-scène La Fiche Décrochée", () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;
  let reloadMock: ReturnType<typeof vi.fn>;
  let assignMock: ReturnType<typeof vi.fn>;
  const originalLocation = window.location;
  const originalClipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  const originalExecCommandDescriptor = Object.getOwnPropertyDescriptor(document, "execCommand");

  beforeEach(() => {
    sessionStorage.clear();
    consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    reloadMock = vi.fn();
    assignMock = vi.fn();

    Object.defineProperty(window, "location", {
      configurable: true,
      value: {
        ...originalLocation,
        pathname: "/qcm",
        reload: reloadMock,
        assign: assignMock,
      },
    });
  });

  afterEach(() => {
    cleanup();
    consoleErrorSpy.mockRestore();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: originalLocation,
    });
    if (originalClipboardDescriptor) {
      Object.defineProperty(navigator, "clipboard", originalClipboardDescriptor);
    } else {
      delete (navigator as unknown as { clipboard?: unknown }).clipboard;
    }
    if (originalExecCommandDescriptor) {
      Object.defineProperty(document, "execCommand", originalExecCommandDescriptor);
    } else {
      delete (document as unknown as { execCommand?: unknown }).execCommand;
    }
    vi.useRealTimers();
  });

  it("conserve l'export nommé et l'export default identiques", () => {
    expect(DefaultErrorBoundary).toBe(ErrorBoundary);
  });

  it("intercepte un crash, affiche un incidentId stable HPC-..., décroche à -4.5deg après 120ms, réaimante au survol/focus (0deg) et récupère en douceur", () => {
    vi.useFakeTimers();
    let shouldThrow = true;
    const Controlled = () => <ThrowOnRender shouldThrow={shouldThrow} message="Division zéro UI" />;

    const { container } = render(
      <ErrorBoundary>
        <Controlled />
      </ErrorBoundary>
    );

    const heading = screen.getByRole("heading", { level: 2 });
    expect(heading.textContent).toBe("Cette vue s'est interrompue");

    // Craft-floor: pas de kicker au-dessus du h2 — le badge de session préservée vient APRÈS le h2
    const statusBadge = screen.getByText("Session locale préservée");
    expect(
      Boolean(heading.compareDocumentPosition(statusBadge) & Node.DOCUMENT_POSITION_FOLLOWING)
    ).toBe(true);

    // Log console.error avec référence HPC-...
    const boundaryLog = consoleErrorSpy.mock.calls.find(
      (args) => typeof args[0] === "string" && args[0].startsWith("Uncaught error in component [HPC-")
    );
    expect(boundaryLog).toBeTruthy();
    const idMatch = String(boundaryLog?.[0]).match(/\[(HPC-[A-Z0-9-]+)\]/);
    expect(idMatch).not.toBeNull();
    const incidentId = idMatch![1];
    expect(screen.getByText(incidentId)).toBeTruthy();

    // Avance de 150ms : la fiche doit décrocher physiquement à -4.5deg
    act(() => {
      vi.advanceTimersByTime(150);
    });
    const recoverBtn = screen.getByRole("button", { name: /Rétablir la vue/i });
    expect(recoverBtn.className).toContain("focus-visible:ring-offset-2");
    expect(recoverBtn.className).toContain("focus-visible:ring-offset-background");

    const sheetEl = container.querySelector(".dawjang-eb-sheet") as HTMLElement | null;
    expect(sheetEl).not.toBeNull();
    expect(screen.getByText("HORS RAIL")).toBeTruthy();
    expect(sheetEl?.style.transform).toContain("rotate(-4.5deg)");

    // Survol -> réaimantage à 0deg ; sortie -> retour à -4.5deg
    fireEvent.mouseEnter(recoverBtn);
    expect(screen.getByText("ALIGNÉ")).toBeTruthy();
    expect(sheetEl?.style.transform).toContain("rotate(0deg)");

    fireEvent.mouseLeave(recoverBtn);
    expect(screen.getByText("HORS RAIL")).toBeTruthy();
    expect(sheetEl?.style.transform).toContain("rotate(-4.5deg)");

    // Focus/Blur clavier déclenchent aussi le réaimantage magnétique
    fireEvent.focus(recoverBtn);
    expect(sheetEl?.style.transform).toContain("rotate(0deg)");
    fireEvent.blur(recoverBtn);
    expect(sheetEl?.style.transform).toContain("rotate(-4.5deg)");

    // Accordéon technique replié par défaut, puis dépliable avec contraste dark:text-red-400
    expect(screen.queryByText(/Division zéro UI/)).toBeNull();
    const detailsBtn = screen.getByRole("button", { name: /Afficher les détails techniques/i });
    expect(detailsBtn.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(detailsBtn);
    expect(detailsBtn.getAttribute("aria-expanded")).toBe("true");
    const errText = screen.getByText(/Division zéro UI/);
    expect(errText.className).toContain("dark:text-red-400");

    // Reprise douce sans reload
    shouldThrow = false;
    fireEvent.click(recoverBtn);
    expect(reloadMock).not.toHaveBeenCalled();
    expect(screen.getByTestId("healthy-child")).toBeTruthy();
  });

  it("gère la touche R (ignorée dans les champs texte ou avec Ctrl/Meta/Alt) et rejette les fallbackRoute dangereux (//, /\\, https://)", () => {
    let shouldThrow = true;
    const Controlled = () => <ThrowOnRender shouldThrow={shouldThrow} />;

    const { rerender } = render(
      <div>
        <input data-testid="ext-input" />
        <ErrorBoundary fallbackRoute="/\evil.com">
          <Controlled />
        </ErrorBoundary>
      </div>
    );

    // fallbackRoute "/\evil.com" doit retomber sur "/dashboard"
    fireEvent.click(screen.getByRole("button", { name: /Tableau de bord/i }));
    expect(assignMock).toHaveBeenCalledWith("/dashboard");

    // Touche R ignorée dans un input ou avec Ctrl
    shouldThrow = false;
    const extInput = screen.getByTestId("ext-input");
    fireEvent.keyDown(extInput, { key: "r" });
    expect(screen.queryByTestId("healthy-child")).toBeNull();

    fireEvent.keyDown(window, { key: "r", ctrlKey: true });
    expect(screen.queryByTestId("healthy-child")).toBeNull();

    // Touche R simple déclenche la reprise douce
    fireEvent.keyDown(window, { key: "r" });
    expect(reloadMock).not.toHaveBeenCalled();
    expect(screen.getByTestId("healthy-child")).toBeTruthy();

    rerender(
      <ErrorBoundary fallbackRoute="//evil.com">
        <ThrowOnRender shouldThrow message="test" />
      </ErrorBoundary>
    );
    assignMock.mockClear();
    fireEvent.click(screen.getByRole("button", { name: /Tableau de bord/i }));
    expect(assignMock).toHaveBeenCalledWith("/dashboard");
  });

  it("copie le ticket en 1 clic (text-emerald-700, reset 2200ms) et ne ment PAS si clipboard + execCommand échouent", async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });

    const { unmount } = render(
      <ErrorBoundary>
        <ThrowOnRender shouldThrow message="Erreur sérialisation" />
      </ErrorBoundary>
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Copier/i }));
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedText = String(writeText.mock.calls[0][0]);
    expect(copiedText).toContain("Référence : HPC-");
    expect(copiedText).toContain("Page : /qcm");
    expect(copiedText).toContain("Erreur sérialisation");

    const copiedSpan = screen.getByText("Copié");
    expect(copiedSpan.className).toContain("text-emerald-700");

    // Reset automatique après 2200ms
    act(() => {
      vi.advanceTimersByTime(2300);
    });
    expect(screen.queryByText("Copié")).toBeNull();
    unmount();

    // Scénario d'échec total (clipboard rejette + execCommand retourne false) : ne doit pas afficher Copié ni fuiter de textarea
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error("Denied")) },
    });
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: vi.fn().mockReturnValue(false),
    });

    render(
      <ErrorBoundary>
        <ThrowOnRender shouldThrow message="Erreur clipboard" />
      </ErrorBoundary>
    );

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Copier/i }));
    });

    expect(screen.queryByText("Copié")).toBeNull();
    expect(document.body.querySelectorAll("textarea")).toHaveLength(0);
  });

  it("détecte les erreurs de chunks Vite/Chromium ET Firefox ('error loading dynamically imported module') et recharge au clic", () => {
    const { unmount } = render(
      <ErrorBoundary>
        <ThrowOnRender
          shouldThrow
          message="Failed to fetch dynamically imported module: https://app.dawjang.com/assets/Qcm-abc.js"
        />
      </ErrorBoundary>
    );

    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
      "Une mise à jour vient d'être publiée"
    );
    expect(screen.getByText("Nouvelle version prête")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Copier/i })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Actualiser la version/i }));
    expect(reloadMock).toHaveBeenCalledTimes(1);
    unmount();

    // Firefox exact TypeError message
    render(
      <ErrorBoundary>
        <ThrowOnRender
          shouldThrow
          message="error loading dynamically imported module: https://app.dawjang.com/assets/Summary.js"
        />
      </ErrorBoundary>
    );
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
      "Une mise à jour vient d'être publiée"
    );
  });

  it("anti-boucle StrictMode-safe : 1er crash = reprise douce, 2e crash après reprise douce sous 15 s = escalade reload, > 15 s = reprise douce", () => {
    vi.useFakeTimers();
    let shouldThrow = true;
    const Controlled = () => <ThrowOnRender shouldThrow={shouldThrow} message="Crash répété" />;

    render(
      <React.StrictMode>
        <ErrorBoundary>
          <Controlled />
        </ErrorBoundary>
      </React.StrictMode>
    );

    // 1er crash sous StrictMode : reprise douce
    const firstBtn = screen.getByRole("button", { name: /Rétablir la vue/i });
    expect(firstBtn).toBeTruthy();

    // Reprise douce alors que le composant plante encore -> 2e crash immédiat (< 15 s)
    fireEvent.click(firstBtn);
    const hardReloadBtn = screen.getByRole("button", { name: /Recharger l'application/i });
    expect(hardReloadBtn).toBeTruthy();
    fireEvent.click(hardReloadBtn);
    expect(reloadMock).toHaveBeenCalledTimes(1);

    // Après expiration de la fenêtre de 15 s, un nouveau crash revient en reprise douce
    cleanup();
    vi.advanceTimersByTime(16_000);
    render(
      <ErrorBoundary>
        <ThrowOnRender shouldThrow message="Crash tardif" />
      </ErrorBoundary>
    );
    expect(screen.getByRole("button", { name: /Rétablir la vue/i })).toBeTruthy();
  });

  it("Diagnostics : propose un bouton Simuler un crash UI intercepté par ErrorBoundary et récupérable", () => {
    render(
      <MemoryRouter>
        <ErrorBoundary>
          <Diagnostics />
        </ErrorBoundary>
      </MemoryRouter>
    );

    const triggerBtn = screen.getByRole("button", { name: /Simuler un crash UI/i });
    fireEvent.click(triggerBtn);

    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe(
      "Cette vue s'est interrompue"
    );

    // Reprise douce remonte Diagnostics sans erreur
    fireEvent.click(screen.getByRole("button", { name: /Rétablir la vue/i }));
    expect(screen.getByRole("button", { name: /Simuler un crash UI/i })).toBeTruthy();
  });

  it("garde-fous Studio : zéro dépendance ui/button, zéro violet #5B21B6, zéro font-serif, zéro transition-all, zéro shadow-xs/2xs et zéro animation forwards bloquant le transform", () => {
    const src = fs.readFileSync(path.join(ROOT, "src/components/ErrorBoundary.tsx"), "utf8");
    expect(src).not.toContain("@/components/ui/button");
    expect(src).not.toContain("#5B21B6");
    expect(src).not.toContain("editorialIllustrationSrc");
    expect(src).not.toMatch(/\bfont-serif\b/);
    expect(src).not.toMatch(/\btransition-all\b/);
    expect(src).not.toMatch(/\bshadow-2?xs\b/);
    expect(src).not.toContain("dawjangEbSlip");
  });
});
