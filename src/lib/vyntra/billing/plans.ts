// Fonte única de verdade para planos, preços e limites do Vyntra.
// Para ajustar um limite ou preço, altere apenas este arquivo.
// O limite `null` significa uso ilimitado.

export type BillingPlanId = "start" | "team" | "premium";

export type UsageMetric = "leads" | "proposals" | "whatsapp_campaigns" | "creative_images";

export interface PlanLimits {
  leadsPerMonth: number | null;
  proposalsPerMonth: number | null;
  whatsappCampaignsPerMonth: number | null;
  /** Franquia de criativos com IA. Zero nesta versão; ativada no Vyntra 2.0. */
  creativesPerMonth: number;
}

export interface PlanDefinition {
  id: BillingPlanId;
  name: string;
  priceCents: number;
  limits: PlanLimits;
}

export const PLAN_DEFINITIONS: Record<BillingPlanId, PlanDefinition> = {
  start: {
    id: "start",
    name: "Start",
    priceCents: 79700,
    limits: {
      leadsPerMonth: 300,
      proposalsPerMonth: 50,
      whatsappCampaignsPerMonth: 0,
      creativesPerMonth: 0,
    },
  },
  team: {
    id: "team",
    name: "Team",
    priceCents: 119700,
    limits: {
      leadsPerMonth: 1500,
      proposalsPerMonth: 300,
      whatsappCampaignsPerMonth: 5,
      creativesPerMonth: 0,
    },
  },
  premium: {
    id: "premium",
    name: "Premium",
    priceCents: 199700,
    limits: {
      leadsPerMonth: 10000,
      proposalsPerMonth: null,
      whatsappCampaignsPerMonth: 30,
      creativesPerMonth: 0,
    },
  },
};

export const PLAN_ORDER: BillingPlanId[] = ["start", "team", "premium"];

/** Plano aplicado quando não há assinatura paga ativa. */
export const BASE_PLAN_ID: BillingPlanId = "start";

export const LIMIT_BY_METRIC: Record<UsageMetric, keyof PlanLimits> = {
  leads: "leadsPerMonth",
  proposals: "proposalsPerMonth",
  whatsapp_campaigns: "whatsappCampaignsPerMonth",
  creative_images: "creativesPerMonth",
};

export const METRIC_LABELS: Record<UsageMetric, string> = {
  leads: "Leads recebidos",
  proposals: "Propostas enviadas",
  whatsapp_campaigns: "Campanhas no WhatsApp",
  creative_images: "Criativos com IA",
};

export function getLimit(planId: BillingPlanId, metric: UsageMetric): number | null {
  return PLAN_DEFINITIONS[planId].limits[LIMIT_BY_METRIC[metric]];
}

export function currentPeriod(date: Date = new Date()): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function formatPriceBRL(priceCents: number): string {
  return (priceCents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
