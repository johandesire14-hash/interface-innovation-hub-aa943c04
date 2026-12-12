import { createClient } from "@supabase/supabase-js";

type SandboxInvoiceStatus = "pending" | "confirmed" | "failed";

type SandboxInvoice = {
  paymentId: string;
  customerUid: string;
  customerEmail: string;
  offerId: string;
  offerName: string;
  offerType: string;
  companyId: string;
  creatorId: string;
  grossAmount: number;
  currency: string;
  paymentProvider: string;
  operatorId?: string;
  countryCode?: string;
  phoneNumber?: string;
  referralCode?: string;
  referralProductId?: string;
  status: SandboxInvoiceStatus;
  providerFee: number;
  platformFee: number;
  creatorNetAmount: number;
  checkoutUrl?: string;
  createdAt: string;
  expiresAt?: string;
  confirmedAt?: string;
};

type SasPayResponse = {
  success?: boolean;
  data?: {
    id?: string;
    status?: string;
    checkout_url?: string;
    net_amount?: string | number;
    message?: string;
  };
  error?: { message?: string; code?: string } | Record<string, unknown>;
  code?: number;
};

const invoices = new Map<string, SandboxInvoice>();
const SASPAY_BASE_URL = "https://sandbox-api.saspay.me/api/v1";
const MAX_INVOICE_AGE_MS = 30 * 24 * 60 * 60 * 1000;

function getSupabaseUserClient(accessToken: string) {
  const url =
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    (typeof import.meta !== "undefined" && import.meta.env?.VITE_SUPABASE_URL);
  const key =
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    (typeof import.meta !== "undefined" && import.meta.env?.VITE_SUPABASE_PUBLISHABLE_KEY);
  if (!url || !key) throw new Error("Supabase serveur non configuré.");
  return createClient(url, key, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getSupabaseAdminClient() {
  const url =
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    (typeof import.meta !== "undefined" && import.meta.env?.VITE_SUPABASE_URL);
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    (typeof import.meta !== "undefined" && import.meta.env?.SUPABASE_SERVICE_ROLE_KEY);
  if (!url || !key) throw new Error("SUPABASE_SERVICE_ROLE_KEY n’est pas configurée côté serveur.");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function requireAuthenticatedUser(request: Request) {
  const authorization = request.headers.get("authorization") || "";
  if (!authorization.startsWith("Bearer ")) {
    return { response: json({ success: false, error: "Authentification requise." }, 401) };
  }
  const token = authorization.slice("Bearer ".length).trim();
  if (!token) return { response: json({ success: false, error: "Authentification requise." }, 401) };

  try {
    const supabase = getSupabaseUserClient(token);
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user?.id) {
      return { response: json({ success: false, error: "Session Supabase invalide." }, 401) };
    }
    return { supabase, user: data.user };
  } catch (error) {
    console.error("Supabase authentication failed:", error);
    return { response: json({ success: false, error: "Authentification indisponible." }, 500) };
  }
}

function numericValue(...values: unknown[]): number | null {
  for (const value of values) {
    const parsed = typeof value === "number" ? value : Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function normalizedCurrency(value: unknown): string {
  return asString(value).toUpperCase();
}

const json = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });

const asString = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

const asPositiveAmount = (value: unknown): number => {
  const amount = typeof value === "number" ? value : Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
};

const badRequest = (message: string) => json({ success: false, error: message }, 400);

function getSasPayApiKey(): string {
  return (
    (typeof process !== "undefined" && process.env?.SASPAY_API_KEY) ||
    (typeof import.meta !== "undefined" && import.meta.env?.SASPAY_API_KEY) ||
    ""
  ).trim();
}

function sasPayErrorMessage(payload: SasPayResponse): string {
  if (payload.error && typeof payload.error.message === "string") return payload.error.message;
  if (payload.error && typeof payload.error === "object") {
    const details = Object.entries(payload.error)
      .flatMap(([field, messages]) =>
        Array.isArray(messages) ? messages.map((message) => `${field}: ${String(message)}`) : [],
      )
      .join(" ");
    if (details) return details;
  }
  if (payload.data?.message) return payload.data.message;
  return "SASPay a refusé la demande de paiement.";
}

function normalizeNetwork(operatorId: string, countryCode: string): string {
  const operator = operatorId.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/_momo$/, "");
  return `${operator}_${countryCode.toLowerCase()}`;
}

function splitCustomerName(value: string): { first_name: string; last_name: string } {
  const parts = value.trim().split(/\s+/).filter(Boolean);
  return {
    first_name: parts[0] || "Client",
    last_name: parts.slice(1).join(" ") || "Mansa",
  };
}

async function sasPayRequest(path: string, init: RequestInit): Promise<{ response: Response; payload: SasPayResponse }> {
  const key = getSasPayApiKey();
  if (!key) throw new Error("SASPAY_API_KEY n’est pas configurée côté serveur.");

  const response = await fetch(`${SASPAY_BASE_URL}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  const payload = (await response.json().catch(() => ({}))) as SasPayResponse;
  return { response, payload };
}

async function createSandboxInvoice(request: Request): Promise<Response> {
  const auth = await requireAuthenticatedUser(request);
  if (auth.response) return auth.response;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return badRequest("Corps de requête invalide.");

  const customerUid = auth.user.id;
  const customerEmail = auth.user.email || "";
  const offerId = asString(body.offerId);
  const offerNameFromClient = asString(body.offerName);
  const companyIdFromClient = asString(body.companyId);
  const creatorIdFromClient = asString(body.creatorId);
  const currency = asString(body.currency).toUpperCase();
  const countryCode = asString(body.countryCode).toUpperCase();
  const operatorId = asString(body.operatorId);
  const phoneNumber = asString(body.phoneNumber);
  const paymentProvider = asString(body.paymentProvider).toLowerCase();
  const grossAmount = asPositiveAmount(body.grossAmount);

  if (!offerId) {
    return badRequest("L’offre sélectionnée est obligatoire.");
  }
  if (!grossAmount || !currency || !countryCode || !operatorId || !phoneNumber) {
    return badRequest("Le montant, la devise, le pays, le réseau et le numéro sont obligatoires.");
  }
  if (paymentProvider !== "saspay") {
    return badRequest("Le checkout utilise SASPay comme agrégateur.");
  }

  const { data: offer, error: offerError } = await auth.supabase
    .from("offers")
    .select("*")
    .eq("id", offerId)
    .maybeSingle();
  if (offerError || !offer) return json({ success: false, error: "Offre introuvable." }, 404);
  const offerStatus = asString((offer as any).status).toLowerCase();
  if (offerStatus !== "active") return badRequest("Cette offre n’est plus disponible.");

  const offerName = asString((offer as any).name) || offerNameFromClient;
  const companyId = asString((offer as any).company_id) || companyIdFromClient;
  const creatorId = asString((offer as any).creator_id) || creatorIdFromClient;
  if (!offerName || !companyId || !creatorId) return badRequest("Les informations de l’offre sont incomplètes.");

  const storedOfferCurrency = normalizedCurrency((offer as any).currency);
  const storedOfferPrice = asPositiveAmount((offer as any).price_amount);
  if (!storedOfferCurrency || !storedOfferPrice) return badRequest("Le prix de cette offre est invalide.");
  // Le montant peut être converti pour le réseau Mobile Money, mais il est
  // contrôlé à la création puis conservé dans la facture serveur.
  if (!grossAmount || !currency) return badRequest("Le montant et la devise sont obligatoires.");

  const { first_name, last_name } = splitCustomerName(asString(body.customerName) || customerEmail.split("@")[0]);
  const network = normalizeNetwork(operatorId, countryCode);
  const idempotencyKey = crypto.randomUUID();

  let sasPayResult: { response: Response; payload: SasPayResponse };
  try {
    sasPayResult = await sasPayRequest("/payments/softpay/", {
      method: "POST",
      headers: { "Idempotency-Key": idempotencyKey },
      body: JSON.stringify({
        amount: grossAmount.toFixed(2),
        currency,
        country: countryCode,
        network,
        description: offerName,
        customer: {
          email: customerEmail,
          first_name,
          last_name,
          phone: phoneNumber,
        },
      }),
    });
  } catch (error) {
    console.error("SASPay sandbox request failed:", error);
    return json({ success: false, error: "SASPay est momentanément indisponible." }, 502);
  }

  const sasPayData = sasPayResult.payload.data;
  if (!sasPayResult.response.ok || !sasPayResult.payload.success || !sasPayData?.id) {
    console.error("SASPay sandbox rejected payment:", sasPayResult.payload);
    return json({ success: false, error: sasPayErrorMessage(sasPayResult.payload) }, sasPayResult.response.status || 502);
  }

  const now = new Date().toISOString();
  const invoice: SandboxInvoice = {
    paymentId: sasPayData.id,
    customerUid,
    customerEmail,
    offerId,
    offerName,
    offerType: asString(body.offerType) || "membership",
    companyId,
    creatorId,
    grossAmount,
    currency,
    paymentProvider,
    operatorId,
    countryCode,
    phoneNumber,
    referralCode: asString(body.referralCode) || undefined,
    referralProductId: asString(body.referralProductId) || undefined,
    status: sasPayData.status === "SUCCESS" ? "confirmed" : "pending",
    providerFee: 0,
    platformFee: 0,
    creatorNetAmount: Number(sasPayData.net_amount) || grossAmount,
    checkoutUrl: sasPayData.checkout_url || undefined,
    createdAt: now,
    expiresAt: asString(body.expiresAt) || undefined,
    ...(sasPayData.status === "SUCCESS" ? { confirmedAt: now } : {}),
  };
  invoices.set(invoice.paymentId, invoice);

  return json({ success: true, invoice });
}

async function confirmSandboxInvoice(request: Request, paymentId: string): Promise<Response> {
  const auth = await requireAuthenticatedUser(request);
  if (auth.response) return auth.response;
  const invoice = invoices.get(paymentId);
  if (!invoice) return json({ success: false, error: "Facture SASPay introuvable." }, 404);
  if (invoice.customerUid !== auth.user.id) {
    return json({ success: false, error: "Cette facture n’appartient pas à votre compte." }, 403);
  }
  if (invoice.status === "confirmed") return json({ success: true, invoice });

  const createdAt = Date.parse(invoice.createdAt);
  if (!Number.isFinite(createdAt) || Date.now() - createdAt > MAX_INVOICE_AGE_MS) {
    return json({ success: false, error: "La facture SASPay a expiré." }, 410);
  }

  let sasPayResult: { response: Response; payload: SasPayResponse };
  try {
    sasPayResult = await sasPayRequest(`/payments/${encodeURIComponent(paymentId)}/verify/`, { method: "GET" });
  } catch (error) {
    console.error("SASPay verification failed:", error);
    return json({ success: false, error: "SASPay est momentanément indisponible." }, 502);
  }

  const status = sasPayResult.payload.data?.status?.toUpperCase();
  if (!sasPayResult.response.ok) {
    return json({ success: false, error: sasPayErrorMessage(sasPayResult.payload) }, sasPayResult.response.status || 502);
  }

  if (status === "SUCCESS") {
    const providerAmount = numericValue(
      (sasPayResult.payload.data as any)?.requested_amount,
      (sasPayResult.payload.data as any)?.amounts?.requested,
      sasPayResult.payload.data?.amount,
      (sasPayResult.payload.data as any)?.gross_amount,
      (sasPayResult.payload.data as any)?.paid_amount,
    );
    const providerCurrency = normalizedCurrency((sasPayResult.payload.data as any)?.currency);
    if (providerAmount === null || Math.abs(providerAmount - invoice.grossAmount) > 0.01) {
      return json({ success: false, error: "Le montant confirmé par SASPay ne correspond pas à la facture." }, 409);
    }
    if (!providerCurrency || providerCurrency !== invoice.currency) {
      return json({ success: false, error: "La devise confirmée par SASPay ne correspond pas à la facture." }, 409);
    }
    invoice.status = "confirmed";
    invoice.confirmedAt = new Date().toISOString();
    invoice.creatorNetAmount = Number(sasPayResult.payload.data?.net_amount) || invoice.grossAmount;
    try {
      const admin = getSupabaseAdminClient();
      const { error } = await admin.from("member_entitlements").upsert(
        {
          member_id: invoice.customerUid,
          offer_id: invoice.offerId,
          status: "paid",
          granted_at: invoice.confirmedAt,
          provider: "saspay",
          provider_reference: invoice.paymentId,
          metadata: {
            company_id: invoice.companyId,
            currency: invoice.currency,
            gross_amount: invoice.grossAmount,
            verified_at: invoice.confirmedAt,
          },
        },
        { onConflict: "member_id,offer_id" },
      );
      if (error) throw error;
    } catch (error) {
      invoice.status = "pending";
      console.error("Paid entitlement creation failed:", error);
      return json({ success: false, error: "Le paiement est confirmé, mais l’accès n’a pas pu être activé." }, 500);
    }
    return json({ success: true, invoice });
  }

  if (status === "FAILED" || status === "CANCELLED") {
    invoice.status = "failed";
    return json({ success: false, error: "Le paiement SASPay a échoué.", invoice }, 402);
  }

  return json({ success: false, pending: true, error: "Le paiement SASPay est encore en attente.", invoice }, 202);
}

async function claimFreeOffer(request: Request): Promise<Response> {
  const auth = await requireAuthenticatedUser(request);
  if (auth.response) return auth.response;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const offerId = asString(body?.offerId);
  if (!offerId) return badRequest("L’offre est obligatoire.");

  const { data: offer, error: offerError } = await auth.supabase
    .from("offers")
    .select("id, company_id, status, pricing_type, price_amount")
    .eq("id", offerId)
    .maybeSingle();
  if (offerError || !offer) return json({ success: false, error: "Offre introuvable." }, 404);
  if (asString((offer as any).status).toLowerCase() !== "active") return badRequest("Cette offre n’est plus disponible.");
  const price = Number((offer as any).price_amount);
  const pricingType = asString((offer as any).pricing_type).toLowerCase();
  if (price !== 0 || (pricingType && pricingType !== "free")) {
    return badRequest("Cette offre n’est pas gratuite.");
  }

  try {
    const admin = getSupabaseAdminClient();
    const { error } = await admin.from("member_entitlements").upsert(
      {
        member_id: auth.user.id,
        offer_id: offer.id,
        status: "free",
        granted_at: new Date().toISOString(),
        provider: "free",
        metadata: { company_id: offer.company_id },
      },
      { onConflict: "member_id,offer_id" },
    );
    if (error) throw error;
    return json({ success: true, offerId: offer.id });
  } catch (error) {
    console.error("Free entitlement creation failed:", error);
    return json({ success: false, error: "L’offre gratuite n’a pas pu être activée." }, 500);
  }
}

export async function handleSandboxPaymentRequest(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const createPath = "/api/payment/invoices";
  const confirmMatch = url.pathname.match(/^\/api\/payment\/invoices\/([^/]+)\/test-confirm$/);
  const freeOfferPath = "/api/payment/entitlements/free";

  if (url.pathname === freeOfferPath) {
    if (request.method !== "POST") return json({ success: false, error: "Méthode non prise en charge." }, 405);
    return claimFreeOffer(request);
  }

  if (url.pathname === createPath) {
    if (request.method !== "POST") return json({ success: false, error: "Méthode non prise en charge." }, 405);
    return createSandboxInvoice(request);
  }

  if (confirmMatch) {
    if (import.meta.env.PROD) return json({ success: false, error: "Route indisponible en production." }, 404);
    if (request.method !== "POST") return json({ success: false, error: "Méthode non prise en charge." }, 405);
    return confirmSandboxInvoice(request, decodeURIComponent(confirmMatch[1]));
  }

  return null;
}
