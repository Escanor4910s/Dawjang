import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

const ROOT = path.resolve(__dirname, "..");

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

  test("ConstructeurQCM propose 3 vues Quiet Chrome (Créer, Mes séries, Passation) sans jargon Loi d'Équisme", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/ConstructeurQCM.tsx"),
      "utf8",
    );
    expect(src).toContain("<span>Créer</span>");
    expect(src).toContain("<span>Mes séries</span>");
    expect(src).toContain("<span>Passation</span>");
    expect(src).not.toContain("Loi d'Équisme");
    expect(src).not.toContain("Approche docimologique");
    expect(src).toContain("Niveau d'exigence");
    expect(src).toContain("Entraînement");
    expect(src).toContain("Niveau Concours");
  });

  test("Divulgation progressive : Options avancées regroupe Formats, Calibrer sur une annale et Créer manuellement", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/ConstructeurQCM.tsx"),
      "utf8",
    );
    expect(src).toContain("Options •••");
    expect(src).toContain("Formats d'examen");
    expect(src).toContain("Calibrer sur une annale");
    expect(src).toContain("Créer manuellement");
    expect(src).toContain("handleAnnaleUpload");
    expect(src).toContain("handleAddManualQuestion");
  });

  test("Passation inclut raccourcis clavier (A–E, 1–5, Entrée, X, Cmd+K), rayure distracteurs, palette cmdk et Bottom Sheet mobile vaul", () => {
    const src = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/ConstructeurQCM.tsx"),
      "utf8",
    );
    expect(src).toContain("@/components/ui/drawer");
    expect(src).toContain("@/components/ui/command");
    expect(src).toContain("CommandDialog");
    expect(src).toContain("<Drawer ");
    expect(src).toContain("hidden md:block");
    expect(src).toContain("md:hidden fixed bottom-4 right-4");
    expect(src).toContain("handleToggleStrike");
    expect(src).toContain("onContextMenu");
    expect(src).toContain('e.key.toLowerCase() === "k"');
  });
});
