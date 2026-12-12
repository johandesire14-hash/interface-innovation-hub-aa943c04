import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  getUser: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  upsert: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({ createClient: mocks.createClient }));

import { handlePaymentRequest } from "@/mansa/server/paymentSandbox";

const offer = {
  id: "offer-euro",
  name: "Offre de test",
  status: "active",
  company_id: "community-test",
  creator_id: "creator-test",
  currency: "EUR",
  price_amount: 10,
};

function makeRequest(path: string, body: unknown) {
  return new Request(`https://mansa.test${path}`, {
    method: "POST",
    headers: {
      Authorization: "Bearer test-access-token",
      Origin: "https://mansa.test",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

function createInvoiceBody(grossAmount: number) {
  return {
    offerId: offer.id,
    offerName: offer.name,
    companyId: offer.company_id,
    creatorId: offer.creator_id,
    grossAmount,
    currency: "XAF",
    countryCode: "CG",
    operatorId: "MTN",
    phoneNumber: "+242061234567",
    returnUrl: "https://mansa.test/dashboard",
  };
}

describe("serveur des paiements SASPay", () => {
  const savedEnvironment = new Map<string, string | undefined>();
  const environmentKeys = [
    "SASPAY_API_KEY",
    "SUPABASE_URL",
    "SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    for (const key of environmentKeys) savedEnvironment.set(key, process.env[key]);
    process.env["SASPAY_API_KEY"] = ["sk", "test", "fake-key-for-tests-only"].join("_");
    process.env.SUPABASE_URL = "https://supabase.test";
    process.env.SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
    process.env["SUPABASE_SERVICE_ROLE_KEY"] = "test-service-key";

    mocks.createClient.mockReturnValue({
      auth: { getUser: mocks.getUser },
      from: mocks.from,
      rpc: mocks.rpc,
    });
    mocks.getUser.mockResolvedValue({
      data: { user: { id: "customer-test", email: "client@example.test" } },
      error: null,
    });
    mocks.from.mockImplementation((table: string) => {
      if (table === "offers") {
        const maybeSingle = vi.fn().mockResolvedValue({ data: offer, error: null });
        const eq = vi.fn().mockReturnValue({ maybeSingle });
        return { select: vi.fn().mockReturnValue({ eq }) };
      }
      return { upsert: mocks.upsert };
    });
    mocks.upsert.mockResolvedValue({ error: null });
    mocks.rpc.mockResolvedValue({ error: null });
    vi.stubGlobal("fetch", mocks.fetch);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    for (const key of environmentKeys) {
      const value = savedEnvironment.get(key);
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it("refuse un montant modifié avant de demander un paiement à SASPay", async () => {
    const response = await handlePaymentRequest(
      makeRequest("/api/payment/invoices", createInvoiceBody(1)),
    );

    expect(response?.status).toBe(400);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("vérifie le paiement auprès de SASPay puis active l’accès à l’offre", async () => {
    mocks.fetch
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              id: "saspay-payment-test",
              status: "PENDING",
              checkout_url: "https://checkout.saspay.test/pay",
            },
          }),
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: {
              status: "SUCCESS",
              requested_amount: 6576,
              currency: "XAF",
              net_amount: 6500,
            },
          }),
          { status: 200 },
        ),
      );

    const createdResponse = await handlePaymentRequest(
      makeRequest("/api/payment/invoices", createInvoiceBody(6576)),
    );
    const created = await createdResponse?.json();
    expect(createdResponse?.status).toBe(200);
    expect(created.invoice.checkoutUrl).toBe("https://checkout.saspay.test/pay");
    expect(created.confirmationToken).toEqual(expect.any(String));

    const confirmationResponse = await handlePaymentRequest(
      makeRequest("/api/payment/invoices/saspay-payment-test/confirm", {
        confirmationToken: created.confirmationToken,
      }),
    );
    const confirmation = await confirmationResponse?.json();

    expect(confirmationResponse?.status).toBe(200);
    expect(confirmation.success).toBe(true);
    expect(confirmation.invoice.status).toBe("confirmed");
    expect(mocks.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        member_id: "customer-test",
        offer_id: "offer-euro",
        status: "paid",
        provider: "saspay",
      }),
      { onConflict: "member_id,offer_id" },
    );
    expect(mocks.rpc).toHaveBeenCalledWith("join_community", {
      p_community_id: "community-test",
    });
  });
});
