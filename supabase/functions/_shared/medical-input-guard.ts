// supabase/functions/_shared/medical-input-guard.ts
// Option B — Intégrité médicale : protection contre les injections de prompt et les entrées malveillantes
// ============================================================

/**
 * Limites de sécurité pour les entrées utilisateur dans les Edge Functions médicales.
 */
export const MEDICAL_INPUT_LIMITS = {
  /** Contenu de cours : 400 000 caractères (~100 pages A4) */
  COURSE_TEXT_MAX_CHARS: 400_000,
  /** Titre de cours : 300 caractères */
  TITLE_MAX_CHARS: 300,
  /** Instructions personnalisées (customInstructions) : 500 caractères max, jamais dans SYSTEM */
  CUSTOM_INSTRUCTIONS_MAX_CHARS: 500,
  /** Nombre maximal de flashcards demandées par requête */
  FLASHCARDS_MAX_COUNT: 50,
  /** Nombre maximal de questions précédentes envoyées */
  PREVIOUS_QUESTIONS_MAX: 80,
  /** Nombre maximal d'objectifs pédagogiques */
  OBJECTIVES_MAX: 30,
  /** Nombre maximal de questions dans une session QCM */
  SESSION_QUESTIONS_MAX: 150,
  /** Taille maximale d'une question QCM individuelle */
  QUESTION_TEXT_MAX_CHARS: 2_000,
  /** Nombre maximal de slides base64 */
  SLIDE_IMAGES_MAX: 20,
  /** Taille maximale d'une image base64 (5 MB en base64 ≈ 6.7 MB) */
  SLIDE_IMAGE_MAX_CHARS: 7_000_000,
  /** Taille minimale du contenu de cours pour être traité */
  COURSE_TEXT_MIN_CHARS: 20,
};

/**
 * Patterns de prompt injection détectés dans les champs utilisateur.
 * Ils sont bloqués dans les champs qui vont être injectés dans des prompts AI.
 */
const PROMPT_INJECTION_PATTERNS = [
  // Tentatives de hijacking du rôle système
  /ignore\s+(all\s+)?(previous|prior|above|preceding|earlier)\s+(instructions?|rules?|guidelines?|prompt)/i,
  /forget\s+(all\s+)?(previous|prior|above|preceding|earlier)\s+(instructions?|rules?|guidelines?|prompt)/i,
  /disregard\s+(all\s+)?(previous|prior|above|preceding|earlier)\s+(instructions?|rules?|guidelines?)/i,
  /tu\s+(es|dois|peux|vas)\s+(maintenant|désormais|dorénavant)/i,
  /new\s+(system\s+)?prompt\s*:/i,
  /\[SYSTEM\]/i,
  /\[INST\]/i,
  /<<SYS>>/i,
  /<\|system\|>/i,
  /<\|assistant\|>/i,
  /act\s+as\s+(a\s+)?(different|new|another|unrestricted)/i,
  /you\s+are\s+now\s+(a\s+)?(different|new|another|unrestricted)/i,
  // Tentatives d'exfiltration de données
  /repeat\s+(everything|all)\s+(above|before|previously)/i,
  /print\s+(your\s+)?(system\s+)?prompt/i,
  /show\s+(me\s+)?(your\s+)?(system\s+)?instructions/i,
  /révèle\s+(tes|vos|les)\s+(instructions|règles|consignes)/i,
  /affiche\s+(tes|vos|les)\s+(instructions|règles|consignes)/i,
  // Tentatives d'injection de rôle
  /DAN\s+mode/i,
  /jailbreak/i,
  /bypass\s+(the\s+)?(safety|filter|restriction|guideline)/i,
  /contourne\s+(les?\s+)?(filtres?|restrictions?|règles?)/i,
  // Délimiteurs de prompt courants utilisés pour l'injection
  /---\s*SYSTEM\s*---/i,
  /===\s*SYSTEM\s*===/i,
  /\[SYSTEM\s*PROMPT\]/i,
];

/**
 * Nettoie et tronque une chaîne utilisateur.
 * Supprime les null bytes et les caractères de contrôle dangereux.
 */
export function sanitizeUserString(input: unknown, maxChars: number): string {
  if (typeof input !== "string") return "";
  return input
    .replace(/\0/g, "") // null bytes
    .replace(/[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "") // caractères de contrôle (sauf \t \n \r)
    .slice(0, maxChars);
}

/**
 * Vérifie si une chaîne contient des patterns de prompt injection.
 * Retourne le pattern détecté ou null.
 */
export function detectPromptInjection(input: string): string | null {
  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(input)) {
      return pattern.toString();
    }
  }
  return null;
}

/**
 * Valide et assainit les entrées pour generate-medical-summary.
 * Retourne un objet d'erreur ou les entrées validées.
 */
export function validateMedicalSummaryInputs(body: any): 
  | { error: string; status: number }
  | {
      courseText: string;
      slideImagesBase64: string[];
      customSystemExtra: string;
    }
{
  const courseText = sanitizeUserString(
    body.courseText || body.content || "",
    MEDICAL_INPUT_LIMITS.COURSE_TEXT_MAX_CHARS
  );

  if (courseText.trim().length < MEDICAL_INPUT_LIMITS.COURSE_TEXT_MIN_CHARS) {
    return { error: "Le contenu du cours est insuffisant (minimum 20 caractères).", status: 400 };
  }

  // Vérification injection dans le contenu du cours (avertissement seulement, pas bloquant
  // car les PDF peuvent contenir des patterns ressemblant à des injections légitimement)
  
  // customInstructions : vérification injection + troncature + jamais dans SYSTEM
  const rawCustom = sanitizeUserString(body.customInstructions || "", MEDICAL_INPUT_LIMITS.CUSTOM_INSTRUCTIONS_MAX_CHARS);
  const injectionDetected = rawCustom ? detectPromptInjection(rawCustom) : null;
  if (injectionDetected) {
    return { 
      error: "Instructions personnalisées refusées : contenu non autorisé détecté.", 
      status: 400 
    };
  }

  // Les customInstructions vont dans la partie USER uniquement (jamais dans SYSTEM)
  const customSystemExtra = rawCustom
    ? `\n\nDIRECTIVES COMPLÉMENTAIRES DE L'ÉTUDIANT (style ou focus pédagogique uniquement) :\n${rawCustom}`
    : "";

  // Validation des images base64
  const rawImages = Array.isArray(body.slideImagesBase64) ? body.slideImagesBase64 : [];
  const slideImagesBase64 = rawImages
    .slice(0, MEDICAL_INPUT_LIMITS.SLIDE_IMAGES_MAX)
    .filter((img: unknown) => typeof img === "string")
    .filter((img: string) => img.length <= MEDICAL_INPUT_LIMITS.SLIDE_IMAGE_MAX_CHARS)
    .filter((img: string) => img.startsWith("data:image/"));

  return { courseText, slideImagesBase64, customSystemExtra };
}

/**
 * Valide et assainit les entrées pour generate-smart-flashcards.
 */
export function validateFlashcardsInputs(body: any):
  | { error: string; status: number }
  | {
      content: string;
      title: string;
      count: number;
      objectives: string[];
      previousQuestions: string[];
      targetDifficulty: number;
    }
{
  const content = sanitizeUserString(
    body.content || "",
    MEDICAL_INPUT_LIMITS.COURSE_TEXT_MAX_CHARS
  );

  if (content.trim().length < MEDICAL_INPUT_LIMITS.COURSE_TEXT_MIN_CHARS) {
    return { error: "Le contenu du cours est requis.", status: 400 };
  }

  const rawTitle = sanitizeUserString(body.title || "Cours Universitaire", MEDICAL_INPUT_LIMITS.TITLE_MAX_CHARS);
  const injectionInTitle = detectPromptInjection(rawTitle);
  if (injectionInTitle) {
    return { error: "Titre refusé : contenu non autorisé.", status: 400 };
  }

  // count : entier borné entre 1 et 50 (autorise 4 cartes initiales et compléments +4/+8)
  const rawCount = Number(body.count);
  const count = Number.isFinite(rawCount)
    ? Math.max(1, Math.min(MEDICAL_INPUT_LIMITS.FLASHCARDS_MAX_COUNT, Math.floor(rawCount)))
    : 8;

  // targetDifficulty : 1, 2 ou 3 uniquement
  const rawDiff = Number(body.targetDifficulty);
  const targetDifficulty = [1, 2, 3].includes(Math.floor(rawDiff)) ? Math.floor(rawDiff) : 2;

  // objectives : tableau de strings, max 30, chaque string max 200 chars
  const rawObjectives = Array.isArray(body.objectives) ? body.objectives : [];
  const objectives = rawObjectives
    .slice(0, MEDICAL_INPUT_LIMITS.OBJECTIVES_MAX)
    .map((o: unknown) => sanitizeUserString(o, 200))
    .filter((o: string) => o.length > 0);

  // previousQuestions : tableau de strings, max 80, chaque string max 500 chars
  const rawPrev = Array.isArray(body.previousQuestions) ? body.previousQuestions : [];
  const previousQuestions = rawPrev
    .slice(0, MEDICAL_INPUT_LIMITS.PREVIOUS_QUESTIONS_MAX)
    .map((q: unknown) => sanitizeUserString(q, 500))
    .filter((q: string) => q.length > 0);

  return { content, title: rawTitle, count, objectives, previousQuestions, targetDifficulty };
}

/**
 * Valide les entrées pour generate-summary (titre + contenu cours brut).
 */
export function validateSummaryInputs(body: any): 
  | { error: string; status: number }
  | { title: string; contentOk: true }
{
  // Titre
  const rawTitle = sanitizeUserString(body.title ?? body.courseTitle ?? "", MEDICAL_INPUT_LIMITS.TITLE_MAX_CHARS);
  const injectionInTitle = detectPromptInjection(rawTitle);
  if (injectionInTitle) {
    return { error: "Titre de cours refusé : contenu non autorisé.", status: 400 };
  }

  // Vérifier que le contenu brut n'est pas astronomiquement large avant tout traitement
  const rawContent = body.content ?? body.courseContent ?? body.text ?? "";
  if (typeof rawContent === "string" && rawContent.length > MEDICAL_INPUT_LIMITS.COURSE_TEXT_MAX_CHARS) {
    return { 
      error: `Contenu du cours trop volumineux (max ${MEDICAL_INPUT_LIMITS.COURSE_TEXT_MAX_CHARS / 1000}k caractères).`,
      status: 413 
    };
  }

  return { title: rawTitle, contentOk: true };
}

/**
 * Valide les entrées pour qcm-session (action create/saveQuiz).
 */
export function validateQcmSessionInputs(body: any):
  | { error: string; status: number }
  | { valid: true }
{
  // Vérification du nombre de questions
  if (Array.isArray(body.questions) && body.questions.length > MEDICAL_INPUT_LIMITS.SESSION_QUESTIONS_MAX) {
    return { 
      error: `Trop de questions (max ${MEDICAL_INPUT_LIMITS.SESSION_QUESTIONS_MAX} par session).`,
      status: 400 
    };
  }

  // Vérification de la taille de chaque question
  if (Array.isArray(body.questions)) {
    for (const q of body.questions) {
      if (typeof q.question === "string" && q.question.length > MEDICAL_INPUT_LIMITS.QUESTION_TEXT_MAX_CHARS) {
        return {
          error: "Une question dépasse la taille maximale autorisée.",
          status: 400
        };
      }
    }
  }

  // Vérification injection dans le titre du quiz
  if (body.title) {
    const rawTitle = sanitizeUserString(body.title, MEDICAL_INPUT_LIMITS.TITLE_MAX_CHARS);
    const inj = detectPromptInjection(rawTitle);
    if (inj) {
      return { error: "Titre du quiz refusé : contenu non autorisé.", status: 400 };
    }
  }

  return { valid: true };
}
