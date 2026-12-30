// ============================================================================
// CLOISONNEMENT TAXONOMIQUE PAR OBJECTIF, PROSE MAGISTRALE & ASSAINISSEUR MARKDOWN
// Garantit :
// 1. Qu'un objectif "Définir X" ne déborde JAMAIS sur intérêt, épidémiologie,
//    diagnostic, pronostic ou traitement (chaque objectif reste dans son périmètre).
// 2. Une rédaction de niveau Professeur Titulaire (phrases complètes et fluides,
//    tableaux comparatifs propres, zéro hachage robotique mot-par-ligne).
// 3. Zéro fuite "Page 5", "---", "**" orphelins ou balises internes.
// ============================================================================

export type ObjectiveTaxonomyKind =
  | "definition"
  | "epidemiology_interest"
  | "pathophysiology_mechanism"
  | "clinical_semiology"
  | "paraclinical_workup"
  | "diagnosis_differential_etiology"
  | "prognosis_complications_classification"
  | "therapeutics_management"
  | "enumeration_citer"
  | "general";

export interface ObjectiveScopeSpec {
  kind: ObjectiveTaxonomyKind;
  cleanObjectiveTitle: string;
  allowedTopicsLabel: string;
  forbiddenTopicsList: string[];
  scopePromptRule: string;
  editorialStyleRule: string;
  recommendedWordRange: { min: number; max: number };
}

export const PROFESSOR_EDITORIAL_PROSE_DOCTRINE = `STANDARD ÉDITORIAL « PROFESSEUR TITULAIRE » (STYLE COLLÈGES DES ENSEIGNANTS / AMBOSS) :
- Rédige en français médical soutenu, fluide et naturel, avec de VRAIES PHRASES COMPLÈTES (sujet, verbe conjugué, complément, point final).
- INTERDICTION ABSOLUE DU HACHAGE ROBOTIQUE : ne mets jamais des mots isolés ou des bouts de phrases tronqués à la ligne sans verbe, et n'empile jamais de « point à la ligne » mécaniques ligne après ligne.
- Ouvre chaque objectif par un PARAGRAPHE RÉDIGÉ DE SYNTHÈSE (2 à 4 phrases complètes et liées) qui expose clairement la définition, le principe directeur ou la logique clinique de l'objectif.
- Lorsque l'objectif comporte une énumération (critères, signes, examens, molécules), utilise des puces structurées rédigées en propositions complètes (« - **Concept clé :** explication complète et précise avec les valeurs seuils en **gras**. ») ; n'utilise jamais de micro-puces d'un ou deux mots.
- Dès qu'une comparaison oppose au moins 2 entités, stades ou diagnostics différentiels relevant de cet objectif, présente-la sous forme d'un tableau Markdown GFM complet (« | Critère | Entité A | Entité B | »).
- ZÉRO BRUIT DOCUMENTAIRE : n'écris jamais « Page X », « Diapositive X », « --- », ni de ligne de séparation horizontale, ni d'astérisques orphelins non fermés.`;

function normalizeForMatch(text: string): string {
  return (text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

export function cleanObjectiveHeadingTitle(rawTitle: string): string {
  return (rawTitle || "")
    .replace(/^(?:objectif\s*\d+\s*[:.\-–—]\s*)/i, "")
    .replace(/^\d+\s*[.)\-–—]\s*/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Analyse le verbe cognitif et les concepts explicites d'un objectif officiel
 * pour verrouiller son périmètre exact et interdire tout débordement hors-sujet.
 */
export function classifyObjectiveScope(
  objectiveTitle: string,
  allObjectives: string[] = [],
  objectiveIndex?: number
): ObjectiveScopeSpec {
  const cleanTitle = cleanObjectiveHeadingTitle(objectiveTitle);
  const norm = normalizeForMatch(cleanTitle);

  const mentionsInterest = /\b(interet|importance|enjeu)\b/.test(norm);
  const mentionsEpidemio = /\b(epidemiolog|prevalence|incidence|frequence|demograph|facteurs?\s+de\s+risque)\b/.test(norm);
  const mentionsPhysiopath = /\b(physiopatholog|mecanisme|etiopathogen|pathogen|anatomopatholog|histolog|bases?\s+physiolog|bases?\s+anatom|rappel|cascade|hemostase)\b/.test(norm);
  const mentionsClinic = /\b(clinique|semiolog|signes?|symptome|manifestation|circonstances?\s+de\s+decouverte|cdd|interrogatoire|examen\s+physique|formes?\s+cliniques?|tableau)\b/.test(norm);
  const mentionsParaclinic = /\b(paraclinique|biologi|hemogramme|myelogramme|radiolog|radiograph|imagerie|echograph|scanner|irm|ecg|endoscopie|bilan|examens?\s+complementaires?|interpreter)\b/.test(norm);
  const mentionsDiagPos = /\b(diagnostic\s+positif|criteres?\s+diagnostiques?|diagnostiquer|confirmer)\b/.test(norm);
  const mentionsDiagDiff = /\b(diagnostic\s+differentiel|differentiels?|distinguer|differencier)\b/.test(norm);
  const mentionsEtiology = /\b(etiolog|causes?|origine|constitutionnel|acquis)\b/.test(norm);
  const mentionsPrognosis = /\b(pronostic|pronostiques?|evolution|complications?|gravite|stades?|classer|classification|scores?)\b/.test(norm);
  const mentionsTreatment = /\b(traitement|traiter|prise\s+en\s+charge|therapeutique|indications?|moyens?|buts?|conduite\s+a\s+tenir|cat|prevention|prophylaxie|surveillance|posolog)\b/.test(norm);

  const startsWithDefine = /^(?:definir|definition|donner\s+la\s+definition|preciser\s+la\s+definition)\b/.test(norm);
  const startsWithEnumerate = /^(?:citer|enumerer|lister|nommer)\b/.test(norm);

  const hasSecondaryAxesInDefine =
    mentionsInterest ||
    mentionsEpidemio ||
    mentionsPhysiopath ||
    mentionsClinic ||
    mentionsParaclinic ||
    mentionsDiagPos ||
    mentionsDiagDiff ||
    mentionsEtiology ||
    mentionsPrognosis ||
    mentionsTreatment;

  const siblingLabels = allObjectives
    .map((o, idx) => ({ clean: cleanObjectiveHeadingTitle(o), idx }))
    .filter((item) => {
      if (typeof objectiveIndex === "number") return item.idx !== objectiveIndex;
      return normalizeForMatch(item.clean) !== norm;
    })
    .map((item) => `« ${item.clean} »`);

  const siblingExclusionSuffix =
    siblingLabels.length > 0
      ? ` N'empiète sous aucun prétexte sur les sujets réservés aux autres objectifs du cours (${siblingLabels.slice(0, 6).join(", ")}).`
      : "";

  // 1. OBJECTIF PUR DE DÉFINITION
  if (startsWithDefine && !hasSecondaryAxesInDefine) {
    const forbidden = [
      "intérêt du sujet ou justification de l'étude",
      "épidémiologie générale (incidence, prévalence, répartition géographique)",
      "physiopathologie ou mécanismes détaillés",
      "signes cliniques, circonstances de découverte ou formes cliniques",
      "diagnostic positif complet, diagnostic différentiel ou étiologique",
      "pronostic, évolution ou complications",
      "traitement ou prise en charge",
    ];
    return {
      kind: "definition",
      cleanObjectiveTitle: cleanTitle,
      allowedTopicsLabel:
        "Définition nosologique/clinique officielle exacte du cours et seuils chiffrés strictement constitutifs de cette définition",
      forbiddenTopicsList: forbidden,
      scopePromptRule:
        `CLOISONNEMENT STRICT — OBJECTIF DE DÉFINITION PURE (« ${cleanTitle} ») : ` +
        `Traite EXCLUSIVEMENT la définition médicale officielle enseignée par le professeur (et, s'ils font partie intégrante de la définition dans le cours, les seuils chiffrés ou sous-types immédiats de définition). ` +
        `INTERDICTION FORMELLE d'y ajouter : ${forbidden.join(" ; ")}.${siblingExclusionSuffix}`,
      editorialStyleRule:
        "Rédige la définition en un paragraphe académique limpide et complet de 2 à 4 phrases bien construites (avec les termes pivots et seuils définitionnels en **gras**). N'ajoute de courtes puces complètes (2 à 3 maximum) que si la définition officielle du cours subdivise immédiatement l'entité en degrés/seuils de définition (ex. sévère / modéré / mineur). N'ajoute aucun encadré d'épidémiologie, de pronostic ou de piège thérapeutique hors définition.",
      recommendedWordRange: { min: 45, max: 115 },
    };
  }

  // 2. ÉPIDÉMIOLOGIE / INTÉRÊT
  if ((mentionsEpidemio || mentionsInterest) && !mentionsClinic && !mentionsTreatment && !mentionsParaclinic) {
    const forbidden = [
      "bilan paraclinique détaillé",
      "diagnostics différentiels",
      "conduite à tenir thérapeutique et posologies",
    ];
    return {
      kind: "epidemiology_interest",
      cleanObjectiveTitle: cleanTitle,
      allowedTopicsLabel: "Données épidémiologiques, terrain, fréquence et/ou intérêt explicitement visés par l'intitulé",
      forbiddenTopicsList: forbidden,
      scopePromptRule:
        `CLOISONNEMENT STRICT (« ${cleanTitle} ») : Traite uniquement les données épidémiologiques, facteurs de terrain ou éléments d'intérêt demandés par cet objectif. Interdiction de déborder sur : ${forbidden.join(" ; ")}.${siblingExclusionSuffix}`,
      editorialStyleRule:
        "Ouvre par 2 phrases complètes synthétisant le profil épidémiologique ou l'enjeu majeur du cours, suivies si nécessaire de puces complètes regroupant les chiffres et facteurs clés en **gras**.",
      recommendedWordRange: { min: 60, max: 160 },
    };
  }

  // 3. PHYSIOPATHOLOGIE / MÉCANISMES
  if (mentionsPhysiopath && !mentionsTreatment && !mentionsDiagDiff) {
    const forbidden = [
      "intérêt administratif ou historique",
      "protocole thérapeutique, posologies et chirurgie",
      !mentionsClinic ? "sémiologie clinique détaillée et formes cliniques" : "",
      !mentionsParaclinic ? "bilan paraclinique d'extension ou de confirmation" : "",
    ].filter(Boolean);
    return {
      kind: "pathophysiology_mechanism",
      cleanObjectiveTitle: cleanTitle,
      allowedTopicsLabel: "Mécanismes physiopathologiques, bases anatomo-biologiques et séquence causale du cours",
      forbiddenTopicsList: forbidden,
      scopePromptRule:
        `CLOISONNEMENT STRICT — MÉCANISMES & PHYSIOPATHOLOGIE (« ${cleanTitle} ») : Expose uniquement les bases physiologiques/anatomiques et l'enchaînement causal expliquant la pathologie dans le cours. Interdiction de déborder sur : ${forbidden.join(" ; ")}.${siblingExclusionSuffix}`,
      editorialStyleRule:
        "Commence par un paragraphe fluide de 2 à 3 phrases expliquant le mécanisme directeur, puis détaille les étapes causales en propositions complètes et structurées (« - **Étape / Mécanisme :** phrase explicative complète. »).",
      recommendedWordRange: { min: 90, max: 240 },
    };
  }

  // 4. THÉRAPEUTIQUE / PRISE EN CHARGE
  if (mentionsTreatment) {
    const forbidden = [
      "répétition de la définition initiale ou de l'épidémiologie générale",
      "physiopathologie fondamentale déjà traitée en amont",
      !mentionsDiagPos && !mentionsParaclinic ? "démarche diagnostique initiale détaillée" : "",
    ].filter(Boolean);
    return {
      kind: "therapeutics_management",
      cleanObjectiveTitle: cleanTitle,
      allowedTopicsLabel: "Buts, moyens thérapeutiques, posologies/gestes, indications graduées, contre-indications et surveillance",
      forbiddenTopicsList: forbidden,
      scopePromptRule:
        `CLOISONNEMENT STRICT — THÉRAPEUTIQUE & PRISE EN CHARGE (« ${cleanTitle} ») : Couvre exclusivement la stratégie thérapeutique demandée (buts, moyens médicamenteux/physiques/chirurgicaux avec doses exactes du cours, indications, contre-indications et surveillance). Interdiction de répéter : ${forbidden.join(" ; ")}.${siblingExclusionSuffix}`,
      editorialStyleRule:
        "Présente les objectifs thérapeutiques en 1 à 2 phrases complètes, puis structure clairement les moyens et les indications en phrases complètes ou en tableau décisionnel Markdown (« | Situation / Stade | Traitement de référence & Posologie | Surveillance / Contre-indications | »).",
      recommendedWordRange: { min: 110, max: 300 },
    };
  }

  // 5. DIAGNOSTIC (POSITIF / DIFFÉRENTIEL / ÉTIOLOGIQUE)
  if (mentionsDiagPos || mentionsDiagDiff || mentionsEtiology) {
    const forbidden = [
      "intérêt général ou historique",
      "traitement curatif, posologies et indications opératoires",
      !mentionsDiagDiff ? "diagnostics différentiels (s'ils font l'objet d'un autre objectif)" : "",
      !mentionsEtiology ? "catalogue étiologique (s'il fait l'objet d'un autre objectif)" : "",
    ].filter(Boolean);
    return {
      kind: "diagnosis_differential_etiology",
      cleanObjectiveTitle: cleanTitle,
      allowedTopicsLabel: "Démarche et critères diagnostiques (positifs, différentiels et/ou étiologiques selon l'intitulé exact)",
      forbiddenTopicsList: forbidden,
      scopePromptRule:
        `CLOISONNEMENT STRICT — DIAGNOSTIC (« ${cleanTitle} ») : Traite uniquement le volet diagnostique explicitement demandé par cet intitulé. Interdiction de déborder sur : ${forbidden.join(" ; ")}.${siblingExclusionSuffix}`,
      editorialStyleRule:
        "Expose la logique diagnostique en un court paragraphe rédigé de 2 à 3 phrases complètes, puis structure les arguments ou étiologies en points rédigés complets et utilise un tableau comparatif Markdown GFM dès qu'il s'agit de départager des diagnostics différentiels ou des profils étiologiques.",
      recommendedWordRange: { min: 100, max: 280 },
    };
  }

  // 6. PARACLINIQUE / INTERPRÉTATION D'EXAMENS
  if (mentionsParaclinic && !mentionsClinic) {
    const forbidden = [
      "épidémiologie et intérêt introductif",
      "traitement, molécules et chirurgie",
      "sémiologie clinique d'interrogatoire hors contexte d'interprétation",
    ];
    return {
      kind: "paraclinical_workup",
      cleanObjectiveTitle: cleanTitle,
      allowedTopicsLabel: "Hiérarchie, sémiologie paraclinique, seuils chiffrés et interprétation des examens complémentaires visés",
      forbiddenTopicsList: forbidden,
      scopePromptRule:
        `CLOISONNEMENT STRICT — PARACLINIQUE (« ${cleanTitle} ») : Concentre-toi exclusivement sur la hiérarchie des examens (orientation vs confirmation), leur lecture méthodique et les valeurs seuils du cours. Interdiction de déborder sur : ${forbidden.join(" ; ")}.${siblingExclusionSuffix}`,
      editorialStyleRule:
        "Ouvre par un paragraphe expliquant la stratégie d'exploration, puis détaille chaque examen clé en phrases complètes avec tous les seuils chiffrés en **gras** (ou en tableau comparatif des profils biologiques/radiologiques).",
      recommendedWordRange: { min: 95, max: 260 },
    };
  }

  // 7. CLINIQUE / SÉMIOLOGIE
  if (mentionsClinic) {
    const forbidden = [
      "intérêt général ou historique",
      "protocole thérapeutique, posologies et indications chirurgicales",
      !mentionsParaclinic ? "bilan paraclinique détaillé réservé aux objectifs suivants" : "",
    ].filter(Boolean);
    return {
      kind: "clinical_semiology",
      cleanObjectiveTitle: cleanTitle,
      allowedTopicsLabel: "Circonstances de découverte, signes fonctionnels, généraux, physiques et formes cliniques visés par l'objectif",
      forbiddenTopicsList: forbidden,
      scopePromptRule:
        `CLOISONNEMENT STRICT — CLINIQUE & SÉMIOLOGIE (« ${cleanTitle} ») : Décris uniquement les éléments sémiologiques et tableaux cliniques demandés par cet objectif (type de description et/ou formes cliniques selon l'intitulé). Interdiction de déborder sur : ${forbidden.join(" ; ")}.${siblingExclusionSuffix}`,
      editorialStyleRule:
        "Rédige un paragraphe d'ouverture décrivant la présentation clinique typique en phrases complètes, puis organise les signes fonctionnels, généraux et physiques en points rédigés fluides et complets.",
      recommendedWordRange: { min: 100, max: 270 },
    };
  }

  // 8. PRONOSTIC / CLASSIFICATIONS / COMPLICATIONS
  if (mentionsPrognosis) {
    const forbidden = [
      "définition introductive ou historique",
      "détail des protocoles thérapeutiques et posologies",
    ];
    return {
      kind: "prognosis_complications_classification",
      cleanObjectiveTitle: cleanTitle,
      allowedTopicsLabel: "Classifications, stades, modalités évolutives, facteurs pronostiques ou complications demandés",
      forbiddenTopicsList: forbidden,
      scopePromptRule:
        `CLOISONNEMENT STRICT — CLASSIFICATIONS, ÉVOLUTION & COMPLICATIONS (« ${cleanTitle} ») : Traite exclusivement les classifications, facteurs pronostiques ou complications visés par cet intitulé. Interdiction de déborder sur : ${forbidden.join(" ; ")}.${siblingExclusionSuffix}`,
      editorialStyleRule:
        "Présente le principe pronostique ou classificatoire en 2 phrases complètes, puis expose les stades en tableau Markdown GFM ou les complications (précoces vs tardives) en points rédigés complets.",
      recommendedWordRange: { min: 90, max: 250 },
    };
  }

  // 9. ÉNUMÉRATION STRICTE (CITER / ÉNUMÉRER / LISTER)
  if (startsWithEnumerate) {
    const forbidden = [
      "développements hors de la liste demandée",
      "épidémiologie générale, pronostic ou traitement non demandés par l'intitulé",
    ];
    return {
      kind: "enumeration_citer",
      cleanObjectiveTitle: cleanTitle,
      allowedTopicsLabel: `Énumération exacte et structurée répondant strictement à « ${cleanTitle} »`,
      forbiddenTopicsList: forbidden,
      scopePromptRule:
        `CLOISONNEMENT STRICT — ÉNUMÉRATION CIBLÉE (« ${cleanTitle} ») : Énumère de façon complète et structurée UNIQUEMENT les éléments demandés par cet intitulé, sans digression sur d'autres chapitres du cours.${siblingExclusionSuffix}`,
      editorialStyleRule:
        "Introduis l'énumération par une phrase complète de cadrage, puis présente chaque élément du cours sous forme d'une puce claire et grammaticalement complète avec les repères clés en **gras**.",
      recommendedWordRange: { min: 60, max: 180 },
    };
  }

  // 10. CAS GÉNÉRAL (PÉRIMÈTRE VERROUILLÉ SUR L'INTITULÉ)
  const genericForbidden = [
    "mentions administratives, intérêt général non demandé ou historique",
    "chapitres appartenant aux autres objectifs du cours",
  ];
  return {
    kind: "general",
    cleanObjectiveTitle: cleanTitle,
    allowedTopicsLabel: `Réponse stricte, complète et exclusive à l'intitulé « ${cleanTitle} »`,
    forbiddenTopicsList: genericForbidden,
    scopePromptRule:
      `CLOISONNEMENT STRICT (« ${cleanTitle} ») : Réponds exclusivement à la question posée par cet objectif à partir du cours, sans ajouter d'introduction hors-sujet (intérêt, épidémiologie générale, pronostic ou traitement si l'intitulé ne les demande pas).${siblingExclusionSuffix}`,
    editorialStyleRule:
      "Ouvre par un paragraphe rédigé de 2 à 3 phrases complètes synthétisant la réponse, suivi de points structurés en phrases complètes et d'un tableau Markdown si des entités sont comparées.",
    recommendedWordRange: { min: 80, max: 240 },
  };
}

/**
 * Construit le contrat complet de cloisonnement objectif par objectif
 * pour les appels globaux (Mode 1 V3, Mode 2 Argon, Tandem Gemini/Sonnet).
 */
export function buildObjectiveCompartmentalizationMatrix(objectives: string[]): string {
  if (!Array.isArray(objectives) || objectives.length === 0) return "";
  const lines: string[] = [
    "### LOI D'ÉTANCHÉITÉ ABSOLUE ENTRE OBJECTIFS (ZÉRO DÉBORDEMENT HORS-PÉRIMÈTRE) :",
    "- Chaque section `## Objectif N : ...` DOIT répondre EXCLUSIVEMENT à son propre intitulé.",
    "- RÈGLE CRITIQUE SUR LES DÉFINITIONS : lorsqu'un objectif demande de « Définir X » (sans mentionner l'intérêt, l'épidémiologie, le diagnostic ou le pronostic dans son titre), tu ne rédiges QUE la définition nosologique/clinique officielle et ses seuils définitionnels — JAMAIS l'intérêt, JAMAIS l'épidémiologie, JAMAIS le diagnostic positif/différentiel, JAMAIS le pronostic, JAMAIS le traitement !",
    "- Les sections introductives du polycopié non demandées par un objectif (Intérêt, Historique, Préambule administratif, Conclusion) sont STRICTEMENT EXCLUES.",
    "",
    "CONTRAT DE PÉRIMÈTRE PAR OBJECTIF :",
  ];

  objectives.forEach((obj, idx) => {
    const spec = classifyObjectiveScope(obj, objectives, idx);
    lines.push(
      `${idx + 1}. **Objectif ${idx + 1} (« ${spec.cleanObjectiveTitle} »)** :`,
      `   - Autorisé : ${spec.allowedTopicsLabel}.`,
      `   - Interdit dans cet objectif : ${spec.forbiddenTopicsList.slice(0, 4).join(" ; ")}.`,
      `   - Style : ${spec.editorialStyleRule}`
    );
  });

  return lines.join("\n");
}

/**
 * Supprime les marqueurs bruts de pages / diapositives d'un texte source ou généré.
 */
export function stripSlideAndPageMarkers(input: string): string {
  if (!input) return "";
  return input
    // Marqueurs --- PAGE 5 --- / --- Diapositive 12 --- (seuls ou inline)
    .replace(/(?:^|\n)\s*-{2,}\s*(?:page|diapositive|diapo|slide)s?\s*\d+(?:\s*(?:\/|sur|-)\s*\d+)?\s*-{2,}\s*(?=\n|$)/gi, "\n\n")
    .replace(/-{2,}\s*(?:page|diapositive|diapo|slide)s?\s*\d+(?:\s*(?:\/|sur|-)\s*\d+)?\s*-{2,}/gi, " ")
    // Titres Markdown accidentels ### PAGE 5 / ## Diapositive 3
    .replace(/^\s*#{1,6}\s*(?:page|diapositive|diapo|slide)s?\s*\d+(?:\s*(?:\/|sur|-)\s*\d+)?\s*[:.\-–—]?\s*$/gim, "")
    // Lignes isolées "Page 5", "PAGE 12 / 45", "Diapositive 4"
    .replace(/^\s*(?:page|diapositive|diapo|slide)\s*\d+(?:\s*(?:\/|sur)\s*\d+)?\s*$/gim, "")
    // Mentions parasites entre crochets [Page 5], [Diapo 12]
    .replace(/\[\s*(?:page|diapositive|diapo|slide)s?\s*\d+(?:\s*[-–,]\s*\d+)*\s*\]/gi, "");
}

/**
 * Extrait intelligemment les seules pages/diapositives du cours pertinentes pour un objectif donné,
 * en éliminant la page de garde, la diapo des objectifs/plan/conclusion, tous les marqueurs "PAGE N",
 * et (pour un objectif de définition pure) les diapositives d'épidémiologie/intérêt/pronostic/traitement.
 */
export function extractTargetedSlidesForObjective(params: {
  courseText: string;
  objectiveTitle: string;
  objectiveIndex: number;
  totalObjectives: number;
  allObjectives: string[];
  maxChars?: number;
}): string {
  const {
    courseText,
    objectiveTitle,
    objectiveIndex,
    totalObjectives,
    allObjectives,
    maxChars = 24000,
  } = params;

  if (!courseText || !courseText.trim()) return "";

  const scope = classifyObjectiveScope(objectiveTitle, allObjectives, objectiveIndex);
  const splitRegex = /---\s*(?:Diapositive|Diapo|Page|Slide)s?\s*\d+(?:\s*(?:\/|sur|-)\s*\d+)?\s*---/gi;

  const rawChunks = splitRegex.test(courseText)
    ? courseText.split(/---\s*(?:Diapositive|Diapo|Page|Slide)s?\s*\d+(?:\s*(?:\/|sur|-)\s*\d+)?\s*---/gi)
    : courseText.split(/\n(?=#{1,3}\s+)|\n{2,}/);

  const nonEmptyChunks = rawChunks
    .map((c) => stripSlideAndPageMarkers(c).trim())
    .filter((c) => c.length >= 25);

  if (nonEmptyChunks.length === 0) {
    return stripSlideAndPageMarkers(courseText).slice(0, maxChars).trim();
  }

  const stopWords = new Set([
    "definir",
    "definition",
    "decrire",
    "expliquer",
    "citer",
    "enumerer",
    "lister",
    "enoncer",
    "identifier",
    "interpreter",
    "preciser",
    "connaitre",
    "objectif",
    "cours",
    "dans",
    "pour",
    "avec",
    "sans",
    "chez",
  ]);

  const targetKeywords = (
    normalizeForMatch(scope.cleanObjectiveTitle).match(/[a-z0-9]{4,}/g) || []
  ).filter((w) => !stopWords.has(w));

  const scored = nonEmptyChunks
    .map((chunk, idx) => {
      const firstLines = chunk.split(/\r?\n/).slice(0, 3).join(" ");
      const normFirst = normalizeForMatch(firstLines);
      const normBody = normalizeForMatch(chunk);

      // Exclure page de garde, objectifs, plan, conclusion, remerciements
      const isCover =
        idx === 0 &&
        nonEmptyChunks.length > 2 &&
        chunk.split(/\r?\n/).length <= 10 &&
        /\b(universit|facult|fmpo|ucad|professeur|pr\.?\s+|dr\.?\s+|annee\s+universitaire)\b/i.test(normBody);
      const isMeta =
        /^(?:objectifs?(?:\s+pedagogiques?|\s+specifiques?|\s+du\s+cours)?|plan(?:\s+du\s+cours)?|sommaire|conclusion|bibliographie|references|merci)\b/.test(
          normFirst.trim()
        ) || /\bau\s+terme\s+de\s+ce\s+cours\b|\bl['’]?etudiant\s+doit\s+etre\s+capable\b/.test(normFirst);

      if (isCover || isMeta) {
        return { chunk, idx, score: -100 };
      }

      let score = 0;

      // Correspondance lexicale avec l'objectif
      for (const kw of targetKeywords) {
        if (normFirst.includes(kw)) score += 5;
        else if (normBody.includes(kw)) score += 2;
      }

      // Bonus/malus taxonomiques selon la nature stricte de l'objectif
      if (scope.kind === "definition") {
        if (/\b(definition|se\s+definit|est\s+une?\s+|designe|caracterisee?\s+par)\b/.test(normBody)) {
          score += 9;
        }
        if (/^(?:i\.?\s*[-.)]?\s*)?definition\b/.test(normFirst)) {
          score += 12;
        }
        // Pénaliser fortement les diapos purement dédiées à Intérêt, Épidémiologie, Pronostic, Traitement
        if (
          /^(?:[ivx0-9]+\.?\s*[-.)]?\s*)?(?:interet|epidemiologie|historique|diagnostic\s+differentiel|pronostic|evolution|complications?|traitement|prise\s+en\s+charge)\b/.test(
            normFirst
          ) &&
          !/\bdefinition\b/.test(normFirst)
        ) {
          score -= 14;
        }
      } else if (scope.kind === "therapeutics_management") {
        if (/\b(traitement|prise\s+en\s+charge|buts?|moyens?|indications?|posolog|mg\/kg|mg\/j|chirurg)\b/.test(normBody)) {
          score += 8;
        }
      } else if (scope.kind === "clinical_semiology") {
        if (/\b(clinique|signes?|cdd|circonstances?\s+de\s+decouverte|interrogatoire|examen\s+physique|formes?\s+cliniques?)\b/.test(normBody)) {
          score += 7;
        }
      } else if (scope.kind === "paraclinical_workup") {
        if (/\b(paraclinique|biologi|hemogramme|radiolog|imagerie|scanner|irm|echograph|bilan)\b/.test(normBody)) {
          score += 7;
        }
      } else if (scope.kind === "pathophysiology_mechanism") {
        if (/\b(physiopatholog|mecanisme|pathogen|cascade|rappel\s+physiolog|rappel\s+anatom)\b/.test(normBody)) {
          score += 8;
        }
      }

      // Proximité positionnelle attendue dans le cours
      const expectedRatio = objectiveIndex / Math.max(1, totalObjectives);
      const slideRatio = idx / Math.max(1, nonEmptyChunks.length);
      const distance = Math.abs(slideRatio - expectedRatio);
      if (distance <= 0.22) score += 2.5;

      return { chunk, idx, score };
    })
    .filter((item) => item.score > -50);

  if (scored.length === 0) {
    return nonEmptyChunks.join("\n\n").slice(0, maxChars).trim();
  }

  const maxChunks = scope.kind === "definition" ? 4 : 10;
  const sorted = [...scored].sort((a, b) => b.score - a.score || a.idx - b.idx);
  const chosen = sorted
    .filter((item, i) => i === 0 || item.score > 0)
    .slice(0, maxChunks)
    .sort((a, b) => a.idx - b.idx);

  let assembled = "";
  for (const c of chosen) {
    const candidate = assembled ? `${assembled}\n\n${c.chunk}` : c.chunk;
    if (candidate.length > maxChars && assembled.length >= 600) break;
    assembled = candidate.slice(0, maxChars);
  }

  return assembled.trim();
}

/**
 * Répare proprement les paires de gras `**...**` sur une ligne donnée :
 * - Supprime les espaces internes collés aux délimiteurs (`** terme **` -> `**terme**`)
 * - Supprime les `****` vides
 * - Supprime tout `**` orphelin non apparié en fin ou milieu de ligne
 * - Supprime les `*` isolés orphelins qui ne sont ni une puce de début de ligne, ni une formule LaTeX.
 */
export function repairInlineAsterisksOnLine(line: string): string {
  if (!line || !line.includes("*")) return line;
  // Préserver les lignes de code
  if (/^\s*```/.test(line)) return line;

  // Normaliser une puce Markdown de début de ligne `* texte` en `- texte` pour ne pas la confondre avec un astérisque orphelin
  let working = line.replace(/^(\s*)\*(\s+\S)/, "$1-$2");

  // Convertir ***texte*** en **texte**
  working = working.replace(/\*{3,}([^*\n]+?)\*{3,}/g, "**$1**");
  // Supprimer les séquences vides ****
  working = working.replace(/\*{4,}/g, "");

  // Appariement gauche -> droite des jetons `**`
  const parts = working.split("**");
  if (parts.length > 1) {
    const pairCount = Math.floor((parts.length - 1) / 2);
    let rebuilt = "";
    for (let p = 0; p < pairCount; p++) {
      const before = parts[p * 2];
      const insideRaw = parts[p * 2 + 1];
      const leadSpace = /^\s+/.exec(insideRaw)?.[0] ?? "";
      const trailSpace = /\s+$/.exec(insideRaw)?.[0] ?? "";
      const insideTrimmed = insideRaw.trim();
      if (!insideTrimmed) {
        rebuilt += before + leadSpace + trailSpace;
      } else {
        rebuilt += `${before}${leadSpace}**${insideTrimmed}**${trailSpace}`;
      }
    }
    const lastIdx = pairCount * 2;
    // Si nombre impair de `**` (ex: 1 ou 3), parts.length est pair et il reste un segment final après un `**` orphelin :
    // on colle simplement les segments restants SANS le `**` orphelin !
    for (let rem = lastIdx; rem < parts.length; rem++) {
      rebuilt += parts[rem];
    }
    working = rebuilt;
  }

  // Vérifier les astérisques simples `*` restants hors paires `**...**` et hors `$...$`
  // Remplacer ` * ` entre chiffres par ` × ` (typographie médicale propre)
  working = working.replace(/(\d)\s*\*\s*(\d)/g, "$1 × $2");

  // Compter les `*` simples non adjacents à un autre `*`
  const singleStarIndices: number[] = [];
  let inMath = false;
  for (let i = 0; i < working.length; i++) {
    const ch = working[i];
    if (ch === "$" && working[i - 1] !== "\\") {
      inMath = !inMath;
      continue;
    }
    if (inMath) continue;
    if (ch === "*" && working[i - 1] !== "*" && working[i + 1] !== "*") {
      singleStarIndices.push(i);
    }
  }

  if (singleStarIndices.length % 2 === 1) {
    // Retirer le dernier `*` simple orphelin non apparié
    const orphanPos = singleStarIndices[singleStarIndices.length - 1];
    working = working.slice(0, orphanPos) + working.slice(orphanPos + 1);
  }

  return working;
}

/**
 * Assainisseur éditorial universel pour toutes les synthèses DawJang
 * (à la génération, à la lecture des synthèses existantes et après édition).
 */
export function sanitizeSummaryMarkdown(rawMarkdown: string): string {
  if (!rawMarkdown || typeof rawMarkdown !== "string") return "";

  let md = rawMarkdown
    .replace(/\r\n/g, "\n")
    // Retirer les blocs ```markdown englobants
    .replace(/^\s*```(?:markdown|md|html|text)?\s*\n?/i, "")
    .replace(/\n?\s*```\s*$/i, "")
    // Supprimer les métadonnées internes et balises techniques
    .replace(/^@SYNTHESE_META_[A-Z_]+:.*$/gm, "")
    .replace(/\[SUB\]\s*/gi, "  - ")
    // Supprimer les préambules conversationnels d'IA
    .replace(
      /^(?:Voici|Bien\s+sûr|Absolument|Certainement|En\s+tant\s+que\s+Professeur)[^\n]*:\s*\n+/i,
      ""
    );

  // 1. Éradiquer TOUS les marqueurs "Page 5" / "--- PAGE 5 ---" / "Diapositive 12" AVANT toute conversion de `-- Titre --`
  md = stripSlideAndPageMarkers(md);

  // 2. Normaliser les bannières Argon `=== TITRE ===` en titres `## TITRE`
  md = md.replace(/^\s*===\s*(.+?)\s*===\s*$/gm, "## $1");

  // 3. Supprimer les lignes de séparation horizontales `---`, `***`, `___`, `--` ("tirets surmontés de tirets")
  md = md.replace(/^\s*(?:-{2,}|\*{3,}|_{3,}|—{2,}|–{2,})\s*$/gm, "");

  // 4. Convertir `-- Sous-titre --` légitimes (uniquement s'il ne s'agit ni d'une page, ni d'une ligne de tableau GFM)
  md = md.replace(/^--+\s*([^-\n|][^\n|]{1,110}?)\s*--+$/gm, (_, heading: string) => {
    const trimmed = heading.trim();
    if (/^(?:page|diapositive|diapo|slide)\s*\d+$/i.test(trimmed)) return "";
    return `### ${trimmed}`;
  });

  // 5. Nettoyage ligne par ligne : puces doublées, astérisques orphelins, tirets parasites
  const rawLines = md.split("\n");
  const cleanedLines: string[] = [];

  for (let i = 0; i < rawLines.length; i++) {
    let line = rawLines[i];

    // Ignorer une ligne résiduelle de tirets seuls
    if (/^\s*[-–—]{2,}\s*$/.test(line)) continue;

    // Corriger les puces doublées : `- - texte`, `• - texte`, `- • texte`, `• • texte`
    line = line
      .replace(/^(\s*)(?:[-•◦▪►]\s+){2,}/, "$1- ")
      .replace(/^(\s*)[•▪►●]\s+/, "$1- ")
      .replace(/^(\s*)◦\s+/, "$1  - ");

    // Réparer les astérisques cassés ou orphelins sur la ligne (y compris dans les lignes de texte ou listes)
    if (!/^\s*\|\s*[:\-| ]+\|\s*$/.test(line)) {
      line = repairInlineAsterisksOnLine(line);
    }

    // Supprimer les puces vides (`- `, `* `, `• `)
    if (/^\s*[-*•◦]\s*$/.test(line)) continue;

    cleanedLines.push(line);
  }

  // 6. Réassembler les fragments hachés (lignes courtes consécutives sans ponctuation ni structure Markdown)
  const stitchedLines: string[] = [];
  const isStructuralLine = (l: string): boolean => {
    const t = l.trim();
    if (!t) return true;
    return (
      /^#{1,6}\s/.test(t) ||
      /^(?:[-*•◦✓→]|⚠️)\s/.test(t) ||
      /^\d+[.)]\s/.test(t) ||
      /^\|/.test(t) ||
      /^>/.test(t) ||
      /^★/.test(t) ||
      /^\[.*\]$/.test(t) ||
      /^\$\$/.test(t)
    );
  };

  for (let i = 0; i < cleanedLines.length; i++) {
    const current = cleanedLines[i];
    const trimmed = current.trim();

    if (!trimmed) {
      stitchedLines.push("");
      continue;
    }

    const prev = stitchedLines.length > 0 ? stitchedLines[stitchedLines.length - 1] : "";
    const prevTrimmed = prev.trim();

    // Si la ligne précédente ET la ligne courante sont de simples lignes de texte (ni titre, ni liste, ni tableau)
    // et que la ligne précédente ne se termine PAS par une ponctuation finale (., !, ?, :, ;, »),
    // on les soude proprement en une seule phrase fluide au lieu de couper le texte à la ligne !
    if (
      prevTrimmed &&
      !isStructuralLine(prev) &&
      !isStructuralLine(current) &&
      !/[.!?:;»”)\]]$/.test(prevTrimmed)
    ) {
      stitchedLines[stitchedLines.length - 1] = `${prevTrimmed} ${trimmed}`.replace(/\s+/g, " ");
    } else {
      stitchedLines.push(current);
    }
  }

  return stitchedLines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
