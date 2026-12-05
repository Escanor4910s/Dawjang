// supabase/functions/chariow-webhook/index.ts
// Récepteur Pulse Chariow (verify_jwt = false) — STRICTEMENT FAIL-CLOSED.
// 1. Refuse avec HTTP 500 si CHARIOW_WEBHOOK_SECRET ou CHARIOW_API_KEY est absent.
// 2. Vérifie x-chariow-signature (HMAC-SHA256 sur octets bruts, temps constant) => HTTP 401 sinon.
// 3. Filtre `successful.sale` (retourne HTTP 200 { ignored: true } pour les autres événements).
// 4. Double-vérifie la vente directement sur GET https://api.chariow.com/v1/sales/{saleId}.
// 5. Contrôle product_id, devise XOF, statut payé et montant >= expected_amount_xof.
// 6. Active via la RPC transactionnelle idempotente public.activate_chariow_payment().

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.56.1";
import {
  CHARIOW_API_BASE_URL,
  CHARIOW_DEFAULT_STORE_ID,
  findServerOfferByChariowProductId,
  getServerOfferBySku,
  type ServerCatalogOffer,
} from "../_shared/pricing-catalog.ts";
import {
  CHARIOW_DELIVERY_ID_HEADER,
  CHARIOW_EVENT_HEADER,
  CHARIOW_SIGNATURE_HEADER,
  isSuccessfulSaleEvent,
  verifyChariowPulseSignature,
} from "../_shared/chariow-security.ts";

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

interface VerifiedChariowSale {
  id: string;
  status?: string;
  amount?: { value?: number; currency?: string };
  payment?: {
    status?: string | null;
    transaction_id?: string | null;
    amount?: { value?: number; currency?: string };
  };
  product?: { id?: string; name?: string };
  customer?: { id?: string; email?: string };
  store?: { id?: string; name?: string };
  completed_at?: string | null;
}

async function resolveVerifiedUserIdByEmail(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabaseAdmin: any,
  email: string
): Promise<string | null> {
  const target = email.trim().toLowerCase();
  if (!target) return null;

  // Parcourt auth.admin.listUsers par pages (max 5 pages de 200) en exigeant un e-mail vérifié
  for (let page = 1; page <= 5; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (error || !data?.users?.length) break;

    const found = data.users.find(
      (u: { email?: string | null; email_confirmed_at?: string | null }) =>
        u.email?.toLowerCase() === target && Boolean(u.email_confirmed_at)
    );
    if (found?.id) return String(found.id);

    if (data.users.length < 200) break;
  }

  return null;
}

function extractVerifiedAmountXof(sale: VerifiedChariowSale): number | null {
  const saleAmount = sale.amount;
  if (
    saleAmount &&
    typeof saleAmount.value === "number" &&
    Number.isFinite(saleAmount.value) &&
    String(saleAmount.currency ?? "").toUpperCase() === "XOF"
  ) {
    return Math.round(saleAmount.value);
  }

  const paymentAmount = sale.payment?.amount;
  if (
    paymentAmount &&
    typeof paymentAmount.value === "number" &&
    Number.isFinite(paymentAmount.value) &&
    String(paymentAmount.currency ?? "").toUpperCase() === "XOF"
  ) {
    return Math.round(paymentAmount.value);
  }

  return null;
}

serve(async (req: Request) => {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method Not Allowed" }, 405);
  }

  // 1. FAIL-CLOSED ABSOLU : aucun secret manquant ne peut jamais passer en mode permissif
  const webhookSecret = Deno.env.get("CHARIOW_WEBHOOK_SECRET")?.trim();
  const chariowApiKey = Deno.env.get("CHARIOW_API_KEY")?.trim();
  const supabaseUrl = Deno.env.get("SUPABASE_URL")?.trim();
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")?.trim();
  const expectedStoreId =
    Deno.env.get("CHARIOW_STORE_ID")?.trim() || CHARIOW_DEFAULT_STORE_ID;

  if (!webhookSecret || !chariowApiKey || !supabaseUrl || !supabaseServiceKey) {
    console.error(
      "chariow-webhook FAIL-CLOSED : secrets requis absents (CHARIOW_WEBHOOK_SECRET / CHARIOW_API_KEY / SUPABASE)."
    );
    return jsonResponse(
      { error: "Configuration webhook Chariow incomplète (fail-closed)." },
      500
    );
  }

  // 2. Lecture des octets BRUTS avant tout JSON.parse (exigence pulse-security.md)
  const rawBytes = new Uint8Array(await req.arrayBuffer());
  const receivedSignature = req.headers.get(CHARIOW_SIGNATURE_HEADER);
  const sigCheck = await verifyChariowPulseSignature(
    rawBytes,
    receivedSignature,
    webhookSecret
  );

  if (!sigCheck.ok) {
    console.warn("chariow-webhook signature rejetée:", sigCheck.reason);
    return jsonResponse({ error: sigCheck.reason ?? "Signature invalide" }, sigCheck.status);
  }

  // 3. Parsing du payload vérifié
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(new TextDecoder().decode(rawBytes)) as Record<string, unknown>;
  } catch {
    return jsonResponse({ error: "Payload JSON invalide." }, 400);
  }

  const deliveryId = req.headers.get(CHARIOW_DELIVERY_ID_HEADER)?.trim() || null;
  const headerEvent = req.headers.get(CHARIOW_EVENT_HEADER)?.trim() || null;
  const bodyEvent = typeof payload.event === "string" ? payload.event.trim() : null;
  const eventName = bodyEvent || headerEvent || "";

  // Filtre uniquement `successful.sale` : renvoie 200 { ignored: true } pour les autres
  // afin que Chariow ne désactive pas le Pulse après 5 échecs.
  if (!isSuccessfulSaleEvent(eventName)) {
    return jsonResponse({ ok: true, ignored: true, event: eventName, deliveryId }, 200);
  }

  const saleObj = (payload.sale ?? {}) as Record<string, unknown>;
  const saleId = typeof saleObj.id === "string" ? saleObj.id.trim() : "";

  // Gestion propre des Pulses de test signés envoyés depuis le dashboard Chariow
  // (pulses.md : IDs préfixés `test_` et champ supplémentaire `note`)
  if (saleId.startsWith("test_") || typeof payload.note === "string") {
    return jsonResponse(
      { ok: true, test: true, saleId, deliveryId, event: eventName },
      200
    );
  }

  if (!saleId) {
    return jsonResponse({ error: "Identifiant sale.id manquant dans le Pulse." }, 400);
  }

  const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

  // 4. Déduplication précoce par x-pulse-delivery-id ou provider_transaction_id déjà complété
  const { data: existingTx } = await supabaseAdmin
    .from("payments")
    .select("id, status")
    .eq("provider", "chariow")
    .eq("provider_transaction_id", saleId)
    .maybeSingle();

  if (existingTx?.status === "completed") {
    return jsonResponse(
      { ok: true, status: "already_processed", saleId, deliveryId },
      200
    );
  }

  // 5. DOUBLE VÉRIFICATION SERVEUR OBLIGATOIRE auprès de l'API Chariow
  const verifyRes = await fetch(
    `${CHARIOW_API_BASE_URL}/sales/${encodeURIComponent(saleId)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${chariowApiKey}`,
        Accept: "application/json",
      },
    }
  );

  if (!verifyRes.ok) {
    const errText = await verifyRes.text().catch(() => "");
    console.error("chariow-webhook échec double vérification GET /v1/sales:", {
      saleId,
      status: verifyRes.status,
      body: errText.slice(0, 300),
    });
    return jsonResponse(
      { error: "Impossible de vérifier la vente auprès de l'API Chariow." },
      502
    );
  }

  const verifiedEnvelope = (await verifyRes.json().catch(() => null)) as {
    data?: VerifiedChariowSale;
  } | null;
  const verifiedSale = verifiedEnvelope?.data;

  if (!verifiedSale || verifiedSale.id !== saleId) {
    return jsonResponse({ error: "Réponse de vérification Chariow invalide." }, 502);
  }

  // Contrôle de la boutique cible
  if (verifiedSale.store?.id && verifiedSale.store.id !== expectedStoreId) {
    console.error("chariow-webhook store_id mismatch:", {
      received: verifiedSale.store.id,
      expected: expectedStoreId,
    });
    return jsonResponse({ error: "Boutique Chariow non autorisée." }, 403);
  }

  // Contrôle du statut réellement payé côté Chariow
  const saleStatus = String(verifiedSale.status ?? "").toLowerCase();
  const paymentStatus = String(verifiedSale.payment?.status ?? "").toLowerCase();
  const isSaleCompleted = saleStatus === "completed" || saleStatus === "settled";
  const isPaymentPaid = paymentStatus === "success";

  if (!isSaleCompleted || !isPaymentPaid) {
    return jsonResponse(
      {
        ok: true,
        ignored: true,
        reason: `Vente non finalisée/payée (sale=${saleStatus}, payment=${paymentStatus})`,
      },
      200
    );
  }

  // 6. Contrôle du product_id contre le catalogue serveur unique
  const verifiedProductId =
    verifiedSale.product?.id ||
    (typeof (payload.product as Record<string, unknown> | undefined)?.id === "string"
      ? String((payload.product as Record<string, unknown>).id)
      : "");

  const customMetadata = (saleObj.custom_metadata ?? {}) as Record<string, unknown>;
  const rawCheckoutRef =
    typeof customMetadata.checkout_ref === "string"
      ? customMetadata.checkout_ref.trim()
      : null;

  let pendingRow: {
    id: string;
    user_id: string;
    checkout_ref: string | null;
    plan_code: string | null;
    expected_amount_xof: number;
    metadata?: Record<string, unknown> | null;
  } | null = null;

  if (rawCheckoutRef) {
    const { data } = await supabaseAdmin
      .from("payments")
      .select("id, user_id, checkout_ref, plan_code, expected_amount_xof, metadata")
      .eq("checkout_ref", rawCheckoutRef)
      .maybeSingle();
    if (data) pendingRow = data;
  }

  if (!pendingRow) {
    const { data } = await supabaseAdmin
      .from("payments")
      .select("id, user_id, checkout_ref, plan_code, expected_amount_xof, metadata")
      .eq("provider", "chariow")
      .eq("provider_transaction_id", saleId)
      .maybeSingle();
    if (data) pendingRow = data;
  }

  const offerFromProduct: ServerCatalogOffer | null =
    findServerOfferByChariowProductId(verifiedProductId, (key) => Deno.env.get(key));

  const offerFromPending: ServerCatalogOffer | null = pendingRow?.metadata?.sku
    ? getServerOfferBySku(pendingRow.metadata.sku)
    : null;

  // Sécurité : si les deux existent, ils doivent correspondre au même SKU
  if (offerFromProduct && offerFromPending && offerFromProduct.sku !== offerFromPending.sku) {
    console.error("chariow-webhook SKU mismatch entre produit Chariow et intention pending:", {
      saleId,
      productSku: offerFromProduct.sku,
      pendingSku: offerFromPending.sku,
    });
    return jsonResponse(
      { error: "Incohérence entre le produit payé et la commande attendue." },
      422
    );
  }

  const offer = offerFromProduct;
  if (!offer) {
    console.warn("chariow-webhook produit hors catalogue DawJang:", {
      saleId,
      verifiedProductId,
    });
    return jsonResponse(
      {
        ok: true,
        ignored: true,
        reason: `Produit ${verifiedProductId || "inconnu"} non mappé dans le catalogue DawJang.`,
      },
      200
    );
  }

  // 7. Contrôle strict du montant payé en XOF (>= expected_amount_xof)
  const paidAmountXof = extractVerifiedAmountXof(verifiedSale);
  const expectedAmountXof = Math.max(
    offer.amountXof,
    Number(pendingRow?.expected_amount_xof ?? 0) || 0
  );

  if (paidAmountXof === null || paidAmountXof < expectedAmountXof) {
    console.error("chariow-webhook montant insuffisant ou devise non-XOF:", {
      saleId,
      paidAmountXof,
      expectedAmountXof,
      currency: verifiedSale.amount?.currency,
    });
    return jsonResponse(
      {
        error: "Montant payé inférieur au tarif officiel ou devise non conforme (XOF requis).",
      },
      422
    );
  }

  // 8. Résolution de l'utilisateur cible :
  //    Priorité 1 : checkout_ref de public.payments
  //    Priorité 2 : secours contrôlé via e-mail vérifié dans auth.users
  let targetUserId = pendingRow?.user_id ?? null;
  if (!targetUserId) {
    const verifiedEmail =
      verifiedSale.customer?.email ||
      (typeof (payload.customer as Record<string, unknown> | undefined)?.email === "string"
        ? String((payload.customer as Record<string, unknown>).email)
        : "");
    if (verifiedEmail) {
      targetUserId = await resolveVerifiedUserIdByEmail(supabaseAdmin, verifiedEmail);
    }
  }

  if (!targetUserId) {
    console.error("chariow-webhook aucun utilisateur DawJang correspondant:", {
      saleId,
      rawCheckoutRef,
      email: verifiedSale.customer?.email ?? null,
    });
    // Retourne 200 pour éviter la désactivation du Pulse tout en journalisant l'anomalie
    return jsonResponse(
      {
        ok: false,
        unmatched_user: true,
        saleId,
        deliveryId,
      },
      200
    );
  }

  // Assure l'existence d'une ligne pending avec les colonnes legacy (plan_id, amount, billing_cycle)
  // pour garantir que activate_chariow_payment prenne toujours la branche UPDATE sécurisée.
  let effectiveCheckoutRef = pendingRow?.checkout_ref || rawCheckoutRef || `dj_direct_${saleId}`;
  if (!pendingRow) {
    const directRow = {
      user_id: targetUserId,
      provider: "chariow",
      provider_transaction_id: saleId,
      checkout_ref: effectiveCheckoutRef,
      plan_code: offer.planCode,
      plan_id: offer.legacyPlanId,
      billing_cycle: offer.billingCycle,
      amount: paidAmountXof,
      expected_amount_xof: offer.amountXof,
      currency: "XOF",
      duration_days: offer.durationDays,
      credits_granted: offer.creditsGranted,
      status: "pending",
      payment_method: "chariow",
      metadata: {
        sku: offer.sku,
        offer_name: offer.name,
        billing_cycle: offer.billingCycle,
        chariow_product_id: verifiedProductId,
        source: "direct_storefront_pulse",
      },
    };

    const insertRes = await supabaseAdmin.from("payments").insert(directRow);
    if (insertRes.error?.code === "23514" && offer.billingCycle !== offer.legacyBillingCycle) {
      await supabaseAdmin
        .from("payments")
        .insert({ ...directRow, billing_cycle: offer.legacyBillingCycle });
    }
  }

  // 9. Activation atomique & idempotente via la RPC PostgreSQL sécurisée
  const { data: rpcResult, error: rpcError } = await supabaseAdmin.rpc(
    "activate_chariow_payment",
    {
      p_user_id: targetUserId,
      p_provider_tx_id: saleId,
      p_checkout_ref: effectiveCheckoutRef,
      p_plan_code: offer.planCode,
      p_billing_cycle: offer.billingCycle,
      p_paid_amount_xof: paidAmountXof,
      p_duration_days: offer.durationDays,
      p_credits_granted: offer.creditsGranted,
      p_raw_payload: {
        delivery_id: deliveryId,
        event: eventName,
        sku: offer.sku,
        verified_sale_id: verifiedSale.id,
        verified_product_id: verifiedProductId,
        paid_amount_xof: paidAmountXof,
        payment_gateway_tx_id: verifiedSale.payment?.transaction_id ?? null,
        completed_at: verifiedSale.completed_at ?? new Date().toISOString(),
      },
    }
  );

  if (rpcError) {
    console.error("chariow-webhook erreur RPC activate_chariow_payment:", rpcError);
    return jsonResponse(
      { error: "Erreur serveur lors de l'activation de l'abonnement." },
      500
    );
  }

  return jsonResponse({
    ok: true,
    deliveryId,
    saleId,
    sku: offer.sku,
    activation: rpcResult,
  });
});
