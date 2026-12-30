// tests/liveGenerationOrb.test.tsx
// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import {
  GenerationTrackerProvider,
  generationTracker,
} from "@/contexts/GenerationTrackerContext";
import { LiveGenerationOrb } from "@/components/generation/LiveGenerationOrb";

afterEach(() => {
  cleanup();
  for (const job of generationTracker.getSnapshot()) {
    generationTracker.dismissJob(job.id);
  }
});

function renderOrb(initialPath = "/dashboard") {
  return render(
    <MotionConfig reducedMotion="user">
      <MemoryRouter initialEntries={[initialPath]}>
        <GenerationTrackerProvider>
          <LiveGenerationOrb />
        </GenerationTrackerProvider>
      </MemoryRouter>
    </MotionConfig>
  );
}

describe("LiveGenerationOrb — 5 instruments circulaires, priorité contextuelle & micro-dock", () => {
  test("donne priorité au moteur correspondant à la route active et affiche la micro-frise Résumé", async () => {
    generationTracker.startJob({
      id: "job-qcm",
      kind: "qcm",
      title: "Hémophilie",
      stepLabel: "Lot 1/2",
      pct: 40,
      readyCount: 3,
      targetCount: 10,
      targetRoute: "/qcm",
    });
    generationTracker.startJob({
      id: "job-summary",
      kind: "summary",
      title: "SAPL — Synthèse",
      stepLabel: "Structuration du plan",
      pct: 55,
      targetRoute: "/generate-summary",
    });

    const { container } = renderOrb("/generate-summary");

    // Sur /generate-summary, l'orbe priorise le job "summary" malgré l'existence du job "qcm"
    expect(
      container.querySelector('[data-gauge-kind="summary"]')
    ).not.toBeNull();

    // Ouverture du micro-dock : la micro-frise 3 jalons Résumé apparaît
    fireEvent.click(screen.getByRole("button", { name: /Résumé : 55 %/i }));
    expect(await screen.findByText("Source")).toBeTruthy();
    expect(screen.getByText("Plan")).toBeTruthy();
    expect(screen.getByText("Synthèse")).toBeTruthy();

    // Bascule sur le job QCM via la pastille multi-jobs -> CTA anticipé "Commencer (3)"
    fireEvent.click(screen.getByRole("button", { name: /QCM\s*40%/i }));
    expect(await screen.findByRole("button", { name: /Commencer \(3\)/i })).toBeTruthy();
  });

  test("garde-fou Confirmer ? sur Interrompre et repli au clic extérieur sans bloquer la page", async () => {
    const onCancel = vi.fn();
    generationTracker.startJob({
      id: "job-smart",
      kind: "smart_flashcards",
      title: "Anticoagulants",
      stepLabel: "Micro-lot 2/3",
      pct: 62,
      targetRoute: "/smart-flashcards",
      onCancel,
    });

    const { container } = renderOrb("/smart-flashcards");
    expect(
      container.querySelector('[data-gauge-kind="smart_flashcards"]')
    ).not.toBeNull();

    // Ouvre le dock
    fireEvent.click(screen.getByRole("button", { name: /Smart Cards : 62 %/i }));

    // 1er clic sur Interrompre -> demande confirmation sans annuler tout de suite
    fireEvent.click(await screen.findByRole("button", { name: /Interrompre/i }));
    expect(onCancel).not.toHaveBeenCalled();
    expect(await screen.findByRole("button", { name: /Confirmer \?/i })).toBeTruthy();

    // Clic extérieur -> replie le dock sans déclencher l'annulation
    fireEvent.pointerDown(document.body);
    expect(onCancel).not.toHaveBeenCalled();
    expect(await screen.findByRole("button", { name: /Smart Cards : 62 %/i })).toBeTruthy();

    // Ré-ouvre puis confirme l'annulation
    fireEvent.click(screen.getByRole("button", { name: /Smart Cards : 62 %/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Interrompre/i }));
    fireEvent.click(await screen.findByRole("button", { name: /Confirmer \?/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(generationTracker.getSnapshot()).toHaveLength(0);
  });

  test("affiche le CTA métier spécifique à l'achèvement de Examen Blanc et Flashcards", async () => {
    const examId = generationTracker.startJob({
      id: "job-exam",
      kind: "exam",
      title: "Concours Internat",
      stepLabel: "Composition",
      pct: 50,
      targetRoute: "/examen-blanc",
    });
    generationTracker.completeJob(examId);

    renderOrb("/examen-blanc");
    fireEvent.click(screen.getByRole("button", { name: /Entrer en salle/i }));
    expect(await screen.findByRole("button", { name: /Entrer en salle/i })).toBeTruthy();
  });
});
