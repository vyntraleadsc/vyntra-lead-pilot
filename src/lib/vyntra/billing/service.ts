import {
  BASE_PLAN_ID,
  METRIC_LABELS,
  PLAN_DEFINITIONS,
  currentPeriod,
  getLimit,
  type BillingPlanId,
  type UsageMetric,
} from "./plans";
import { createPixCharge, isPaymentGatewayConfigured } from "./gateway";
import { CREATIVES_ENABLED } from "./creatives";
import { getBillingStore, type Subscription, type WebhookResult } from "./store";

export const BILLING_COMPANY_ID = "vyntra-automotive";

const PERIOD_DAYS = 30;
const HISTORY_LIMIT = 20;

export class BillingError extends Error {
  constructor(
    message: string,
    public readonly httpCode: number,
  ) {
    super(message);
    this.name = "BillingError";
  }
}

type GatewayOutcome = "approved" | "refused" | "canceled" | "refunded";

const OUTCOME_BY_STATUS: Record<string, GatewayOutcome> = {
  approved: "approved",
  paid: "approved",
  completed: "approved",
  confirmed: "approved",
  succeeded: "approved",
  aprovado: "approved",
  pago: "approved",
  refused: "refused",
  failed: "refused",
  declined: "refused",
  rejected: "refused",
  expired: "refused",
  recusado: "refused",
  canceled: "canceled",
  cancelled: "canceled",
  cancelado: "canceled",
  refunded: "refunded",
  reembolsado: "refunded",
  chargeback: "refunded",
};

export interface GatewayEvent {
  eventId: string;
  eventType: string;
  chargeId: string | null;
  outcome: GatewayOutcome | null;
}

function lastSegment(value: string): string {
  return value.toLowerCase().split(".").pop() ?? "";
}

interface GatewayFields {
  id?: unknown;
  charge_id?: unknown;
  status?: unknown;
}

interface GatewayPayload extends GatewayFields {
  data?: GatewayFields;
  event?: unknown;
  type?: unknown;
}

export function parseGatewayEvent(body: unknown): GatewayEvent {
  const root = (body ?? {}) as GatewayPayload;
  const data: GatewayFields = root.data ?? root;
  const chargeId = data.id ?? data.charge_id ?? root.charge_id ?? null;

  const candidates = [data.status, root.status, root.event, root.type]
    .filter((value): value is string => typeof value === "string")
    .map(lastSegment);
  const matched = candidates.find((candidate) => OUTCOME_BY_STATUS[candidate]);
  const outcome = matched ? (OUTCOME_BY_STATUS[matched] ?? null) : null;

  const eventType = outcome ?? "unknown";
  const chargeKey = chargeId ? String(chargeId) : null;

  return {
    eventId: `syncpay:${eventType}:${chargeKey ?? "sem-cobranca"}`,
    eventType,
    chargeId: chargeKey,
    outcome,
  };
}

function emptySubscription(companyId: string): Subscription {
  return {
    companyId,
    planId: null,
    pendingPlanId: null,
    status: "inactive",
    gatewayChargeId: null,
    currentPeriodStart: null,
    currentPeriodEnd: null,
    updatedAt: new Date().toISOString(),
  };
}

function isPaidAndCurrent(subscription: Subscription | null, now: Date): boolean {
  if (!subscription || subscription.status !== "active" || !subscription.planId) return false;
  if (!subscription.currentPeriodEnd) return true;
  return new Date(subscription.currentPeriodEnd) > now;
}

export function effectivePlanId(subscription: Subscription | null, now: Date = new Date()): BillingPlanId {
  return isPaidAndCurrent(subscription, now) && subscription?.planId ? subscription.planId : BASE_PLAN_ID;
}

function applyOutcome(subscription: Subscription, outcome: GatewayOutcome, now: Date): Subscription {
  const updatedAt = now.toISOString();

  switch (outcome) {
    case "approved": {
      const planId = subscription.pendingPlanId ?? subscription.planId;
      if (!planId) return subscription;
      const periodEnd = new Date(now.getTime() + PERIOD_DAYS * 86400000);
      return {
        ...subscription,
        planId,
        pendingPlanId: null,
        status: "active",
        currentPeriodStart: updatedAt,
        currentPeriodEnd: periodEnd.toISOString(),
        updatedAt,
      };
    }
    case "refused":
      return {
        ...subscription,
        pendingPlanId: null,
        status: subscription.status === "active" ? "active" : "refused",
        updatedAt,
      };
    case "canceled":
      return { ...subscription, pendingPlanId: null, status: "canceled", updatedAt };
    case "refunded":
      return { ...subscription, pendingPlanId: null, status: "refunded", updatedAt };
  }
}

export async function applyGatewayEvent(
  body: unknown,
): Promise<{ httpCode: number; result: WebhookResult; message: string }> {
  const store = getBillingStore();
  const event = parseGatewayEvent(body);
  const subscription = event.chargeId ? await store.findSubscriptionByCharge(event.chargeId) : null;
  const now = new Date();

  const result: WebhookResult = !event.outcome || !subscription ? "ignored" : "applied";
  const recorded = await store.recordWebhookEvent({
    id: event.eventId,
    eventType: event.eventType,
    companyId: subscription?.companyId ?? null,
    gatewayChargeId: event.chargeId,
    result,
    payload: body,
    createdAt: now.toISOString(),
  });

  if (!recorded) {
    return { httpCode: 200, result: "duplicate", message: "Evento já processado." };
  }
  if (result === "ignored" || !subscription || !event.outcome) {
    return { httpCode: 200, result: "ignored", message: "Evento sem cobrança conhecida." };
  }

  await store.saveSubscription(applyOutcome(subscription, event.outcome, now));
  return { httpCode: 200, result: "applied", message: "Assinatura atualizada." };
}

export interface CheckoutInput {
  planId: unknown;
  customer: { name: unknown; email: unknown; document: unknown };
}

export async function startPixCheckout(input: CheckoutInput) {
  const planId = input.planId;
  if (typeof planId !== "string" || !(planId in PLAN_DEFINITIONS)) {
    throw new BillingError("Plano inválido.", 400);
  }
  const { name, email, document } = input.customer;
  if (typeof name !== "string" || !name.trim() || typeof email !== "string" || !email.includes("@")) {
    throw new BillingError("Informe nome e e-mail válidos para gerar o Pix.", 400);
  }
  if (typeof document !== "string" || !document.trim()) {
    throw new BillingError("Informe CPF ou CNPJ para gerar o Pix.", 400);
  }

  const plan = PLAN_DEFINITIONS[planId as BillingPlanId];
  const charge = await createPixCharge({
    amountCents: plan.priceCents,
    description: `Vyntra ${plan.name} - assinatura mensal`,
    customer: { name: name.trim(), email: email.trim(), document: document.trim() },
  });
  if (!charge.chargeId) {
    throw new BillingError("O gateway não retornou a identificação da cobrança.", 502);
  }

  const store = getBillingStore();
  const current = (await store.getSubscription(BILLING_COMPANY_ID)) ?? emptySubscription(BILLING_COMPANY_ID);
  await store.saveSubscription({
    ...current,
    pendingPlanId: plan.id,
    gatewayChargeId: charge.chargeId,
    updatedAt: new Date().toISOString(),
  });

  return {
    chargeId: charge.chargeId,
    plan: plan.id,
    qrcodeBase64: charge.qrcodeBase64,
    pixCopiaECola: charge.pixCopiaECola,
    expiresAt: charge.expiresAt,
  };
}

export async function checkUsageQuota(companyId: string, metric: UsageMetric) {
  const store = getBillingStore();
  const now = new Date();
  const subscription = await store.getSubscription(companyId);
  const planId = effectivePlanId(subscription, now);
  const limit = getLimit(planId, metric);
  const used = (await store.getUsage(companyId, currentPeriod(now)))[metric] ?? 0;
  return { allowed: limit === null || used < limit, used, limit, planId };
}

export async function recordUsage(companyId: string, metric: UsageMetric, amount = 1) {
  return getBillingStore().incrementUsage(companyId, currentPeriod(), metric, amount);
}

const HISTORY_LABELS: Record<string, string> = {
  approved: "Pagamento aprovado",
  refused: "Pagamento recusado",
  canceled: "Assinatura cancelada",
  refunded: "Pagamento reembolsado",
  unknown: "Evento recebido",
};

export async function getMerchantStatus() {
  const store = getBillingStore();
  const now = new Date();
  const subscription = await store.getSubscription(BILLING_COMPANY_ID);
  const planId = effectivePlanId(subscription, now);
  const plan = PLAN_DEFINITIONS[planId];
  const period = currentPeriod(now);
  const usage = await store.getUsage(BILLING_COMPANY_ID, period);
  const events = await store.listWebhookEvents(BILLING_COMPANY_ID, HISTORY_LIMIT);

  return {
    period,
    plan: { id: plan.id, name: plan.name, priceCents: plan.priceCents },
    subscription: {
      status: subscription?.status ?? "inactive",
      planPaid: isPaidAndCurrent(subscription, now),
      pendingPlanId: subscription?.pendingPlanId ?? null,
      currentPeriodEnd: subscription?.currentPeriodEnd ?? null,
    },
    usage: (Object.keys(METRIC_LABELS) as UsageMetric[]).map((metric) => ({
      metric,
      label: METRIC_LABELS[metric],
      used: usage[metric] ?? 0,
      limit: getLimit(planId, metric),
    })),
    creatives: {
      enabled: CREATIVES_ENABLED,
      used: usage.creative_images ?? 0,
      limit: plan.limits.creativesPerMonth,
      releaseLabel: "Vyntra 2.0",
    },
    history: events.map((event) => ({
      id: event.id,
      createdAt: event.createdAt,
      label: HISTORY_LABELS[event.eventType] ?? HISTORY_LABELS['unknown'],
      result: event.result,
    })),
    gatewayConfigured: isPaymentGatewayConfigured(),
    persistence: store.persistence,
  };
}
