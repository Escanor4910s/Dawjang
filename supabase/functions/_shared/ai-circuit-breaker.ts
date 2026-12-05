/**
 * ai-circuit-breaker.ts — Option D · Protection coûts IA
 *
 * Fournit un wrapper de fetch avec retry + backoff exponentiel pour les appels
 * aux APIs IA (Gemini, OpenAI, Anthropic). Protège contre les erreurs 429
 * (rate-limit) et 503/502 (indisponibilité temporaire).
 *
 * Usage :
 *   const res = await fetchWithCircuitBreaker(url, options);
 */

export interface CircuitBreakerOptions {
  /** Nombre max de tentatives (default: 3) */
  maxAttempts?: number;
  /** Délai initial en ms avant le 1er retry (default: 1000) */
  baseDelayMs?: number;
  /** Multiplicateur exponentiel (default: 2) */
  backoffFactor?: number;
  /** Délai max en ms entre deux tentatives (default: 15000) */
  maxDelayMs?: number;
  /** Codes HTTP considérés comme récupérables (default: [429, 500, 502, 503, 504]) */
  retriableCodes?: number[];
}

const DEFAULT_OPTIONS: Required<CircuitBreakerOptions> = {
  maxAttempts: 3,
  baseDelayMs: 1_000,
  backoffFactor: 2,
  maxDelayMs: 15_000,
  retriableCodes: [429, 500, 502, 503, 504],
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Exécute un fetch HTTP avec retry exponentiel sur les erreurs transitoires.
 *
 * @param url      URL cible
 * @param init     Options fetch standard
 * @param options  Paramètres du circuit breaker
 * @returns        La Response HTTP finale (succès ou dernier échec)
 */
export async function fetchWithCircuitBreaker(
  url: string,
  init: RequestInit,
  options: CircuitBreakerOptions = {},
): Promise<Response> {
  const cfg = { ...DEFAULT_OPTIONS, ...options };
  let lastResponse: Response | null = null;
  let delay = cfg.baseDelayMs;

  for (let attempt = 1; attempt <= cfg.maxAttempts; attempt++) {
    try {
      const response = await fetch(url, init);

      // Succès ou erreur cliente (4xx hors liste) → ne pas retry
      if (response.ok || !cfg.retriableCodes.includes(response.status)) {
        return response;
      }

      lastResponse = response;

      // Respecter le Retry-After fourni par l'API si présent
      const retryAfter = response.headers.get("Retry-After");
      if (retryAfter) {
        const retryMs = parseInt(retryAfter, 10) * 1_000;
        if (!isNaN(retryMs) && retryMs > 0) {
          delay = Math.min(retryMs, cfg.maxDelayMs);
        }
      }

      if (attempt < cfg.maxAttempts) {
        console.warn(
          `[circuit-breaker] Tentative ${attempt}/${cfg.maxAttempts} — HTTP ${response.status} — retry dans ${delay}ms`,
        );
        await sleep(delay);
        delay = Math.min(delay * cfg.backoffFactor, cfg.maxDelayMs);
      }
    } catch (networkError) {
      // Erreur réseau (DNS, timeout, etc.)
      console.error(`[circuit-breaker] Erreur réseau tentative ${attempt}/${cfg.maxAttempts}:`, networkError);

      if (attempt < cfg.maxAttempts) {
        await sleep(delay);
        delay = Math.min(delay * cfg.backoffFactor, cfg.maxDelayMs);
      } else {
        throw networkError;
      }
    }
  }

  // Renvoyer la dernière réponse HTTP (même si erreur) plutôt que de throw
  if (lastResponse) return lastResponse;

  throw new Error("[circuit-breaker] Toutes les tentatives ont échoué sans réponse HTTP.");
}

/**
 * Variante typée pour les APIs IA : lance directement une Error si toutes
 * les tentatives échouent avec un code non-2xx.
 */
export async function fetchAiWithBreaker(
  url: string,
  init: RequestInit,
  options: CircuitBreakerOptions = {},
): Promise<Response> {
  const response = await fetchWithCircuitBreaker(url, init, options);

  if (!response.ok) {
    const body = await response.text().catch(() => "(corps illisible)");
    throw new Error(
      `Erreur API IA (${response.status}): ${body.slice(0, 300)}`,
    );
  }

  return response;
}
