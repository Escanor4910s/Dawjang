#!/usr/bin/env node
/**
 * scripts/sync-chariow-catalog.mjs
 * Utilitaire développeur local (non déployé en production) pour inspecter
 * la boutique Dawjang - Chariow (`store_fq7gcedrdjgf`) via l'API REST v1,
 * vérifier les produits publiés, vérifier le Pulse `successful_sale` et
 * générer les commandes `supabase secrets set` pour mapper chaque `prd_...`.
 *
 * Usage :
 *   $env:CHARIOW_API_KEY="sk_..." ; node scripts/sync-chariow-catalog.mjs
 *
 * Règle de sécurité : ne JAMAIS coder en dur CHARIOW_API_KEY dans ce fichier.
 */

const API_BASE = "https://api.chariow.com/v1";
const EXPECTED_WEBHOOK_URL =
  "https://vhzdbhdyytvaipkbcsvs.supabase.co/functions/v1/chariow-webhook";

const EXPECTED_SKUS = [
  {
    sku: "taoiste_monthly",
    envKey: "CHARIOW_PRODUCT_TAOISTE_MONTHLY",
    expectedName: "DawJang Taoïste — Mensuel",
    expectedPriceXof: 3500,
    requiredTokens: ["taoiste", "mensuel"],
  },
  {
    sku: "taoiste_semester",
    envKey: "CHARIOW_PRODUCT_TAOISTE_SEMESTER",
    expectedName: "DawJang Taoïste — Semestriel",
    expectedPriceXof: 16500,
    requiredTokens: ["taoiste", "semestr"],
  },
  {
    sku: "napoleon_monthly",
    envKey: "CHARIOW_PRODUCT_NAPOLEON_MONTHLY",
    expectedName: "DawJang Napoléon — Mensuel",
    expectedPriceXof: 6000,
    requiredTokens: ["napoleon", "mensuel"],
  },
  {
    sku: "napoleon_semester",
    envKey: "CHARIOW_PRODUCT_NAPOLEON_SEMESTER",
    expectedName: "DawJang Napoléon — Semestriel",
    expectedPriceXof: 28000,
    requiredTokens: ["napoleon", "semestr"],
  },
  {
    sku: "credits_500",
    envKey: "CHARIOW_PRODUCT_CREDITS_500",
    expectedName: "Pack +500 Crédits DawJang",
    expectedPriceXof: 2000,
    requiredTokens: ["credit", "500"],
  },
];

const apiKey = process.env.CHARIOW_API_KEY?.trim();
if (!apiKey) {
  console.error(
    "Erreur : définissez la variable d'environnement CHARIOW_API_KEY avant d'exécuter ce script."
  );
  process.exit(1);
}

async function chariowGet(path) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} sur ${path}: ${body?.message || res.statusText}`);
  }
  return body;
}

function normalize(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

async function main() {
  console.log("=== 1. BOUTIQUE CHARIOW ===");
  const storeRes = await chariowGet("/store");
  const store = storeRes.data;
  console.log(`Boutique : ${store.name} (${store.id})`);
  console.log(`URL      : ${store.url}`);
  console.log(`Statut   : ${store.status}\n`);

  console.log("=== 2. PRODUITS EXISTANTS (GET /v1/products) ===");
  const products = [];
  let cursor = null;
  do {
    const qs = cursor ? `?per_page=100&cursor=${encodeURIComponent(cursor)}` : "?per_page=100";
    const page = await chariowGet(`/products${qs}`);
    if (Array.isArray(page.data)) products.push(...page.data);
    cursor = page.pagination?.next_cursor || null;
  } while (cursor);

  if (products.length === 0) {
    console.log("Aucun produit trouvé dans la boutique Chariow.");
    console.log(
      "Note : l'API publique Chariow v1 est en lecture seule pour /v1/products (aucun POST /v1/products)."
    );
    console.log("Créez les 5 produits ci-dessous dans https://app.chariow.com (type recommandé : License pour autoriser les renouvellements multiples) :\n");
    for (const item of EXPECTED_SKUS) {
      console.log(`  - ${item.expectedName} | ${item.expectedPriceXof} XOF | env: ${item.envKey}`);
    }
  } else {
    for (const p of products) {
      const priceVal = p.pricing?.current_price?.value ?? p.pricing?.price?.value ?? "?";
      const currency = p.pricing?.current_price?.currency ?? p.pricing?.price?.currency ?? "?";
      console.log(
        `  - ${p.id} | "${p.name}" | type=${p.type} | status=${p.status} | prix=${priceVal} ${currency}`
      );
      if (p.type !== "license") {
        console.log(
          `    [!] Attention : type="${p.type}" bloque les rachats répétés sur Chariow (already_purchased). Type "license" recommandé pour abonnements/recharges.`
        );
      }
      if (p.status !== "published") {
        console.log(`    [!] Attention : produit non publié (status="${p.status}").`);
      }
    }

    console.log("\n=== 3. MAPPING AUTOMATIQUE VERS LES SKUS DAWJANG ===");
    const secretPairs = [];
    for (const spec of EXPECTED_SKUS) {
      const match = products.find((p) => {
        const text = normalize(`${p.name} ${p.slug || ""}`);
        const priceVal = Number(p.pricing?.current_price?.value ?? p.pricing?.price?.value ?? 0);
        const priceExact = Math.abs(priceVal - spec.expectedPriceXof) <= 1;
        const allTokensMatch = spec.requiredTokens.every((t) => text.includes(normalize(t)));
        return allTokensMatch || (priceExact && text.includes(normalize(spec.requiredTokens[0])));
      });

      if (match) {
        console.log(`  [OK] ${spec.sku} -> ${match.id} (${match.name})`);
        secretPairs.push(`${spec.envKey}="${match.id}"`);
      } else {
        console.log(`  [MANQUANT] ${spec.sku} (${spec.expectedName} · ${spec.expectedPriceXof} XOF)`);
      }
    }

    if (secretPairs.length > 0) {
      console.log("\nCommande prête pour enregistrer les IDs dans Supabase Secrets :");
      console.log(`npx supabase secrets set ${secretPairs.join(" ")}`);
    }
  }

  console.log("\n=== 4. PULSES WEBHOOKS (GET /v1/pulses) ===");
  const pulsesRes = await chariowGet("/pulses?per_page=100");
  const pulses = Array.isArray(pulsesRes.data) ? pulsesRes.data : [];
  const matchingPulse = pulses.find((p) => p.url === EXPECTED_WEBHOOK_URL);

  if (matchingPulse) {
    const triggers = (matchingPulse.triggers || []).map((t) => t.value).join(", ");
    console.log(
      `  [OK] Pulse trouvé : ${matchingPulse.id} | enabled=${matchingPulse.is_enabled} | secret=${matchingPulse.masked_secret} | triggers=[${triggers}]`
    );
  } else {
    console.log(`  [MANQUANT] Aucun Pulse trouvé pour ${EXPECTED_WEBHOOK_URL}`);
    console.log("  À créer dans https://app.chariow.com → Automations → Pulses → Add Pulse :");
    console.log(`    - Endpoint URL : ${EXPECTED_WEBHOOK_URL}`);
    console.log("    - Trigger      : Successful Sale (successful.sale)");
    console.log("    - Puis révéler le Signing Secret (whsec_...) et exécuter :");
    console.log('      npx supabase secrets set CHARIOW_WEBHOOK_SECRET="whsec_VOTRE_SECRET"');
  }
}

main().catch((err) => {
  console.error("Erreur sync-chariow-catalog :", err.message);
  process.exit(1);
});
