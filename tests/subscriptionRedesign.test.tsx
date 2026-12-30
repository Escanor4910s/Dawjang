// tests/subscriptionRedesign.test.tsx
// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ChariowCheckoutModal } from "@/components/checkout/ChariowCheckoutModal";
import Subscription from "@/pages/Subscription";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  profileSingle: vi.fn(),
  paymentsLimit: vi.fn(),
  invoke: vi.fn(),
  getEdgeAccessToken: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getUser: (...args: unknown[]) => mocks.getUser(...args),
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      onAuthStateChange: vi.fn().mockReturnValue({
        data: { subscription: { unsubscribe: vi.fn() } },
      }),
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: (...args: unknown[]) => mocks.profileSingle(...args),
        })),
      })),
    })),
    rpc: vi.fn(),
    channel: vi.fn(() => ({
      on: vi.fn().mockReturnThis(),
      subscribe: vi.fn(),
    })),
    removeChannel: vi.fn(),
    functions: {
      invoke: (...args: unknown[]) => mocks.invoke(...args),
    },
  },
}));

vi.mock("@/lib/untypedDb", () => ({
  untypedTable: vi.fn(() => ({
    select: vi.fn(() => ({
      eq: vi.fn(() => ({
        order: vi.fn(() => ({
          limit: (...args: unknown[]) => mocks.paymentsLimit(...args),
        })),
      })),
    })),
  })),
}));

vi.mock("@/lib/edgeAuth", () => ({
  getEdgeAccessToken: (...args: unknown[]) => mocks.getEdgeAccessToken(...args),
}));

vi.mock("@/lib/notificationHub", () => ({
  notify: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock("@/components/UserAvatar", async () => {
  const actual = await vi.importActual<typeof import("@/components/UserAvatar")>(
    "@/components/UserAvatar"
  );
  return {
    ...actual,
    syncUserProfileWithBackend: vi.fn().mockResolvedValue(undefined),
  };
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.clear();
});

describe("Refonte Subscription & ChariowCheckoutModal (architecture Stripe / Linear / Claude)", () => {
  test("Subscription affiche les onglets Formules/Facturation, garde les paiements annulés visibles et masque uniquement les pending expirés (>60 min)", async () => {
    const now = Date.now();
    const staleIso = new Date(now - 90 * 60_000).toISOString();
    const recentIso = new Date(now - 10 * 60_000).toISOString();

    mocks.getUser.mockResolvedValue({
      data: { user: { id: "user-1", email: "awa@dawjang.com" } },
      error: null,
    });
    mocks.profileSingle.mockResolvedValue({
      data: {
        plan: "gratuit",
        plan_expires_at: null,
        plan_updated_at: null,
        credits: 250,
        first_name: "Awa",
        name: "Awa Diop",
      },
    });
    mocks.paymentsLimit.mockResolvedValue({
      data: [
        {
          id: "p-completed",
          provider: "chariow",
          provider_transaction_id: "sal_done_1",
          checkout_ref: "ref_done",
          plan_code: "taoiste",
          billing_cycle: "semester",
          expected_amount_xof: 16500,
          paid_amount_xof: 16500,
          currency: "XOF",
          credits_granted: 4000,
          duration_days: 180,
          status: "completed",
          created_at: recentIso,
          completed_at: recentIso,
        },
        {
          id: "p-cancelled",
          provider: "chariow",
          provider_transaction_id: null,
          checkout_ref: "ref_cancelled_visible",
          plan_code: "napoleon",
          billing_cycle: "monthly",
          expected_amount_xof: 6000,
          paid_amount_xof: null,
          currency: "XOF",
          credits_granted: 1800,
          duration_days: 30,
          status: "cancelled",
          created_at: recentIso,
          completed_at: null,
        },
        {
          id: "p-stale",
          provider: "chariow",
          provider_transaction_id: null,
          checkout_ref: "ref_stale_hidden",
          plan_code: "taoiste",
          billing_cycle: "monthly",
          expected_amount_xof: 3500,
          paid_amount_xof: null,
          currency: "XOF",
          credits_granted: 600,
          duration_days: 30,
          status: "pending",
          created_at: staleIso,
          completed_at: null,
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={["/subscription"]}>
        <Subscription />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText("250")).toBeTruthy();
    });

    // Crédits dynamiques du catalogue (Semestriel par défaut : 4 000 et 12 000)
    expect(screen.getByText(/4[\s\u202f]000 crédits IA inclus/i)).toBeTruthy();
    expect(screen.getByText(/12[\s\u202f]000 crédits IA inclus/i)).toBeTruthy();

    // Bascule sur l'onglet Facturation
    fireEvent.click(screen.getByRole("tab", { name: /Facturation/i }));

    // Paiement confirmé ET paiement annulé volontairement sont visibles par défaut
    expect(screen.getByText("sal_done_1")).toBeTruthy();
    expect(screen.getByText("ref_cancelled_visible")).toBeTruthy();
    expect(screen.getByText("Annulé")).toBeTruthy();

    // L'essai pending expiré (> 60 min) est masqué derrière le bouton discret
    expect(screen.queryByText("ref_stale_hidden")).toBeNull();
    const showStaleBtn = screen.getByRole("button", {
      name: /Afficher 1 essai expiré/i,
    });
    fireEvent.click(showStaleBtn);
    expect(screen.getByText("ref_stale_hidden")).toBeTruthy();
  });

  test("ChariowCheckoutModal affiche DawJang (jamais DawJang Studio) et bascule Mensuel <-> Semestriel sans fermer la fenêtre", () => {
    render(
      <MemoryRouter>
        <ChariowCheckoutModal
          open={true}
          onOpenChange={vi.fn()}
          sku="taoiste_monthly"
          userEmail="student@dawjang.com"
        />
      </MemoryRouter>
    );

    expect(screen.getByText("DawJang")).toBeTruthy();
    expect(screen.queryByText("DawJang Studio")).toBeNull();
    expect(screen.getByRole("button", { name: /Payer 3 500 FCFA/i })).toBeTruthy();

    // Bascule vers le semestriel directement dans le modal
    const cycleSwitch = screen.getByRole("switch");
    expect(cycleSwitch.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(cycleSwitch);

    expect(cycleSwitch.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("button", { name: /Payer 16 500 FCFA/i })).toBeTruthy();
    expect(screen.getByText(/\+4[\s\u202f]000 crédits IA/i)).toBeTruthy();
  });
});
