import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Clock, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { formatPriceBRL } from "@/lib/vyntra/billing/plans";

interface MerchantStatus {
  period: string;
  plan: { id: string; name: string; priceCents: number };
  subscription: {
    status: string;
    planPaid: boolean;
    pendingPlanId: string | null;
    currentPeriodEnd: string | null;
  };
  usage: { metric: string; label: string; used: number; limit: number | null }[];
  creatives: { enabled: boolean; used: number; limit: number; releaseLabel: string };
  history: { id: string; createdAt: string; label: string; result: string }[];
  gatewayConfigured: boolean;
  persistence: "supabase" | "memoria";
}

const STATUS_LABELS: Record<string, string> = {
  inactive: "Sem assinatura paga",
  pending: "Aguardando pagamento",
  active: "Ativa",
  refused: "Pagamento recusado",
  canceled: "Cancelada",
  refunded: "Reembolsada",
};

const RESULT_LABELS: Record<string, string> = {
  applied: "Aplicado",
  duplicate: "Já processado",
  ignored: "Ignorado",
  rejected: "Rejeitado",
};

function formatDate(iso: string | null): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function MerchantPanel() {
  const [status, setStatus] = useState<MerchantStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/billing/status");
      if (!res.ok) throw new Error("Falha ao carregar o plano.");
      setStatus((await res.json()) as MerchantStatus);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao carregar o plano.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (!status) {
    return (
      <div className="p-6 md:p-10">
        <p className="text-sm text-muted-foreground">
          {loading ? "Carregando plano e uso..." : error ?? "Não foi possível carregar."}
        </p>
        {!loading && (
          <Button variant="outline" size="sm" className="mt-4" onClick={load}>
            Tentar novamente
          </Button>
        )}
      </div>
    );
  }

  const usageFor = (metric: string) => status.usage.find((u) => u.metric === metric);

  return (
    <div className="space-y-6 p-6 md:p-10">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Meu plano e uso</h1>
        <p className="text-sm text-muted-foreground">Período de referência: {status.period} (UTC)</p>
      </header>

      {!status.gatewayConfigured && (
        <Card className="flex items-start gap-3 border-amber-500/40 bg-amber-500/5 p-4">
          <AlertTriangle className="mt-0.5 size-4 text-amber-500" />
          <p className="text-sm">
            O pagamento ainda não está configurado. Defina as credenciais de cobrança no cofre do
            CrieFy para liberar a contratação de planos.
          </p>
        </Card>
      )}

      {status.persistence === "memoria" && (
        <Card className="flex items-start gap-3 border-amber-500/40 bg-amber-500/5 p-4">
          <AlertTriangle className="mt-0.5 size-4 text-amber-500" />
          <p className="text-sm">
            Os dados de cobrança estão em memória temporária. Eles serão perdidos quando o servidor
            reiniciar até o banco de dados ser configurado.
          </p>
        </Card>
      )}

      <Card className="grid gap-4 p-5 md:grid-cols-3">
        <div>
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Plano atual</p>
          <p className="mt-1 text-xl font-semibold">{status.plan.name}</p>
          <p className="text-sm text-muted-foreground">{formatPriceBRL(status.plan.priceCents)}/mês</p>
        </div>
        <div>
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Situação</p>
          <p className="mt-1 text-sm font-medium">
            {STATUS_LABELS[status.subscription.status] ?? status.subscription.status}
          </p>
          {status.subscription.pendingPlanId && (
            <p className="text-xs text-muted-foreground">Aguardando confirmação do pagamento</p>
          )}
        </div>
        <div>
          <p className="text-xs uppercase tracking-wider text-muted-foreground">Renova até</p>
          <p className="mt-1 text-sm font-medium">{formatDate(status.subscription.currentPeriodEnd)}</p>
        </div>
      </Card>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Uso no período</h2>
        <Card className="space-y-4 p-5">
          {(["leads", "proposals", "whatsapp_campaigns"] as const).map((metric) => {
            const item = usageFor(metric);
            if (!item) return null;
            const limit = item.limit;
            const unlimited = limit === null;
            const percent =
              limit === null || limit === 0 ? 0 : Math.min(100, Math.round((item.used / limit) * 100));
            return (
              <div key={metric} className="space-y-1.5">
                <div className="flex items-center justify-between text-sm">
                  <span>{item.label}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {item.used} de {unlimited ? "ilimitado" : item.limit}
                  </span>
                </div>
                {!unlimited && <Progress value={percent} />}
              </div>
            );
          })}
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Criativos</h2>
        <Card className="flex flex-col gap-3 p-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <Sparkles className="size-5 text-primary" />
            <div>
              <p className="text-sm font-medium">Criativos com IA</p>
              <p className="text-xs text-muted-foreground">
                {status.creatives.used} de {status.creatives.limit} neste período. Disponível no{" "}
                {status.creatives.releaseLabel}.
              </p>
            </div>
          </div>
          <Badge variant="outline" className="w-fit">
            Em breve
          </Badge>
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Histórico de cobranças</h2>
        <Card className="divide-y divide-border p-0">
          {status.history.length === 0 && (
            <p className="p-5 text-sm text-muted-foreground">Nenhum evento de cobrança registrado.</p>
          )}
          {status.history.map((event) => (
            <div key={event.id} className="flex items-center justify-between gap-4 px-5 py-3 text-sm">
              <div className="flex items-center gap-2">
                <Clock className="size-3.5 text-muted-foreground" />
                <span>{event.label}</span>
              </div>
              <div className="flex items-center gap-3 text-xs text-muted-foreground">
                <span>{RESULT_LABELS[event.result] ?? event.result}</span>
                <span>{formatDate(event.createdAt)}</span>
              </div>
            </div>
          ))}
        </Card>
      </section>
    </div>
  );
}
