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
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return badRequest("Corps de requête invalide.");

  const customerUid = asString(body.customerUid);
  const customerEmail = asString(body.customerEmail);
  const offerId = asString(body.offerId);
  const offerName = asString(body.offerName);
  const companyId = asString(body.companyId);
  const creatorId = asString(body.creatorId);
  const currency = asString(body.currency).toUpperCase();
  const countryCode = asString(body.countryCode).toUpperCase();
  const operatorId = asString(body.operatorId);
  const phoneNumber = asString(body.phoneNumber);
  const paymentProvider = asString(body.paymentProvider).toLowerCase();
  const grossAmount = asPositiveAmount(body.grossAmount);

  if (!customerUid || !customerEmail || !offerId || !offerName || !companyId || !creatorId) {
    return badRequest("Les informations client et offre sont incomplètes.");
  }
  if (!grossAmount || !currency || !countryCode || !operatorId || !phoneNumber) {
    return badRequest("Le montant, la devise, le pays, le réseau et le numéro sont obligatoires.");
  }
  if (paymentProvider !== "saspay") {
    return badRequest("Le checkout utilise SASPay comme agrégateur.");
  }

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
  const invoice = invoices.get(paymentId);
  if (!invoice) return json({ success: false, error: "Facture SASPay introuvable." }, 404);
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
    invoice.status = "confirmed";
    invoice.confirmedAt = new Date().toISOString();
    invoice.creatorNetAmount = Number(sasPayResult.payload.data?.net_amount) || invoice.grossAmount;
    return json({ success: true, invoice });
  }

  if (status === "FAILED" || status === "CANCELLED") {
    invoice.status = "failed";
    return json({ success: false, error: "Le paiement SASPay a échoué.", invoice }, 402);
  }

  return json({ success: false, pending: true, error: "Le paiement SASPay est encore en attente.", invoice }, 202);
}

export async function handleSandboxPaymentRequest(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const createPath = "/api/payment/invoices";
  const confirmMatch = url.pathname.match(/^\/api\/payment\/invoices\/([^/]+)\/test-confirm$/);

  if (url.pathname === createPath) {
    if (request.method !== "POST") return json({ success: false, error: "Méthode non prise en charge." }, 405);
    return createSandboxInvoice(request);
  }

  if (confirmMatch) {
    if (request.method !== "POST") return json({ success: false, error: "Méthode non prise en charge." }, 405);
    return confirmSandboxInvoice(request, decodeURIComponent(confirmMatch[1]));
  }

  return null;
}
