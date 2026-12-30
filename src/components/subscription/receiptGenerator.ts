// src/components/subscription/receiptGenerator.ts
import { formatPlanDisplayName, formatXof } from "@/config/pricingCatalog";

export interface ReceiptPaymentInput {
  id: string;
  provider_transaction_id: string | null;
  checkout_ref: string | null;
  plan_code: string | null;
  billing_cycle: string | null;
  expected_amount_xof: number | null;
  paid_amount_xof: number | null;
  amount?: number | null;
  credits_granted: number | null;
  duration_days: number | null;
  status: string;
  created_at: string;
  completed_at: string | null;
}

export interface ReceiptHolderInput {
  displayName: string;
  email: string | null;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatReceiptDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatCycleLabel(cycle?: string | null): string {
  if (cycle === "semester") return "Forfait semestriel (180 jours)";
  if (cycle === "monthly") return "Forfait mensuel (30 jours)";
  if (cycle === "yearly") return "Forfait longue durée";
  if (cycle === "one_time") return "Recharge ponctuelle";
  return "Accès prépayé";
}

export function buildOfficialReceiptHtml(
  payment: ReceiptPaymentInput,
  holder: ReceiptHolderInput
): { reference: string; html: string } | null {
  if (payment.status !== "completed") return null;

  const amountPaid =
    payment.paid_amount_xof ?? payment.expected_amount_xof ?? payment.amount ?? 0;
  const reference =
    payment.provider_transaction_id || payment.checkout_ref || payment.id.slice(0, 12);
  const planName = formatPlanDisplayName(payment.plan_code);
  const cycleLabel = formatCycleLabel(payment.billing_cycle);
  const validatedAt = formatReceiptDate(payment.completed_at || payment.created_at);
  const creditsLabel = payment.credits_granted
    ? `+${payment.credits_granted.toLocaleString("fr-FR")} crédits IA`
    : "—";
  const durationLabel =
    payment.duration_days && payment.duration_days > 0
      ? `${payment.duration_days} jours d'accès`
      : "Sans modification d'échéance";

  const html = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <title>Reçu DawJang — ${escapeHtml(reference)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 40px 24px;
      background: #FAF9F5;
      color: #141413;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .sheet {
      max-width: 680px;
      margin: 0 auto;
      background: #FFFFFF;
      border: 1px solid #E6E1D8;
      border-radius: 16px;
      padding: 40px;
    }
    .top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 24px;
      padding-bottom: 24px;
      border-bottom: 1px solid #ECE8E0;
    }
    .brand { font-size: 22px; font-weight: 700; letter-spacing: -0.02em; }
    .sub { font-size: 12px; color: #6B6862; margin-top: 4px; }
    .badge {
      display: inline-block;
      padding: 5px 12px;
      border-radius: 999px;
      background: #ECFDF5;
      color: #047857;
      border: 1px solid #A7F3D0;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }
    .meta {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
      padding: 24px 0;
      border-bottom: 1px solid #ECE8E0;
      font-size: 13px;
    }
    .label {
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #7A766F;
      margin-bottom: 4px;
    }
    .val { font-weight: 600; color: #141413; word-break: break-word; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 24px;
      font-size: 14px;
    }
    th {
      text-align: left;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #7A766F;
      padding: 10px 0;
      border-bottom: 1px solid #ECE8E0;
    }
    th.right, td.right { text-align: right; }
    td { padding: 16px 0; border-bottom: 1px solid #F3F0EA; }
    .total-row td {
      border-bottom: 0;
      padding-top: 20px;
      font-size: 18px;
      font-weight: 700;
    }
    .footer {
      margin-top: 32px;
      padding-top: 20px;
      border-top: 1px solid #ECE8E0;
      font-size: 12px;
      color: #6B6862;
      line-height: 1.6;
    }
    .actions {
      max-width: 680px;
      margin: 16px auto 0;
      text-align: right;
    }
    .btn {
      background: #141413;
      color: #FFFFFF;
      border: 0;
      border-radius: 10px;
      padding: 10px 18px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    @media print {
      body { background: #FFFFFF; padding: 0; }
      .sheet { border: 0; padding: 16px; }
      .actions { display: none; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="top">
      <div>
        <div class="brand">DawJang</div>
        <div class="sub">Reçu officiel de paiement · Sans renouvellement automatique</div>
      </div>
      <span class="badge">Payé · Confirmé</span>
    </div>

    <div class="meta">
      <div>
        <div class="label">Titulaire du compte</div>
        <div class="val">${escapeHtml(holder.displayName)}</div>
        <div class="sub">${escapeHtml(holder.email || "—")}</div>
      </div>
      <div>
        <div class="label">Date de confirmation</div>
        <div class="val">${escapeHtml(validatedAt)}</div>
        <div class="sub mono">Réf. ${escapeHtml(reference)}</div>
      </div>
      <div>
        <div class="label">Référence commande</div>
        <div class="val mono">${escapeHtml(payment.checkout_ref || payment.id)}</div>
      </div>
      <div>
        <div class="label">Passerelle de règlement</div>
        <div class="val">Chariow (Paiement vérifié)</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Désignation</th>
          <th>Droits inclus</th>
          <th class="right">Montant</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>
            <div class="val">${escapeHtml(planName)}</div>
            <div class="sub">${escapeHtml(cycleLabel)}</div>
          </td>
          <td>
            <div class="val">${escapeHtml(durationLabel)}</div>
            <div class="sub">${escapeHtml(creditsLabel)}</div>
          </td>
          <td class="right mono val">${escapeHtml(formatXof(amountPaid))}</td>
        </tr>
        <tr class="total-row">
          <td colspan="2">Total réglé (XOF)</td>
          <td class="right mono">${escapeHtml(formatXof(amountPaid))}</td>
        </tr>
      </tbody>
    </table>

    <div class="footer">
      Ce justificatif atteste du règlement intégral de votre formule prépayée DawJang via Chariow.
      Aucun prélèvement automatique n'est associé à cette transaction.
    </div>
  </div>
  <div class="actions">
    <button class="btn" onclick="window.print()">Imprimer / Enregistrer en PDF</button>
  </div>
</body>
</html>`;

  return { reference, html };
}

export function openOfficialReceipt(
  payment: ReceiptPaymentInput,
  holder: ReceiptHolderInput
): { reference: string; mode: "print" | "download" } | null {
  const built = buildOfficialReceiptHtml(payment, holder);
  if (!built) return null;

  const { reference, html } = built;

  const printWin = window.open("", "_blank", "width=820,height=900");
  if (printWin) {
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    printWin.focus();
    window.setTimeout(() => {
      try {
        printWin.print();
      } catch {
        // L'utilisateur peut utiliser le bouton Imprimer dans la fenêtre
      }
    }, 250);
    return { reference, mode: "print" };
  }

  // Fallback si le navigateur bloque les popups
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `recu-dawjang-${reference.replace(/[^a-zA-Z0-9_-]/g, "")}.html`;
  link.click();
  URL.revokeObjectURL(url);
  return { reference, mode: "download" };
}
