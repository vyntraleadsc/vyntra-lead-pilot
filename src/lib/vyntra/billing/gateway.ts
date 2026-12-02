// Adaptador server-side do gateway de pagamento Pix (SyncPay).
// Credenciais exclusivamente por variáveis de ambiente: SYNCPAY_KEY e SYNCPAY_SECRET.
// Não importar este módulo no cliente.

const GATEWAY_BASE_URL = "https://api.syncpay.com.br";
const GATEWAY_TIMEOUT_MS = 15000;

export class PaymentGatewayNotConfiguredError extends Error {
  constructor() {
    super("Pagamento indisponível no momento. Tente novamente mais tarde.");
    this.name = "PaymentGatewayNotConfiguredError";
  }
}

export interface PixChargeInput {
  amountCents: number;
  description: string;
  customer: { name: string; email: string; document: string };
}

export interface PixCharge {
  chargeId: string;
  qrcodeBase64: string;
  pixCopiaECola: string;
  expiresAt: string | null;
}

interface SyncPayChargeResponse {
  id?: string;
  chargeId?: string;
  qrcode_base64?: string;
  pix_code?: string;
  pix?: { qrcode_base64?: string; copia_e_cola?: string; expires_at?: string };
}

function readCredentials(): { key: string; secret: string } {
  const key = process.env['SYNCPAY_KEY'];
  const secret = process.env['SYNCPAY_SECRET'];
  if (!key || !secret) throw new PaymentGatewayNotConfiguredError();
  return { key, secret };
}

export function isPaymentGatewayConfigured(): boolean {
  return Boolean(process.env['SYNCPAY_KEY'] && process.env['SYNCPAY_SECRET']);
}

export async function createPixCharge(input: PixChargeInput): Promise<PixCharge> {
  const { key, secret } = readCredentials();

  const response = await fetch(`${GATEWAY_BASE_URL}/v1/charges`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
      "X-API-Secret": secret,
    },
    body: JSON.stringify({
      payment_method: "pix",
      amount: input.amountCents,
      description: input.description,
      customer: {
        name: input.customer.name,
        email: input.customer.email,
        cpf: input.customer.document,
      },
    }),
    signal: AbortSignal.timeout(GATEWAY_TIMEOUT_MS),
  });

  const data = (await response.json().catch(() => null)) as SyncPayChargeResponse | null;
  if (!response.ok || !data) {
    throw new Error(`O gateway não gerou a cobrança (HTTP ${response.status}).`);
  }

  return {
    chargeId: String(data.id ?? data.chargeId ?? ""),
    qrcodeBase64: data.pix?.qrcode_base64 ?? data.qrcode_base64 ?? "",
    pixCopiaECola: data.pix?.copia_e_cola ?? data.pix_code ?? "",
    expiresAt: data.pix?.expires_at ?? null,
  };
}
