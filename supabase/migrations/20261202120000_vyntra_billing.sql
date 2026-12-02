-- ============================================================================
-- MIGRATION: 20261202120000_vyntra_billing.sql
-- Planos, assinaturas, consumo mensal e eventos de webhook do Vyntra 1.0
-- ============================================================================

-- 1. Planos (espelho da configuração em src/lib/vyntra/billing/plans.ts)
CREATE TABLE IF NOT EXISTS public.billing_plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  leads_per_month INTEGER,
  proposals_per_month INTEGER,
  whatsapp_campaigns_per_month INTEGER,
  creatives_per_month INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 2. Assinaturas (uma por empresa)
CREATE TABLE IF NOT EXISTS public.subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id TEXT NOT NULL UNIQUE REFERENCES public.companies(id) ON DELETE CASCADE,
  plan_id TEXT REFERENCES public.billing_plans(id),
  pending_plan_id TEXT REFERENCES public.billing_plans(id),
  status TEXT NOT NULL DEFAULT 'inactive'
    CHECK (status IN ('inactive', 'pending', 'active', 'refused', 'canceled', 'refunded')),
  gateway_charge_id TEXT,
  current_period_start TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- 3. Consumo mensal por métrica (período no formato AAAA-MM)
CREATE TABLE IF NOT EXISTS public.usage_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id TEXT NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  period TEXT NOT NULL,
  metric TEXT NOT NULL CHECK (metric IN ('leads', 'proposals', 'whatsapp_campaigns', 'creative_images')),
  quantity INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE (company_id, period, metric)
);

-- 4. Eventos recebidos do gateway de pagamento (id = chave de idempotência)
CREATE TABLE IF NOT EXISTS public.webhook_events (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL DEFAULT 'syncpay',
  event_type TEXT NOT NULL,
  company_id TEXT REFERENCES public.companies(id) ON DELETE SET NULL,
  gateway_charge_id TEXT,
  result TEXT NOT NULL CHECK (result IN ('applied', 'duplicate', 'ignored', 'rejected')),
  payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_gateway_charge ON public.subscriptions(gateway_charge_id);
CREATE INDEX IF NOT EXISTS idx_usage_records_company_period ON public.usage_records(company_id, period);
CREATE INDEX IF NOT EXISTS idx_webhook_events_company_created ON public.webhook_events(company_id, created_at DESC);

-- RLS ativo. Sem políticas para anon/authenticated: o acesso é feito pelo servidor
-- com a service role. Apenas a tabela de planos é pública para leitura.
ALTER TABLE public.billing_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usage_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Leitura publica de planos ativos" ON public.billing_plans
  FOR SELECT USING (is_active = true);

-- Seed dos planos (valores em centavos)
INSERT INTO public.billing_plans (id, name, price_cents, leads_per_month, proposals_per_month, whatsapp_campaigns_per_month, creatives_per_month)
VALUES
  ('start', 'Start', 79700, 300, 50, 0, 0),
  ('team', 'Team', 119700, 1500, 300, 5, 0),
  ('premium', 'Premium', 199700, 10000, NULL, 30, 0)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  price_cents = EXCLUDED.price_cents,
  leads_per_month = EXCLUDED.leads_per_month,
  proposals_per_month = EXCLUDED.proposals_per_month,
  whatsapp_campaigns_per_month = EXCLUDED.whatsapp_campaigns_per_month,
  creatives_per_month = EXCLUDED.creatives_per_month,
  updated_at = timezone('utc'::text, now());

-- Histórico de criativos começa no lançamento, com consumo zero.
INSERT INTO public.usage_records (company_id, period, metric, quantity)
VALUES ('vyntra-automotive', '2026-12', 'creative_images', 0)
ON CONFLICT (company_id, period, metric) DO NOTHING;
