import fs from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import {
  buildAssociationFromPairsV2,
  buildBalancedSegmentsDeterministic,
  computeGroupageLetterV2,
  computeJumelageLetterV2,
  detectDomainProfile,
  evaluateQuestionRigor,
  extractSignificantTokens,
  materializeAiSegments,
  normalizeRawQuestionV2,
  parseDocumentIntoUnits,
  planRenewalBatch,
  sanitizeExtractedAtoms,
  type KnowledgeAtom,
  type LedgerEntryV2,
} from "../supabase/functions/_shared/qcm-v2-core";
import {
  detectSpecialtyLabel,
  mapV2QuestionsToQuizQuestions,
  normalizeStudioMode,
  resolveEffectiveQuestionTarget,
} from "../src/lib/qcmConstructeurHelpers";
import {
  formatSourceRangeLabel,
  parseCourseContentIntoUnits,
  resolveSourceAnchorUnit,
  segmentCourseIntoChapters,
} from "../src/lib/qcmPedagogyEngine";

const ROOT = path.resolve(__dirname, "..");

describe("Moteur QCM v2 Universel (qcm-v2-core + Edge Functions + Client v2)", () => {
  test("1. Adaptateur disciplinaire dynamique : zéro biais médical sur droit, informatique, économie et cours génériques", () => {
    const law = detectDomainProfile(
      "Droit civil des obligations",
      "Article 1240 du code civil, responsabilité civile délictuelle, jurisprudence de la cour de cassation, nullité du contrat et contentieux."
    );
    expect(law.adapterId).toBe("law_governance");
    expect(law.disciplineLabel).toContain("Droit");

    const cs = detectDomainProfile(
      "Algorithmique et réseaux",
      "Complexité algorithmique, théorème de Master, matrice d'adjacence, base de données relationnelle, protocole TCP et compilateur."
    );
    expect(cs.adapterId).toBe("stem_quantitative");

    const eco = detectDomainProfile(
      "Macroéconomie monétaire",
      "Politique monétaire, taux d'intérêt, inflation, PIB, élasticité de la demande et marché financier."
    );
    expect(eco.adapterId).toBe("economics_management");

    const generic = detectDomainProfile("Atelier méthodologie", "Organisation du travail personnel et prise de notes.");
    expect(generic.adapterId).toBe("universal");
    expect(detectSpecialtyLabel("Cours de géographie urbaine", "Dynamiques métropolitaines et mobilités.")).toBe(
      "Cours universitaire"
    );
  });

  test("2. Parseur d'unités slides/pages & segmenteur sémantique équilibré (universel hors médecine)", () => {
    const pptLaw = [
      "Diapositive 1 — Introduction au contrat",
      "Le contrat est un accord de volontés entre deux ou plusieurs personnes destiné à créer, modifier, transmettre ou éteindre des obligations juridiques.",
      "Diapositive 2 — Conditions de validité",
      "Le consentement libre et éclairé, la capacité de contracter et un contenu licite et certain sont exigés à peine de nullité relative ou absolue.",
      "Diapositive 3 — Vices du consentement",
      "L'erreur sur les qualités essentielles, le dol par manœuvres ou réticence dolosive et la violence physique ou morale vicient le consentement.",
      "Diapositive 4 — Effets du contrat",
      "Les contrats légalement formés tiennent lieu de loi à ceux qui les ont faits et produisent un effet relatif à l'égard des tiers sauf stipulation pour autrui.",
      "Diapositive 5 — Bibliographie",
      "Code civil Dalloz 2026. Merci de votre attention.",
    ].join("\n");

    const units = parseDocumentIntoUnits(pptLaw);
    expect(units.length).toBeGreaterThanOrEqual(4);
    expect(units[0].kind).toBe("slide");
    expect(units[0].unitIndex).toBe(1);

    const detSegs = buildBalancedSegmentsDeterministic("Droit des contrats", units);
    expect(detSegs.length).toBeGreaterThanOrEqual(1);
    expect(detSegs.every((s) => s.segmentId.length > 6 && s.sourceRange.kind === "slide")).toBe(true);

    const aiSegs = materializeAiSegments("Droit des contrats", units, [
      { title: "Formation & Validité", thematicSummary: "Définition et vices", startUnit: 1, endUnit: 3 },
      { title: "Effets obligatoires", thematicSummary: "Force obligatoire", startUnit: 4, endUnit: 4 },
    ]);
    expect(aiSegs).toHaveLength(2);
    expect(aiSegs[0].sourceRange).toEqual({ kind: "slide", startUnit: 1, endUnit: 3 });
    expect(aiSegs[1].sourceRange).toEqual({ kind: "slide", startUnit: 4, endUnit: 4 });

    // Le fallback synchrone client découpe aussi des cours non médicaux proprement
    const localChaps = segmentCourseIntoChapters("Droit des contrats", pptLaw);
    expect(localChaps.length).toBeGreaterThanOrEqual(1);
    expect(localChaps.every((c) => c.maxQuestions === 200)).toBe(true);
  });

  test("3. Boucle infinie +5 / +10 (planRenewalBatch) : escalade Pass 1 -> Pass 2 -> Pass 3 sans répéter l'angle", () => {
    const rawAtoms = Array.from({ length: 6 }, (_, i) => ({
      atomId: `seg1_a0${i + 1}`,
      role: i % 2 === 0 ? "definition_seuil" : "mecanisme_causal",
      concept: `Concept clé ${i + 1}`,
      coreFact: `Fait atomique précis numéro ${i + 1} issu du segment avec détail vérifiable.`,
      confusableWith: [`Concept clé ${((i + 1) % 6) + 1}`],
      unitIndex: i + 1,
      verbatimQuote: `Citation exacte ${i + 1}.`,
    }));
    const atoms: KnowledgeAtom[] = sanitizeExtractedAtoms("seg1", rawAtoms);
    expect(atoms).toHaveLength(6);

    const pass1 = planRenewalBatch({
      atoms,
      requestedCount: 5,
      archetypesSchedule: ["election", "censure", "complement_multiple", "groupage", "jumelage"],
      mode: "entrainement",
      ledger: [],
    });
    expect(pass1).toHaveLength(5);
    expect(pass1[0].passLevel).toBe(1);

    // Simuler l'inscription dans le ledger après 10 questions déjà posées sur les 6 puces
    const ledger: LedgerEntryV2[] = atoms.map((a) => ({
      fingerprint: `fp_${a.atomId}`,
      segmentId: "seg1",
      atomIds: [a.atomId],
      archetype: "election",
      cognitiveAngle: "seuil_borne",
      signatureText: a.coreFact,
    }));

    const pass2 = planRenewalBatch({
      atoms,
      requestedCount: 10,
      archetypesSchedule: ["election", "censure", "complement_multiple"],
      mode: "entrainement",
      ledger,
    });
    expect(pass2).toHaveLength(10);
    // Dès Pass 2+, combinaison multi-puces activée pour empêcher toute question triviale !
    expect(pass2.every((s) => s.targetAtoms.length >= 2 && s.passLevel >= 2)).toBe(true);
  });

  test("4. Validateur Zéro-Corruption & Verrou Anti-Facilité déterministe", () => {
    const vocab = new Set(
      extractSignificantTokens(
        "consentement erreur dol violence nullite relative absolue contrat capacite licite certain stipulation tiers"
      )
    );

    // 4a. Zéro corruption : 0 bonne réponse -> REJET (jamais d'invention de A !)
    const noWinner = normalizeRawQuestionV2({
      raw: {
        archetype: "election",
        stem: "Concernant la nullité d'un contrat civil, quelle affirmation est exacte ?",
        options: [
          { letter: "A", text: "Proposition A fausse", isCorrect: false, rationale: "Faux" },
          { letter: "B", text: "Proposition B fausse", isCorrect: false, rationale: "Faux" },
          { letter: "C", text: "Proposition C fausse", isCorrect: false, rationale: "Faux" },
          { letter: "D", text: "Proposition D fausse", isCorrect: false, rationale: "Faux" },
          { letter: "E", text: "Proposition E fausse", isCorrect: false, rationale: "Faux" },
        ],
        globalExplanation: "Explication détaillée du régime des nullités.",
      },
      mode: "entrainement",
      seed: 1,
      courseVocabulary: vocab,
    });
    expect(noWinner).toBeNull();

    // 4b. Zéro corruption : 2 réponses cochées en Élection -> REJET (jamais de bascule arbitraire VRAI -> FAUX)
    const twoWinnersElection = normalizeRawQuestionV2({
      raw: {
        archetype: "election",
        stem: "Quelle condition engage la nullité relative du contrat ?",
        options: [
          { letter: "A", text: "Erreur sur les qualités essentielles", isCorrect: true, rationale: "Vrai" },
          { letter: "B", text: "Dol provoqué par manœuvres", isCorrect: true, rationale: "Vrai" },
          { letter: "C", text: "Contenu illicite", isCorrect: false, rationale: "Faux" },
          { letter: "D", text: "Stipulation pour tiers", isCorrect: false, rationale: "Faux" },
          { letter: "E", text: "Effet relatif", isCorrect: false, rationale: "Faux" },
        ],
        globalExplanation: "Explication.",
      },
      mode: "entrainement",
      seed: 2,
      courseVocabulary: vocab,
    });
    expect(twoWinnersElection).toBeNull();

    // 4c. Verrou anti-facilité : bloque une bonne réponse 2x plus longue + adverbes absolus dans les distracteurs
    const easyTrap = normalizeRawQuestionV2({
      raw: {
        archetype: "election",
        stem: "Parmi les règles suivantes sur le consentement contractuel, laquelle est exacte ?",
        options: [
          {
            letter: "A",
            text: "Le consentement libre et éclairé est exigé pour la validité du contrat sous peine de nullité relative en cas d'erreur, dol ou violence démontrée",
            isCorrect: true,
            rationale: "Exact selon le cours.",
          },
          { letter: "B", text: "Le dol est toujours impossible", isCorrect: false, rationale: "Faux." },
          { letter: "C", text: "L'erreur n'entraîne jamais la nullité", isCorrect: false, rationale: "Faux." },
          { letter: "D", text: "La violence est uniquement physique", isCorrect: false, rationale: "Faux." },
          { letter: "E", text: "La capacité est toujours exclue", isCorrect: false, rationale: "Faux." },
        ],
        globalExplanation: "Le consentement doit être exempt d'erreur, de dol et de violence.",
      },
      mode: "entrainement",
      seed: 3,
      courseVocabulary: vocab,
    });
    expect(easyTrap).not.toBeNull();
    expect(easyTrap!.rigor.passed).toBe(false);
    expect(easyTrap!.rigor.blockingReasons.some((r) => /asym[ée]trie|absolus/i.test(r))).toBe(true);

    // 4d. Calculateurs exacts Groupage / Jumelage / Association
    expect(computeGroupageLetterV2([1, 2, 3])).toBe("A");
    expect(computeGroupageLetterV2([1, 3])).toBe("B");
    expect(computeGroupageLetterV2([2, 4])).toBe("C");
    expect(computeGroupageLetterV2([4])).toBe("D");
    expect(computeGroupageLetterV2([1, 4])).toBe("E");

    expect(computeJumelageLetterV2(true, true, true)).toBe("A");
    expect(computeJumelageLetterV2(true, true, false)).toBe("B");
    expect(computeJumelageLetterV2(true, false, false)).toBe("C");
    expect(computeJumelageLetterV2(false, true, false)).toBe("D");
    expect(computeJumelageLetterV2(false, false, false)).toBe("E");

    const assoc = buildAssociationFromPairsV2(
      [
        { leftText: "Erreur", rightText: "Fausse représentation" },
        { leftText: "Dol", rightText: "Manœuvre trompeuse" },
        { leftText: "Violence", rightText: "Contrainte morale ou physique" },
        { leftText: "Capacité", rightText: "Aptitude juridique" },
        { leftText: "Nullité", rightText: "Anéantissement rétroactif" },
      ],
      4
    );
    expect(assoc).not.toBeNull();
    expect(assoc!.options).toHaveLength(5);
    expect(new Set(assoc!.options.map((o) => o.text)).size).toBe(5);

    // 4e. Vérification evaluateQuestionRigor sur une question rigoureuse équilibrée
    const goodCheck = normalizeRawQuestionV2({
      raw: {
        archetype: "election",
        stem: "Dans le régime des vices du consentement, quelle qualification s'applique à la réticence intentionnelle ?",
        options: [
          { letter: "A", text: "Elle constitue un dol ouvrant droit à la nullité relative", isCorrect: true, rationale: "Vrai." },
          { letter: "B", text: "Elle entraîne une nullité absolue pour contenu illicite", isCorrect: false, rationale: "Faux." },
          { letter: "C", text: "Elle relève de la violence morale par contrainte directe", isCorrect: false, rationale: "Faux." },
          { letter: "D", text: "Elle caractérise un défaut de capacité juridique du tiers", isCorrect: false, rationale: "Faux." },
          { letter: "E", text: "Elle produit une stipulation valable au profit des tiers", isCorrect: false, rationale: "Faux." },
        ],
        globalExplanation: "La réticence dolosive volontaire est assimilée au dol et sanctionnée par la nullité relative.",
      },
      mode: "entrainement",
      seed: 5,
      courseVocabulary: vocab,
    });
    expect(goodCheck).not.toBeNull();
    expect(goodCheck!.rigor.passed).toBe(true);
    expect(evaluateQuestionRigor(goodCheck!.question, vocab).score).toBeGreaterThanOrEqual(80);
  });

  test("5. Purge stricte à 2 modes, facturation sans regex & qcm-session hash/score alignés sur stem/letter/correctLetters", () => {
    expect(normalizeStudioMode("entrainement")).toBe("entrainement");
    expect(normalizeStudioMode("concours")).toBe("concours");
    expect(normalizeStudioMode("faculte")).toBe("concours");
    expect(resolveEffectiveQuestionTarget("faculte", 45, null)).toBe(30);

    // Mapper v2 -> QuizQuestion conserve sourceAnchor.unitIndex et segmentId
    const mapped = mapV2QuestionsToQuizQuestions(
      [
        {
          id: "00000000-0000-4000-8000-000000000001",
          archetype: "cas_applique",
          mode: "concours",
          segmentId: "crs_p1_abc",
          atomIds: ["seg1_a01"],
          cognitiveAngle: "application_situation",
          stem: "Un contractant dissimule intentionnellement un défaut majeur. Quelle sanction s'applique ?",
          conceptTag: "Dol",
          options: [
            { letter: "A", text: "Nullité relative", isCorrect: true, rationale: "Vrai" },
            { letter: "B", text: "Nullité absolue", isCorrect: false, rationale: "Faux" },
            { letter: "C", text: "Caducité", isCorrect: false, rationale: "Faux" },
            { letter: "D", text: "Résiliation", isCorrect: false, rationale: "Faux" },
            { letter: "E", text: "Inopposabilité", isCorrect: false, rationale: "Faux" },
          ],
          correctLetters: ["A"],
          globalExplanation: "Le dol entraîne la nullité relative du contrat.",
          sourceAnchor: { segmentId: "crs_p1_abc", unitIndex: 3, unitLabel: "Diapositive 3", exactQuote: "Le dol vicie le consentement." },
          rigorScore: 95,
          fingerprint: "qv2_abc",
        },
      ],
      "series_1",
      0,
      "discernement",
      "Droit",
      0,
      "law_governance"
    );
    expect(mapped).toHaveLength(1);
    expect(mapped[0].sourceAnchor?.unitIndex).toBe(3);
    expect(mapped[0].segmentId).toBe("crs_p1_abc");
    expect(mapped[0].rigorScore).toBe(95);

    const dawiaSrc = fs.readFileSync(path.join(ROOT, "src/lib/dawiaQcmEngine.ts"), "utf8");
    expect(dawiaSrc).not.toContain("userPrompt.match(/\\b(\\d{1,2})");
    expect(dawiaSrc).toContain("segmentCourseV2");
    expect(dawiaSrc).toContain("generateQcmV2");

    const sessionSrc = fs.readFileSync(path.join(ROOT, "supabase/functions/qcm-session/index.ts"), "utf8");
    expect(sessionSrc).toContain("extractCorrectKeysForQuestion");
    expect(sessionSrc).toContain("q.stem || q.question");
    expect(sessionSrc).toContain("o.letter || o.label || o.id");
    expect(sessionSrc).not.toContain("[https://deno.land");
  });

  test("6. Refonte UI v2 : retrait complet du bouton faculté, sélecteur de parties visuel, renouvellement +5/+10 et visionneuse synchro slides/PDF", () => {
    const slides = [
      "Diapositive 1 — Introduction",
      "Les contrats synallagmatiques engendrent des obligations réciproques entre les parties.",
      "Diapositive 2 — Conditions de validité",
      "Le consentement doit être libre et éclairé ; l'erreur, le dol et la violence constituent des vices du consentement.",
      "Diapositive 3 — Sanctions",
      "La nullité relative protège un intérêt privé et se prescrit par cinq ans.",
    ].join("\n");

    const parsedUnits = parseCourseContentIntoUnits(slides);
    expect(parsedUnits).toHaveLength(3);
    expect(parsedUnits[1].kind).toBe("slide");
    expect(parsedUnits[1].label).toBe("Diapositive 2");

    expect(formatSourceRangeLabel({ kind: "slide", startUnit: 1, endUnit: 3 })).toBe("Diapos 1–3");
    expect(formatSourceRangeLabel({ kind: "page", startUnit: 4, endUnit: 4 })).toBe("Page 4");
    expect(formatSourceRangeLabel({ kind: "section", startUnit: 2, endUnit: 5 })).toBe("Sections 2–5");

    // Résolution d'ancrage : par unitIndex, par pageOrSlide, puis par citation verbatim
    expect(resolveSourceAnchorUnit(parsedUnits, { unitIndex: 3, exactQuote: "x" })).toBe(3);
    expect(resolveSourceAnchorUnit(parsedUnits, { pageOrSlide: "Diapositive 2", exactQuote: "x" })).toBe(2);
    expect(
      resolveSourceAnchorUnit(parsedUnits, {
        exactQuote: "La nullité relative protège un intérêt privé",
      })
    ).toBe(3);

    const studioSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/StudioComposer.tsx"),
      "utf8"
    );
    const passationSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/PassationWorkspace.tsx"),
      "utf8"
    );
    const cardSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/QuestionCard.tsx"),
      "utf8"
    );
    const viewerSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/constructeur/SyncedCourseViewer.tsx"),
      "utf8"
    );
    const constructeurSrc = fs.readFileSync(
      path.join(ROOT, "src/components/quiz/ConstructeurQCM.tsx"),
      "utf8"
    );

    // Purge complète du bouton Épreuve Faculté côté front-end (refonte Studio v3)
    expect(studioSrc).not.toContain("Épreuve Faculté");
    expect(studioSrc).not.toContain('mode === "faculte"');
    expect(studioSrc).toContain("Entraînement par partie");
    expect(studioSrc).toContain("Concours (cours complet)");
    expect(studioSrc).toContain("Recalculer le découpage");
    expect(studioSrc).toContain("formatRangeTag");

    // Passation + QuestionCard + Visionneuse synchro Slides/PDF + +5/+10 infini
    expect(passationSrc).toContain("SyncedCourseViewer");
    expect(passationSrc).toContain("onAppendQuestions(5)");
    expect(passationSrc).toContain("onAppendQuestions(10)");
    expect(passationSrc).not.toContain("series.questions.length < currentChapterObj.maxQuestions");
    expect(cardSrc).toContain("onOpenSourceAnchor");
    expect(cardSrc).toContain("Voir dans le cours");
    expect(viewerSrc).toContain('data-synced-course-viewer="true"');
    expect(viewerSrc).toContain('data-source-highlight="true"');
    expect(viewerSrc).toContain("PDF original");
    expect(constructeurSrc).toContain("URL.createObjectURL");
    expect(constructeurSrc).toContain("getCourseManifestV2");
  });
});
