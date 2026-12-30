// supabase/functions/create-chariow-checkout/index.ts
// Initialise une session de paiement Chariow authentifiée (verify_jwt = true).
// Ne fait JAMAIS confiance à un prix, une durée ou un nombre de crédits envoyés par le client.

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.56.1";
import {
  CHARIOW_API_BASE_URL,
  getServerOfferBySku,
  resolveChariowProductId,
} from "../_shared/pricing-catalog.ts";
import { isTrustedChariowUrl } from "../_shared/chariow-security.ts";
import { getCorsHeaders } from "../_shared/auth-guard.ts";

function jsonResponse(
  req: Request,
  body: Record<string, unknown>,
  status = 200
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...getCorsHeaders(req), "Content-Type": "application/json" },
  });
}

function sanitizeReturnPath(rawPath: unknown): string {
  if (typeof rawPath !== "string") return "/subscription";
  const trimmed = rawPath.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return "/subscription";
  }
  // Autorise uniquement un chemin interne propre sans protocole injecté
  const pathOnly = trimmed.split("?")[0].split("#")[0];
  return pathOnly || "/subscription";
}

function resolveAppOrigin(req: Request): string {
  const configuredSiteUrl = Deno.env.get("SITE_URL")?.trim();
  const requestOrigin = req.headers.get("origin")?.trim();

  for (const candidate of [requestOrigin, configuredSiteUrl]) {
    if (!candidate) continue;
    try {
      const url = new URL(candidate);
      const isHttps = url.protocol === "https:";
      const isLocalDev =
        url.protocol === "http:" &&
        (url.hostname === "localhost" || url.hostname === "127.0.0.1");
      if (isHttps || isLocalDev) {
        return url.origin;
      }
    } catch {
      // Ignore URL invalide
    }
  }

  return "https://dawjang.com";
}

function extractClientIp(req: Request): string | undefined {
  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return undefined;
}

function parseNameParts(
  firstNameInput: unknown,
  lastNameInput: unknown,
  fallbackFullName: string
): { firstName: string; lastName: string } {
  const cleanFirst =
    typeof firstNameInput === "string" ? firstNameInput.trim().slice(0, 50) : "";
  const cleanLast =
    typeof lastNameInput === "string" ? lastNameInput.trim().slice(0, 50) : "";

  if (cleanFirst && cleanLast) {
    return { firstName: cleanFirst, lastName: cleanLast };
  }

  const tokens = fallbackFullName.trim().split(/\s+/).filter(Boolean);
  const first = (cleanFirst || tokens[0] || "Étudiant").slice(0, 50);
  const last = (
    cleanLast ||
    tokens.slice(1).join(" ") ||
    "DawJang"
  ).slice(0, 50);

  return { firstName: first, lastName: last };
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: getCorsHeaders(req) });
  }

  if (req.method !== "POST") {
    return jsonResponse(req, { error: "Méthode non autorisée" }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")?.trim();
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim();
    const chariowApiKey = Deno.env.get("CHARIOW_API_KEY")?.trim();

    if (!supabaseUrl || !supabaseServiceKey) {
      return jsonResponse(req, { error: "Configuration Supabase serveur incomplète." }, 500);
    }

    if (!chariowApiKey) {
      return jsonResponse(
        req,
        {
          error: "Passerelle Chariow non configurée (CHARIOW_API_KEY manquant).",
          code: "CHARIOW_NOT_CONFIGURED",
        },
        503
      );
    }

    // 1. Authentification stricte par JWT Supabase
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token) {
      return jsonResponse(req, { error: "Authentification requise." }, 401);
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);
    const {
      data: { user },
      error: authError,
    } = await supabaseAdmin.auth.getUser(token);

    if (authError || !user || !user.email) {
      return jsonResponse(req, { error: "Session invalide ou expirée." }, 401);
    }

    // 2. Lecture & validation stricte du SKU (JAMAIS de montant/durée/crédits venant du client)
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") {
      return jsonResponse(req, { error: "Corps de requête JSON invalide." }, 400);
    }

    const offer = getServerOfferBySku(body.sku);
    if (!offer) {
      return jsonResponse(
        req,
        { error: "Formule tarifaire invalide ou inconnue." },
        400
      );
    }

    const productId = resolveChariowProductId(offer, (key) => Deno.env.get(key));
    if (!productId) {
      return jsonResponse(
        req,
        {
          error: `Le produit Chariow pour « ${offer.name} » n'est pas encore lié (${offer.chariowProductEnvKey}).`,
          code: "CHARIOW_PRODUCT_NOT_CONFIGURED",
          sku: offer.sku,
          envKey: offer.chariowProductEnvKey,
        },
        503
      );
    }

    // 3. Validation des coordonnées acheteur requises par POST /v1/checkout (init-checkout.md)
    const rawPhone = typeof body.phoneNumber === "string" ? body.phoneNumber : "";
    const digitsOnlyPhone = rawPhone.replace(/\D/g, "");
    if (digitsOnlyPhone.length < 6 || digitsOnlyPhone.length > 15) {
      return jsonResponse(
        req,
        {
          error:
            "Veuillez saisir un numéro de téléphone valide (chiffres uniquement, ex: 771234567).",
          code: "INVALID_PHONE",
        },
        400
      );
    }

    const rawCountry =
      typeof body.phoneCountryCode === "string"
        ? body.phoneCountryCode.trim().toUpperCase()
        : "SN";
    const countryCode = /^[A-Z]{2}$/.test(rawCountry) ? rawCountry : "SN";

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("first_name, name")
      .eq("id", user.id)
      .maybeSingle();

    const fallbackFullName =
      profile?.first_name ||
      profile?.name ||
      (user.user_metadata?.full_name as string | undefined) ||
      (user.user_metadata?.name as string | undefined) ||
      user.email.split("@")[0] ||
      "Étudiant DawJang";

    const { firstName, lastName } = parseNameParts(
      body.firstName,
      body.lastName,
      fallbackFullName
    );

    const discountCode =
      typeof body.discountCode === "string" && body.discountCode.trim()
        ? body.discountCode.trim().slice(0, 100)
        : undefined;

    // 4. Génération cryptographique du checkout_ref & insertion intention `pending` en base
    const checkoutRef = `dj_chk_${crypto.randomUUID().replace(/-/g, "")}`;
    const appOrigin = resolveAppOrigin(req);
    const returnPath = sanitizeReturnPath(body.returnPath);
    const redirectUrl = `${appOrigin}${returnPath}?checkout=success&ref=${encodeURIComponent(checkoutRef)}`;

    const basePaymentRow = {
      user_id: user.id,
      provider: "chariow",
      checkout_ref: checkoutRef,
      plan_code: offer.planCode,
      plan_id: offer.legacyPlanId,
      billing_cycle: offer.billingCycle,
      amount: offer.amountXof,
      expected_amount_xof: offer.amountXof,
      currency: offer.currency,
      duration_days: offer.durationDays,
      credits_granted: offer.creditsGranted,
      status: "pending",
      payment_method: "chariow",
      metadata: {
        sku: offer.sku,
        offer_name: offer.name,
        billing_cycle: offer.billingCycle,
        chariow_product_id: productId,
      },
      raw_payload: {
        sku: offer.sku,
        checkout_ref: checkoutRef,
        chariow_product_id: productId,
        initiated_at: new Date().toISOString(),
      },
    };

    let insertedPayment: { id: string } | null = null;
    let insertError: { code?: string; message?: string } | null = null;

    const firstInsert = await supabaseAdmin
      .from("payments")
      .insert(basePaymentRow)
      .select("id")
      .single();

    insertedPayment = firstInsert.data;
    insertError = firstInsert.error;

    // Résilience transitoire si l'ancienne contrainte CHECK payments_billing_cycle_check ('monthly'|'yearly') est encore en base
    if (
      insertError &&
      insertError.code === "23514" &&
      offer.billingCycle !== offer.legacyBillingCycle
    ) {
      const retryInsert = await supabaseAdmin
        .from("payments")
        .insert({
          ...basePaymentRow,
          billing_cycle: offer.legacyBillingCycle,
        })
        .select("id")
        .single();
      insertedPayment = retryInsert.data;
      insertError = retryInsert.error;
    }

    if (insertError || !insertedPayment) {
      console.error("Erreur insertion public.payments pending:", insertError);
      return jsonResponse(
        req,
        { error: "Impossible d'enregistrer l'intention de paiement." },
        500
      );
    }

    // 5. Appel officiel POST https://api.chariow.com/v1/checkout
    const customerIp = extractClientIp(req);
    const chariowPayload: Record<string, unknown> = {
      product_id: productId,
      email: user.email.toLowerCase(),
      first_name: firstName,
      last_name: lastName,
      phone: {
        number: digitsOnlyPhone,
        country_code: countryCode,
      },
      payment_currency: "XOF",
      redirect_url: redirectUrl,
      custom_metadata: {
        checkout_ref: checkoutRef,
        user_id: user.id,
        sku: offer.sku,
        plan_code: offer.planCode,
      },
    };

    if (customerIp) {
      chariowPayload.customer_ip = customerIp;
    }
    if (discountCode) {
      chariowPayload.discount_code = discountCode;
    }

    const chariowResponse = await fetch(`${CHARIOW_API_BASE_URL}/checkout`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${chariowApiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(chariowPayload),
    });

    const chariowJson = await chariowResponse.json().catch(() => null);

    if (!chariowResponse.ok || !chariowJson?.data) {
      console.error("Erreur Chariow POST /v1/checkout:", {
        status: chariowResponse.status,
        body: chariowJson,
      });

      await supabaseAdmin
        .from("payments")
        .update({
          status: "failed",
          raw_payload: {
            ...basePaymentRow.raw_payload,
            chariow_error_status: chariowResponse.status,
            chariow_error: chariowJson,
          },
        })
        .eq("id", insertedPayment.id);

      const userFriendlyMessage =
        typeof chariowJson?.message === "string" && chariowJson.message.trim()
          ? chariowJson.message
          : "La passerelle Chariow n'a pas pu initialiser la session de paiement.";

      return jsonResponse(
        req,
        {
          error: userFriendlyMessage,
          details: chariowJson?.errors ?? null,
        },
        chariowResponse.status >= 400 && chariowResponse.status < 500
          ? chariowResponse.status
          : 502
      );
    }

    const step = String(chariowJson.data.step ?? "");
    const purchaseId =
      typeof chariowJson.data.purchase?.id === "string"
        ? chariowJson.data.purchase.id
        : null;
    const checkoutUrl =
      typeof chariowJson.data.payment?.checkout_url === "string"
        ? chariowJson.data.payment.checkout_url
        : null;

    if (step === "already_purchased") {
      await supabaseAdmin
        .from("payments")
        .update({
          status: "failed",
          raw_payload: {
            ...basePaymentRow.raw_payload,
            step,
            message: chariowJson.data.message,
          },
        })
        .eq("id", insertedPayment.id);

      return jsonResponse(
        req,
        {
          error:
            "Chariow indique que ce produit a déjà été acheté sur cet e-mail. Assurez-vous que le produit est configuré en type « License » sur Chariow pour autoriser les renouvellements.",
          code: "CHARIOW_ALREADY_PURCHASED",
        },
        409
      );
    }

    if ((step !== "payment" && step !== "awaiting_payment") || !checkoutUrl) {
      await supabaseAdmin
        .from("payments")
        .update({
          status: "failed",
          provider_transaction_id: purchaseId,
          raw_payload: {
            ...basePaymentRow.raw_payload,
            step,
            chariow_response: chariowJson.data,
          },
        })
        .eq("id", insertedPayment.id);

      return jsonResponse(
        req,
        {
          error:
            "Réponse inattendue de Chariow : aucune URL de paiement hébergée reçue.",
        },
        502
      );
    }

    // 6. Validation stricte du domaine de redirection (chariow.com / mychariow.com / mychariow.online)
    const extraAllowedHosts = (Deno.env.get("CHARIOW_ALLOWED_CHECKOUT_HOSTS") ?? "")
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);

    if (!isTrustedChariowUrl(checkoutUrl, extraAllowedHosts)) {
      console.error("URL checkout Chariow hors domaine autorisé:", checkoutUrl);
      await supabaseAdmin
        .from("payments")
        .update({
          status: "failed",
          provider_transaction_id: purchaseId,
          raw_payload: {
            ...basePaymentRow.raw_payload,
            rejected_checkout_url: checkoutUrl,
          },
        })
        .eq("id", insertedPayment.id);

      return jsonResponse(
        req,
        {
          error:
            "L'URL de paiement retournée n'appartient pas à un domaine Chariow autorisé.",
          code: "UNTRUSTED_CHECKOUT_URL",
        },
        502
      );
    }

    // 7. Enregistre immédiatement sale_id (purchase.id) comme recommandé par Chariow Best Practices
    await supabaseAdmin
      .from("payments")
      .update({
        provider_transaction_id: purchaseId,
        raw_payload: {
          ...basePaymentRow.raw_payload,
          sale_id: purchaseId,
          gateway: chariowJson.data.payment?.gateway ?? null,
          transaction_id: chariowJson.data.payment?.transaction_id ?? null,
        },
      })
      .eq("id", insertedPayment.id);

    return jsonResponse(req, {
      checkoutUrl,
      checkoutRef,
      paymentId: insertedPayment.id,
      saleId: purchaseId,
      expectedAmountXof: offer.amountXof,
      currency: offer.currency,
    });
  } catch (err) {
    console.error("Erreur inattendue create-chariow-checkout:", err);
    return jsonResponse(
      req,
      { error: "Erreur interne lors de l'initialisation du paiement Chariow." },
      500
    );
  }
});
