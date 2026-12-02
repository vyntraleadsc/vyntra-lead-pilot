// Persistência do módulo de cobrança.
// Usa as tabelas Supabase (migration 20260913000000_vyntra_billing.sql) quando
// SUPABASE_SERVICE_ROLE_KEY estiver configurada; caso contrário, cai para memória
// do processo e isso é exposto no status para não ser confundido com produção.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { BillingPlanId, UsageMetric } from "./plans";

export type SubscriptionStatus = "inactive" | "pending" | "active" | "refused" | "canceled" | "refunded";

export interface Subscription {
  companyId: string;
  planId: BillingPlanId | null;
  pendingPlanId: BillingPlanId | null;
  status: SubscriptionStatus;
  gatewayChargeId: string | null;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  updatedAt: string;
}

export type WebhookResult = "applied" | "duplicate" | "ignored" | "rejected";

export interface WebhookEventRecord {
  id: string;
  eventType: string;
  companyId: string | null;
  gatewayChargeId: string | null;
  result: WebhookResult;
  payload: unknown;
  createdAt: string;
}

export interface BillingStore {
  readonly persistence: "supabase" | "memoria";
  getSubscription(companyId: string): Promise<Subscription | null>;
  findSubscriptionByCharge(chargeId: string): Promise<Subscription | null>;
  saveSubscription(subscription: Subscription): Promise<void>;
  /** Retorna false quando o evento já tinha sido registrado (reenvio do gateway). */
  recordWebhookEvent(event: WebhookEventRecord): Promise<boolean>;
  listWebhookEvents(companyId: string, limit: number): Promise<WebhookEventRecord[]>;
  getUsage(companyId: string, period: string): Promise<Partial<Record<UsageMetric, number>>>;
  incrementUsage(companyId: string, period: string, metric: UsageMetric, amount: number): Promise<number>;
}

class MemoryBillingStore implements BillingStore {
  readonly persistence = "memoria" as const;
  private subscriptions = new Map<string, Subscription>();
  private events = new Map<string, WebhookEventRecord>();
  private usage = new Map<string, number>();

  async getSubscription(companyId: string) {
    return this.subscriptions.get(companyId) ?? null;
  }

  async findSubscriptionByCharge(chargeId: string) {
    for (const subscription of this.subscriptions.values()) {
      if (subscription.gatewayChargeId === chargeId) return subscription;
    }
    return null;
  }

  async saveSubscription(subscription: Subscription) {
    this.subscriptions.set(subscription.companyId, subscription);
  }

  async recordWebhookEvent(event: WebhookEventRecord) {
    if (this.events.has(event.id)) return false;
    this.events.set(event.id, event);
    return true;
  }

  async listWebhookEvents(companyId: string, limit: number) {
    return [...this.events.values()]
      .filter((event) => event.companyId === companyId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }

  async getUsage(companyId: string, period: string) {
    const result: Partial<Record<UsageMetric, number>> = {};
    for (const [key, value] of this.usage) {
      const [keyCompany, keyPeriod, metric] = key.split("|");
      if (keyCompany === companyId && keyPeriod === period) {
        result[metric as UsageMetric] = value;
      }
    }
    return result;
  }

  async incrementUsage(companyId: string, period: string, metric: UsageMetric, amount: number) {
    const key = `${companyId}|${period}|${metric}`;
    const next = (this.usage.get(key) ?? 0) + amount;
    this.usage.set(key, next);
    return next;
  }
}

async function getSupabase(): Promise<SupabaseClient> {
  const { supabaseAdmin } = await import("../../../integrations/supabase/client.server");
  return supabaseAdmin as unknown as SupabaseClient;
}

interface SubscriptionRow {
  company_id: string;
  plan_id: BillingPlanId | null;
  pending_plan_id: BillingPlanId | null;
  status: SubscriptionStatus;
  gateway_charge_id: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  updated_at: string;
}

interface WebhookEventRow {
  id: string;
  event_type: string;
  company_id: string | null;
  gateway_charge_id: string | null;
  result: WebhookResult;
  payload: unknown;
  created_at: string;
}

function toSubscription(row: SubscriptionRow): Subscription {
  return {
    companyId: row.company_id,
    planId: row.plan_id ?? null,
    pendingPlanId: row.pending_plan_id ?? null,
    status: row.status,
    gatewayChargeId: row.gateway_charge_id ?? null,
    currentPeriodStart: row.current_period_start ?? null,
    currentPeriodEnd: row.current_period_end ?? null,
    updatedAt: row.updated_at,
  };
}

function toEventRecord(row: WebhookEventRow): WebhookEventRecord {
  return {
    id: row.id,
    eventType: row.event_type,
    companyId: row.company_id ?? null,
    gatewayChargeId: row.gateway_charge_id ?? null,
    result: row.result,
    payload: row.payload ?? null,
    createdAt: row.created_at,
  };
}

class SupabaseBillingStore implements BillingStore {
  readonly persistence = "supabase" as const;

  async getSubscription(companyId: string) {
    const db = await getSupabase();
    const { data, error } = await db.from("subscriptions").select("*").eq("company_id", companyId).maybeSingle();
    if (error) throw error;
    return data ? toSubscription(data) : null;
  }

  async findSubscriptionByCharge(chargeId: string) {
    const db = await getSupabase();
    const { data, error } = await db
      .from("subscriptions")
      .select("*")
      .eq("gateway_charge_id", chargeId)
      .maybeSingle();
    if (error) throw error;
    return data ? toSubscription(data) : null;
  }

  async saveSubscription(subscription: Subscription) {
    const db = await getSupabase();
    const { error } = await db.from("subscriptions").upsert(
      {
        company_id: subscription.companyId,
        plan_id: subscription.planId,
        pending_plan_id: subscription.pendingPlanId,
        status: subscription.status,
        gateway_charge_id: subscription.gatewayChargeId,
        current_period_start: subscription.currentPeriodStart,
        current_period_end: subscription.currentPeriodEnd,
        updated_at: subscription.updatedAt,
      },
      { onConflict: "company_id" },
    );
    if (error) throw error;
  }

  async recordWebhookEvent(event: WebhookEventRecord) {
    const db = await getSupabase();
    const { error } = await db.from("webhook_events").insert({
      id: event.id,
      provider: "syncpay",
      event_type: event.eventType,
      company_id: event.companyId,
      gateway_charge_id: event.gatewayChargeId,
      result: event.result,
      payload: event.payload,
      created_at: event.createdAt,
    });
    if (error) {
      if (error.code === "23505") return false;
      throw error;
    }
    return true;
  }

  async listWebhookEvents(companyId: string, limit: number) {
    const db = await getSupabase();
    const { data, error } = await db
      .from("webhook_events")
      .select("*")
      .eq("company_id", companyId)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []).map(toEventRecord);
  }

  async getUsage(companyId: string, period: string) {
    const db = await getSupabase();
    const { data, error } = await db
      .from("usage_records")
      .select("metric, quantity")
      .eq("company_id", companyId)
      .eq("period", period);
    if (error) throw error;
    const result: Partial<Record<UsageMetric, number>> = {};
    for (const row of data ?? []) {
      result[row.metric as UsageMetric] = row.quantity;
    }
    return result;
  }

  async incrementUsage(companyId: string, period: string, metric: UsageMetric, amount: number) {
    const db = await getSupabase();
    const { data, error } = await db
      .from("usage_records")
      .select("quantity")
      .eq("company_id", companyId)
      .eq("period", period)
      .eq("metric", metric)
      .maybeSingle();
    if (error) throw error;
    const next = (data?.quantity ?? 0) + amount;
    const { error: upsertError } = await db.from("usage_records").upsert(
      {
        company_id: companyId,
        period,
        metric,
        quantity: next,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "company_id,period,metric" },
    );
    if (upsertError) throw upsertError;
    return next;
  }
}

let cachedStore: BillingStore | undefined;

export function getBillingStore(): BillingStore {
  if (!cachedStore) {
    const configured = Boolean(process.env['SUPABASE_URL'] && process.env['SUPABASE_SERVICE_ROLE_KEY']);
    cachedStore = configured ? new SupabaseBillingStore() : new MemoryBillingStore();
    if (!configured) {
      console.warn("[Billing] SUPABASE_SERVICE_ROLE_KEY ausente: usando armazenamento em memória.");
    }
  }
  return cachedStore;
}
