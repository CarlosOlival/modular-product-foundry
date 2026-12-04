import { useAuth } from "@/hooks/useAuth";
import { useChannelAccounts } from "@/hooks/useChannelAccounts";
import { useEmailConnection } from "@/hooks/useEmailConnection";
import { useInvites } from "@/hooks/useInvites";
import { useModulos } from "@/hooks/useModulos";
import { useOrgApiKey } from "@/hooks/useOrgApiKey";
import { useOrganization, useSetupProgress } from "@/hooks/useSetup";
import { useSetupChecklist } from "@/hooks/useSetupChecklist";
import { useTeamManagement } from "@/hooks/useTeamManagement";
import { pendenciasDeConfiguracao, type PendenciaDeConfiguracao } from "@/lib/faltaConfigurar";

/**
 * As pendências de configuração da organização: a lista do card "Falta
 * configurar" do Dashboard e dos primeiros passos da home vazia (DS SUBIDO).
 * `carregando` enquanto alguma consulta não respondeu; nesse meio-tempo
 * `itens` é vazio. Só faz sentido para admin: quem chama decide pelo papel
 * antes, para o membro não pagar as consultas.
 */
export function usePendenciasDeConfiguracao(): { carregando: boolean; itens: PendenciaDeConfiguracao[] } {
  const { user } = useAuth();
  const { data: org, isLoading: carregandoOrg } = useOrganization();
  const { data: progresso } = useSetupProgress();
  const { ligado, carregando: carregandoModulos } = useModulos();
  const { data: contas } = useChannelAccounts();
  const checklist = useSetupChecklist();
  const { members, isLoading: carregandoEquipe } = useTeamManagement();
  const { data: convites, isLoading: carregandoConvites } = useInvites();
  const { data: conexaoEmail, isLoading: carregandoGmail } = useEmailConnection();
  const { data: temResend, isLoading: carregandoResend } = useOrgApiKey("resend");

  const carregando = carregandoOrg || carregandoModulos || checklist.carregando || carregandoEquipe
    || carregandoConvites || carregandoGmail || carregandoResend || !progresso || contas === undefined;
  if (carregando) return { carregando: true, itens: [] };

  const itens = pendenciasDeConfiguracao({
    empresaOk: !!org?.name?.trim() && !!org?.business_sector,
    checklist,
    passos: progresso.completed_steps ?? [],
    ligado,
    precisaReconectar: contas.some((c) => c.is_active && c.estado === "desconectada"),
    equipeFeita: members.some((m) => m.id !== user?.id && m.is_approved && m.is_active) || (convites ?? []).length > 0,
    emailFeito: !!conexaoEmail || !!temResend,
  });
  return { carregando: false, itens };
}
