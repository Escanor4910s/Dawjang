import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

const ROOT = path.resolve(__dirname, "..");

function readConstructeurBundle(): string {
  const files = [
    "src/components/quiz/ConstructeurQCM.tsx",
    "src/components/quiz/constructeur/StudioComposer.tsx",
    "src/components/quiz/constructeur/QuestionCard.tsx",
    "src/components/quiz/constructeur/PassationWorkspace.tsx",
    "src/components/quiz/constructeur/SeriesLibraryView.tsx",
    "src/components/quiz/constructeur/ManualQcmEditor.tsx",
    "src/hooks/useQcmSeriesStore.ts",
    "src/hooks/useQcmGeneration.ts",
    "src/lib/qcmConstructeurHelpers.ts",
  ];
  return files.map((f) => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
}

describe("Sprint 3 — Refonte UI/UX Quiet Chrome & Divulgation Progressive", () => {
  test("Purge 100 % du jargon interne & de la nébuleuse animée dans Quiz.tsx", () => {
    const src = fs.readFileSync(path.join(ROOT, "src/pages/Quiz.tsx"), "utf8");
    expect(src).not.toContain("bg-nebula-header");
    expect(src).not.toContain("nebula-wave");
    expect(src).not.toContain("Score ELO");
    expect(src).not.toContain("Confiance: 5/5");
    expect(src).not.toContain("QCM Arena.");
    expect(src).not.toContain("Quitter l'arène");
  });

  test("Purge du jargon Studio docimologique / Pôle A / Pôle B dans les composants QCM", () => {
    const mimicrySrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/MimicryMassUploadPoles.tsx"),
      "utf8",
    );
    const headerSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/QcmSessionAndHeaderFix.tsx"),
      "utf8",
    );
    expect(mimicrySrc).not.toContain("Studio docimologique");
    expect(mimicrySrc).not.toContain("Pôle A — Supports");
    expect(mimicrySrc).not.toContain("Pôle B — Annales");
    expect(headerSrc).not.toContain("Studio docimologique");
  });

  test("ConstructeurQCM propose des vues Quiet Chrome (Créer, Mes séries, Passation, Rédiger) sans jargon Loi d'Équisme", () => {
    const src = readConstructeurBundle();
    expect(src).toContain('label: "Créer"');
    expect(src).toContain('label: "Mes séries"');
    expect(src).toContain('label: "Passation"');
    expect(src).toContain('label: "Rédiger"');
    expect(src).not.toContain("Loi d'Équisme");
    expect(src).not.toContain("Approche docimologique");
    expect(src).toContain("Entraînement");
    expect(src).toContain("Niveau Concours");
    expect(src).not.toContain("Épreuve Faculté");
  });

  test("Divulgation progressive : Personnaliser (Formats & Annale) + onglet Rédiger dédié", () => {
    const src = readConstructeurBundle();
    expect(src).toContain("Personnaliser");
    expect(src).toContain("Calibrer sur une annale");
    expect(src).toContain("handleAnnaleFilesUpload");
    expect(src).toContain("handleAddQuestion");
  });

  test("Passation inclut rayure tactile + clic droit et barre d'onglets centrée sans bouton Ctrl+K", () => {
    const src = readConstructeurBundle();
    expect(src).not.toContain("CommandDialog");
    expect(src).not.toContain("Ctrl+K");
    expect(src).toContain("sm:grid-cols-4");
    expect(src).toContain("onToggleStrike");
    expect(src).toContain("onContextMenu");
  });
});
