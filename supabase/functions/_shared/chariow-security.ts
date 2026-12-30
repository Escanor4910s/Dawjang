// supabase/functions/_shared/chariow-security.ts
// Vérification cryptographique conforme à https://chariow.dev/en/guides/pulse-security.md
// Compatible Deno (Supabase Edge Functions) ET Node/Vitest (tests unitaires).

export const CHARIOW_SIGNATURE_HEADER = "x-chariow-signature";
export const CHARIOW_DELIVERY_ID_HEADER = "x-pulse-delivery-id";
export const CHARIOW_PULSE_ID_HEADER = "x-pulse-id";
export const CHARIOW_EVENT_HEADER = "x-pulse-event";

export interface PulseSignatureVerificationResult {
  ok: boolean;
  status: 200 | 401 | 500;
  reason?: string;
}

function toUint8Array(input: Uint8Array | string): Uint8Array {
  if (typeof input === "string") {
    return new TextEncoder().encode(input);
  }
  return input;
}

function bytesToLowerHex(bytes: Uint8Array): string {
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

/**
 * Comparaison en temps constant sur deux chaînes UTF-8.
 * Vérifie l'égalité de longueur avant la boucle XOR (évite toute exception ou fuite temporelle).
 */
export function timingSafeEqualStrings(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const bufA = encoder.encode(a);
  const bufB = encoder.encode(b);
  if (bufA.length !== bufB.length) return false;
  let diff = 0;
  for (let i = 0; i < bufA.length; i++) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
}

/**
 * Calcule la signature Chariow Pulse officielle :
 * signature = "sha256=" + hex_lowercase(HMAC_SHA256(raw_body_bytes, pulse_secret))
 * Note : aucun timestamp ni re-sérialisation JSON par conception (pulse-security.md).
 */
export async function computeChariowSignature(
  rawBody: Uint8Array | string,
  secret: string
): Promise<string> {
  const keyBytes = new TextEncoder().encode(secret);
  const bodyBytes = toUint8Array(rawBody);
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyBytes.buffer as ArrayBuffer,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const macBuffer = await crypto.subtle.sign(
    "HMAC",
    cryptoKey,
    bodyBytes.buffer.slice(
      bodyBytes.byteOffset,
      bodyBytes.byteOffset + bodyBytes.byteLength
    ) as ArrayBuffer
  );
  return `sha256=${bytesToLowerHex(new Uint8Array(macBuffer))}`;
}

/**
 * Vérification FAIL-CLOSED de la signature d'un Pulse Chariow :
 * - Secret absent ou vide => HTTP 500 immédiat (jamais fail-open)
 * - En-tête manquant, préfixe != "sha256=", ou digest différent => HTTP 401
 * - Signature exacte sur les octets bruts => HTTP 200
 */
export async function verifyChariowPulseSignature(
  rawBody: Uint8Array | string,
  receivedHeader: string | null | undefined,
  secret: string | null | undefined
): Promise<PulseSignatureVerificationResult> {
  const trimmedSecret = typeof secret === "string" ? secret.trim() : "";
  if (!trimmedSecret) {
    return {
      ok: false,
      status: 500,
      reason: "CHARIOW_WEBHOOK_SECRET manquant (mode fail-closed).",
    };
  }

  const received = typeof receivedHeader === "string" ? receivedHeader.trim() : "";
  if (!received || !received.startsWith("sha256=")) {
    return {
      ok: false,
      status: 401,
      reason: "En-tête x-chariow-signature absent ou schéma non supporté.",
    };
  }

  const expected = await computeChariowSignature(rawBody, trimmedSecret);
  if (!timingSafeEqualStrings(received, expected)) {
    return {
      ok: false,
      status: 401,
      reason: "Signature HMAC-SHA256 Chariow invalide.",
    };
  }

  return { ok: true, status: 200 };
}

const DEFAULT_CHARIOW_ROOT_DOMAINS = [
  "chariow.com",
  "mychariow.com",
  "mychariow.online",
  "chariow.online",
  "orqex.com",
];

/**
 * Vérifie qu'une URL de redirection Checkout pointe bien en HTTPS vers un domaine
 * Chariow officiel (*.chariow.com, *.mychariow.com, *.mychariow.online, *.chariow.online,
 * *.orqex.com — orchestrateur de paiement Chariow) ou un domaine de passerelle
 * explicitement autorisé par variable d'environnement serveur.
 */
export function isTrustedChariowUrl(
  rawUrl: string | null | undefined,
  extraAllowedDomains: string[] = []
): boolean {
  if (!rawUrl || typeof rawUrl !== "string") return false;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:") return false;
  const host = parsed.hostname.toLowerCase();
  if (!host) return false;

  const allowedRoots = [
    ...DEFAULT_CHARIOW_ROOT_DOMAINS,
    ...extraAllowedDomains
      .map((d) => d.trim().toLowerCase().replace(/^\.+/, ""))
      .filter(Boolean),
  ];

  return allowedRoots.some(
    (domain) => host === domain || host.endsWith(`.${domain}`)
  );
}

/**
 * Vérifie qu'un événement Pulse correspond bien à une vente réussie.
 * La doc officielle Chariow (pulses.md) envoie `successful.sale` dans l'en-tête
 * `x-pulse-event` et le champ JSON `event`. On accepte aussi défensivement `successful_sale`.
 */
export function isSuccessfulSaleEvent(eventName: string | null | undefined): boolean {
  const normalized = String(eventName ?? "").trim().toLowerCase();
  return normalized === "successful.sale" || normalized === "successful_sale";
}
