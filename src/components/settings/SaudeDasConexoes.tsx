import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, Loader2, RotateCw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { erroDeFunction } from "@/integrations/supabase/functionError";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { IntegrationCard } from "@/components/settings/IntegrationCard";
import { StatusPill, type TomStatus } from "@/components/StatusPill";
import { channelMeta } from "@/components/whatsapp/ChannelBadge";
import { PROVIDER_LABEL } from "@/lib/campaign-channels";
import { formatDateTime } from "@/lib/format";
import { invalidarContas, rotuloDaConta, useChannelAccounts, type ContaDeCanal } from "@/hooks/useChannelAccounts";
import { useOrgId } from "@/hooks/useOrgId";
import { useAuth } from "@/hooks/useAuth";

const ESTADO: Record<string, { label: string; tom: TomStatus }> = {
  conectada: { label: "Conectada", tom: "forte" },
  aguardando: { label: "Aguardando", tom: "suave" },
  desconectada: { label: "Desconectada", tom: "alerta" },
  desligada: { label: "Desligada", tom: "neutro" },
  demonstracao: { label: "Exemplo", tom: "neutro" },
};

const SERVICO_LABEL: Record<string, string> = {
  anthropic: "Anthropic", openai: "OpenAI", gemini: "Google Gemini", resend: "Resend", elevenlabs: "ElevenLabs",
  twilio_account_sid: "Twilio (Account SID)", twilio_auth_token: "Twilio (Auth Token)",
  nylas_client_id: "Nylas (Client ID)", nylas_api_key: "Nylas (API Key)",
  salesforce_client_id: "Salesforce (Client ID)", salesforce_client_secret: "Salesforce (Client Secret)",
  google_client_id: "Google (Client ID)", google_client_secret: "Google (Client Secret)",
};

function quando(iso: string | null | undefined): string {
  return iso ? formatDateTime(iso) : "nunca";
}

/** Só Zernio e Evolution têm consulta ao provedor; a Meta confirma pelo webhook. */
function podeTestar(conta: ContaDeCanal): boolean {
  if (conta.estado === "demonstracao") return false; // exemplo não tem provedor para consultar
  return conta.is_active && (conta.provider === "zernio" || (conta.provider === "evolution" && !!conta.evolution_config_id));
}

type Horarios = { ultima_recebida: string | null; ultima_enviada: string | null; ultima_falha: string | null };

function LinhaDaConta({ conta, horarios, onTestar, testando }: { conta: ContaDeCanal; horarios?: Horarios; onTestar: (c: ContaDeCanal) => void; testando: boolean }) {
  const estado = ESTADO[conta.estado] ?? ESTADO.aguardando;
  const { label: canal, Icon } = channelMeta(conta.channel);
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between" data-testid="saude-conta">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Icon className="h-4 w-4 shrink-0" strokeWidth={1.5} style={{ color: "var(--via-text-muted)" }} aria-hidden />
          <span className="truncate text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>{rotuloDaConta(conta)}</span>
          <span className="text-xs" style={{ color: "var(--via-text-muted)" }}>
            {PROVIDER_LABEL[conta.provider as keyof typeof PROVIDER_LABEL] ?? conta.provider} · {canal}
          </span>
          <StatusPill tom={estado.tom}>{estado.label}</StatusPill>
        </div>
        <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>
          Recebida {quando(horarios?.ultima_recebida)} · Enviada {quando(horarios?.ultima_enviada)}
          {horarios?.ultima_falha ? ` · Última falha de envio ${quando(horarios.ultima_falha)}` : ""}
        </p>
        {conta.provider_status_detail && (
          <p className="text-xs" style={{ color: "var(--via-danger)" }}>{conta.provider_status_detail}</p>
        )}
        {conta.provider_checked_at && (
          <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>Conferida no provedor {quando(conta.provider_checked_at)}</p>
        )}
      </div>
      {podeTestar(conta) && (
        <Button size="sm" variant="outline" className="shrink-0 gap-1.5" onClick={() => onTestar(conta)} disabled={testando}>
          {testando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCw className="h-3.5 w-3.5" strokeWidth={1.5} />}
          Testar agora
        </Button>
      )}
    </li>
  );
}

/**
 * Painel de saúde das conexões (revisão de lançamento, recurso 3): num lugar
 * só, cada conta de canal com estado, última mensagem recebida e enviada e a
 * última falha, mais as chaves cadastradas. "Testar agora" pergunta ao
 * provedor (Zernio: todas as contas; Evolution: a instância) e grava o estado.
 */
export function SaudeDasConexoes({ abrirPorPadrao = false }: { abrirPorPadrao?: boolean }) {
  const { isAdmin } = useAuth();
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  const { data: contas, isLoading } = useChannelAccounts();
  const [testando, setTestando] = useState<string | null>(null);
  const { data: horarios } = useQuery({
    queryKey: ["saude-contas", orgId],
    enabled: !!orgId && isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("saude_das_contas");
      if (error) throw error;
      return new Map((data ?? []).map((h) => [h.id, h as Horarios]));
    },
  });
  const { data: chaves } = useQuery({
    queryKey: ["saude-chaves", orgId],
    enabled: !!orgId && isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("api_keys_registry")
        .select("service_name, label, is_active, updated_at")
        .order("service_name");
      if (error) throw error;
      return data ?? [];
    },
  });

  const ativas = (contas ?? []).filter((c) => c.is_active);
  const fora = ativas.filter((c) => c.estado === "desconectada").length;
  const status = ativas.length === 0 ? "ausente" : fora > 0 ? "pendente" : "ok";
  const statusLabel = ativas.length === 0
    ? "Nenhuma conta"
    : fora > 0
      ? `${fora} de ${ativas.length} desconectada${fora > 1 ? "s" : ""}`
      : `${ativas.length} conectada${ativas.length > 1 ? "s" : ""}`;

  const testar = async (conta: ContaDeCanal) => {
    setTestando(conta.id);
    try {
      const chamada = conta.provider === "zernio"
        ? supabase.functions.invoke("zernio-sync-status", { body: { action: "agora" } })
        : supabase.functions.invoke("evolution-sync-status", { body: { instance_id: conta.evolution_config_id } });
      const { data, error } = await chamada;
      if (error) throw await erroDeFunction(error, "Não deu para consultar o provedor.");
      if (data?.error) throw new Error(data.error);
      invalidarContas(queryClient, orgId);
      queryClient.invalidateQueries({ queryKey: ["saude-contas", orgId] });
      toast.success("Estado conferido no provedor.");
    } catch (e) {
      toast.error(mensagemDeErro(e, "consultar o provedor"));
    } finally {
      setTestando(null);
    }
  };

  return (
    <IntegrationCard
      icon={Activity}
      title="Saúde das conexões"
      purpose="Está funcionando agora? Cada canal com a última mensagem que entrou e saiu, e cada chave cadastrada."
      recomendacao="recomendado"
      status={status}
      statusLabel={statusLabel}
      abrirPorPadrao={abrirPorPadrao}
      testId="integration-saude"
    >
      {isLoading ? (
        <Skeleton className="h-24 w-full" />
      ) : ativas.length === 0 ? (
        <p className="text-sm" style={{ color: "var(--via-text-muted)" }}>
          Nenhuma conta de canal ativa. Conecte um canal no card acima.
        </p>
      ) : (
        <ul className="divide-y" style={{ borderColor: "var(--via-border)" }} aria-label="Contas de canal">
          {ativas.map((conta) => (
            <LinhaDaConta key={conta.id} conta={conta} horarios={horarios?.get(conta.id)} onTestar={testar} testando={testando === conta.id} />
          ))}
        </ul>
      )}
      {isAdmin && (chaves ?? []).length > 0 && (
        <div className="mt-3 space-y-1">
          <p className="text-xs font-medium" style={{ color: "var(--via-text-primary)" }}>Chaves cadastradas</p>
          <ul className="space-y-1" aria-label="Chaves cadastradas">
            {(chaves ?? []).map((k) => (
              <li key={k.service_name} className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: "var(--via-text-body)" }}>
                <span>{SERVICO_LABEL[k.service_name] ?? k.label ?? k.service_name}</span>
                <span style={{ color: "var(--via-text-muted)" }}>
                  {k.is_active === false ? "desativada" : "ativa"} · atualizada {quando(k.updated_at)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </IntegrationCard>
  );
}
