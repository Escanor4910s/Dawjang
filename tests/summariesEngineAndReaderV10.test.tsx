import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  classifyObjectiveScope,
  extractTargetedSlidesForObjective,
  sanitizeSummaryMarkdown,
} from "../src/lib/summaryScopeAndSanitizer";
import { buildEliteSynthesisPrompt, DEFAULT_SYNTHESIS_CONFIG } from "../src/lib/synthesisEngineV3";
import { buildDeterministicObjectiveSection } from "../src/lib/summaryEngine";
import { cleanAndStructureMarkdown } from "../src/utils/formatters";
import { sanitizeAndFormatForDawJang } from "../src/lib/coPilotSummaryEngine";
import { sanitizeForDawJangRenderer } from "../src/lib/aiPolicePipeline";
import { ObjectivesRenderer } from "../src/components/synthesis/ObjectivesRenderer";
import { EditorView } from "../src/components/synthesis/EditorView";

const ROOT = path.resolve(__dirname, "..");

function stripHtmlTags(html: string): string {
  return html.replace(/<[^>]+>/g, "");
}

describe("Summaries Engine & Unified Single-Page Reader V10", () => {
  it("verrouille strictement un objectif 'Définir' sans intérêt, épidémiologie, diagnostic ni pronostic", () => {
    const objectives = [
      "Définir l'hémophilie",
      "Décrire les signes cliniques de l'hémophilie",
      "Poser le diagnostic positif et différentiel",
      "Énoncer les principes du traitement",
    ];

    const defScope = classifyObjectiveScope(objectives[0], objectives, 0);
    expect(defScope.kind).toBe("definition");
    expect(defScope.scopePromptRule).toMatch(/INTERDICTION FORMELLE/i);
    expect(defScope.scopePromptRule).toMatch(/intérêt/i);
    expect(defScope.scopePromptRule).toMatch(/épidémiologie/i);
    expect(defScope.scopePromptRule).toMatch(/pronostic/i);
    expect(defScope.scopePromptRule).toMatch(/diagnostic/i);
    expect(defScope.scopePromptRule).toMatch(/traitement/i);

    const v3 = buildEliteSynthesisPrompt("Cours complet sur l'hémophilie", objectives, {
      ...DEFAULT_SYNTHESIS_CONFIG,
      doctrine: "objectives_verbatim",
    });
    expect(v3.systemInstruction).toContain("Cloisonnement strict Objectif 1");
    expect(v3.systemInstruction).toContain("INTERDICTION FORMELLE d'y ajouter l'intérêt, l'épidémiologie");
    expect(v3.systemInstruction).toContain("phrases complètes");
  });

  it("filtre les pages hors-périmètre et supprime tous les marqueurs 'PAGE 5' lors du ciblage par objectif", () => {
    const sampleCourse = [
      "--- PAGE 1 ---\nUNIVERSITÉ UCAD FMPO\nPr Dupont — Année universitaire 2025-2026\nL'HÉMOPHILIE",
      "--- PAGE 2 ---\nOBJECTIFS DU COURS\n1. Définir l'hémophilie\n2. Décrire les signes cliniques",
      "--- PAGE 3 ---\nI. DÉFINITION\nL'hémophilie est une coagulopathie héréditaire récessive liée au chromosome X\ncaractérisée par un déficit constitutionnel en facteur VIII (hémophilie A)\nou en facteur IX (hémophilie B).",
      "--- PAGE 4 ---\nII. INTÉRÊT ET ÉPIDÉMIOLOGIE\nIntérêt pronostique majeur lié au risque d'arthropathie chronique. Prévalence mondiale de 1 sur 10 000 naissances.",
      "--- PAGE 5 ---\nIII. DIAGNOSTIC ET PRONOSTIC\nAllongement isolé du TCA corrigé par le plasma témoin.",
    ].join("\n\n");

    const targeted = extractTargetedSlidesForObjective({
      courseText: sampleCourse,
      objectiveTitle: "Définir l'hémophilie",
      objectiveIndex: 0,
      totalObjectives: 2,
      allObjectives: ["Définir l'hémophilie", "Poser le diagnostic positif"],
    });

    expect(targeted).toContain("coagulopathie héréditaire");
    expect(targeted).not.toMatch(/PAGE\s*\d+/i);
    expect(targeted).not.toContain("Prévalence mondiale");

    const deterministic = buildDeterministicObjectiveSection({
      objectiveTitle: "Définir l'hémophilie",
      objectiveIndex: 1,
      totalObjectives: 2,
      courseText: sampleCourse,
      courseTitle: "L'hémophilie",
      allObjectives: ["Définir l'hémophilie", "Poser le diagnostic positif"],
    });

    expect(deterministic).not.toMatch(/PAGE\s*\d+/i);
    expect(deterministic).not.toContain("Prévalence mondiale");
    expect(deterministic).toContain(
      "coagulopathie héréditaire récessive liée au chromosome X caractérisée par un déficit constitutionnel en facteur VIII"
    );
  });

  it("élimine 'Page 5', '---' et les astérisques orphelins SANS jamais casser un gras fermant en fin de ligne", () => {
    const dirty = [
      "--- PAGE 5 ---",
      "## Objectif 1 : Définir l'hémophilie",
      "---",
      "- Déficit constitutionnel sévère en **facteur VIII**",
      "- Seuil biologique critique : ** taux < 1 % ** avec **astérisque orphelin",
      "--- Diapositive 12 ---",
      "### PAGE 12",
      "---",
    ].join("\n");

    const c1 = cleanAndStructureMarkdown(dirty);
    const c2 = sanitizeAndFormatForDawJang(c1);
    const c3 = sanitizeSummaryMarkdown(c2);
    const c4 = sanitizeForDawJangRenderer(dirty);

    for (const out of [c1, c2, c3, c4]) {
      expect(out).not.toMatch(/PAGE\s*5/i);
      expect(out).not.toMatch(/PAGE\s*12/i);
      expect(out).not.toMatch(/Diapositive\s*12/i);
      expect(out).not.toMatch(/^\s*---+\s*$/m);
      expect(out).toContain("**facteur VIII**");
      expect(out).toContain("**taux");
      for (const line of out.split("\n")) {
        const doubleStars = (line.match(/\*\*/g) || []).length;
        expect(doubleStars % 2).toBe(0);
      }
    }
  });

  it("rend les surlignages multicouleurs traversant ou chevauchant du gras sans aucun astérisque ni '==' visible", () => {
    const md = [
      "## Objectif 1 : Définir l'hémophilie",
      "",
      "L'hémophilie A résulte d'un ==[emerald]déficit en **facteur VIII** coagulant== lié à l'X.",
      "",
      "La forme sévère correspond à un **taux ==[rose]inférieur à 1 %** du facteur== plasmatique.",
      "",
      "- Déficit isolé en **facteur IX**",
    ].join("\n");

    const html = renderToStaticMarkup(<ObjectivesRenderer markdown={md} />);
    const visibleText = stripHtmlTags(html);

    expect(visibleText).not.toContain("==");
    expect(visibleText).not.toContain("**");
    expect(visibleText).not.toContain("[emerald]");
    expect(visibleText).not.toContain("[rose]");
    expect(visibleText).toContain("déficit en facteur VIII coagulant");
    expect(visibleText).toContain("Déficit isolé en facteur IX");
    expect(html).toContain('data-hl-color="emerald"');
    expect(html).toContain('data-hl-color="rose"');
    expect(html).not.toContain("<hr");
  });

  it("rend la feuille unifiée avec le widget flottant à déroulement tapis replié par défaut et sans onglets Côte-à-côte / Source Markdown", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <EditorView
          summary={{
            id: "sum-v10-test",
            title: "Hémophilie congénitale",
            subject: "Hématologie",
            updatedAt: "Aujourd'hui",
            wordCount: 120,
            doctrineLabel: "Fidèle aux objectifs du cours",
            htmlContent:
              "## Objectif 1 : Définir l'hémophilie\n\nL'hémophilie est une coagulopathie héréditaire liée au chromosome X par déficit en **facteur VIII** ou **facteur IX**.\n\n## Objectif 2 : Poser le diagnostic\n\nAllongement isolé du **TCA** corrigé par l'épreuve du mélange.",
          }}
          onBack={() => {}}
          onSave={() => {}}
          onExportPDF={() => {}}
          onExportWord={() => {}}
          isReviewedToday={false}
          onMarkReviewed={() => {}}
        />
      </MemoryRouter>
    );

    const visibleText = stripHtmlTags(html);
    expect(visibleText).not.toContain("Côte-à-côte");
    expect(visibleText).not.toContain("Source Markdown");
    expect(visibleText).not.toContain("**");
    expect(html).toContain('data-summary-carpet-trigger="true"');
    expect(html).not.toContain('data-summary-carpet-panel="true"');

    // Vérification structurelle anti-slop et backend valide
    const editorSrc = fs.readFileSync(
      path.join(ROOT, "src/components/synthesis/EditorView.tsx"),
      "utf8"
    );
    const summaryViewSrc = fs.readFileSync(
      path.join(ROOT, "src/pages/SummaryView.tsx"),
      "utf8"
    );
    const edgeSummarySrc = fs.readFileSync(
      path.join(ROOT, "supabase/functions/generate-summary/index.ts"),
      "utf8"
    );

    expect(editorSrc).toContain("inset(0% 0% 0% 100% round 14px)");
    expect(editorSrc).not.toMatch(/\b(shadow-2xs|shadow-xs|font-serif|transition-all)\b/);
    expect(summaryViewSrc).not.toContain("Validez votre passe de lecture active pour ancrer cette synthèse");
    expect(edgeSummarySrc).toContain("resolveDefaultAiModel");
    expect(edgeSummarySrc).not.toContain("gemini-3.7-flash");
  });
});
