import { useAIConfig } from "@/hooks/useAIConfig";
import { useChannelAccounts } from "@/hooks/useChannelAccounts";
import type { SituacaoDaIA } from "@/lib/iaDaConversa";

/**
 * IA da empresa e de cada número, para o selo da conversa. Enquanto carrega (ou
 * se a leitura falhar) devolve null: o selo não afirma "IA ativa" nem "sem IA"
 * sem saber.
 */
export function useSituacaoDaIA(): SituacaoDaIA | null {
  const { data: config, isSuccess: configLida } = useAIConfig();
  const { data: contas, isSuccess: contasLidas } = useChannelAccounts();
  if (!configLida || !contasLidas) return null;
  return { iaDaEmpresaLigada: config?.is_active === true, contas: contas ?? [] };
}
