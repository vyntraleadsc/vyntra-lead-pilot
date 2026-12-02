import { PaymentGatewayNotConfiguredError } from "./gateway";
import { applyGatewayEvent, BillingError, getMerchantStatus, startPixCheckout } from "./service";

const BILLING_PREFIX = "/api/billing/";

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

async function readJsonBody(request: Request): Promise<unknown> {
  const text = await request.text();
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new BillingError("JSON inválido no corpo da requisição.", 400);
  }
}

interface CheckoutRequestBody {
  planId?: unknown;
  customer?: { name?: unknown; email?: unknown; document?: unknown };
}

function isWebhookAuthorized(request: Request): boolean {
  const expected = process.env['SYNCPAY_WEBHOOK_SECRET'];
  if (!expected) return false;
  const provided =
    request.headers.get("x-webhook-token") ??
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ??
    "";
  return provided === expected;
}

export async function handleBillingApiRequest(request: Request): Promise<Response | null> {
  const pathname = new URL(request.url).pathname;
  if (!pathname.startsWith(BILLING_PREFIX)) return null;

  const action = pathname.slice(BILLING_PREFIX.length);

  try {
    if (action === "status" && request.method === "GET") {
      return jsonResponse(await getMerchantStatus());
    }

    if (action === "checkout" && request.method === "POST") {
      const body = (await readJsonBody(request)) as CheckoutRequestBody;
      const result = await startPixCheckout({
        planId: body.planId,
        customer: {
          name: body.customer?.name,
          email: body.customer?.email,
          document: body.customer?.document,
        },
      });
      return jsonResponse({ success: true, ...result });
    }

    if (action === "webhook" && request.method === "POST") {
      if (!isWebhookAuthorized(request)) {
        return jsonResponse({ error: "Não autorizado." }, 401);
      }
      const body = await readJsonBody(request);
      const result = await applyGatewayEvent(body);
      return jsonResponse(result, result.httpCode);
    }

    return jsonResponse({ error: "Rota não encontrada." }, 404);
  } catch (err) {
    if (err instanceof BillingError) {
      return jsonResponse({ error: err.message }, err.httpCode);
    }
    if (err instanceof PaymentGatewayNotConfiguredError) {
      return jsonResponse({ error: err.message }, 503);
    }
    console.error("[Billing API Error]:", err);
    return jsonResponse({ error: "Erro interno no módulo de cobrança." }, 500);
  }
}
