import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { erroDeFunction } from "@/integrations/supabase/functionError";
import { useCredenciaisProntas } from "@/components/settings/CredenciaisServico";

/** Serviços do Vault que a conexão com o Fecha+ usa (mesmos nomes da function). */
export const SERVICOS_FECHAMAIS = ["fechamais_url", "fechamais_api_key"] as const;

/** O Fecha+ está configurado nesta organização (URL e chave cadastradas). */
export function useFechaMaisPronto(): boolean {
  return useCredenciaisProntas([...SERVICOS_FECHAMAIS]);
}

export interface PropostaEnviada {
  public_url: string;
  proposal_id: string | null;
  activity_id: string | null;
  /** Pedido há menos de 10 minutos: a function devolveu o mesmo link em vez de criar outra. */
  reutilizada?: boolean;
}

/** Pede a proposta ao Fecha+ pela function enviar-proposta e atualiza a linha do tempo. */
export function useEnviarPropostaFechaMais() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { dealId: string; origem?: "botao" | "etapa" }): Promise<PropostaEnviada> => {
      const { data, error } = await supabase.functions.invoke("enviar-proposta", {
        body: { deal_id: input.dealId, origem: input.origem ?? "botao" },
      });
      if (error) throw await erroDeFunction(error, "Não foi possível enviar a proposta ao Fecha+.");
      if (data?.error) throw new Error(data.error);
      return data as PropostaEnviada;
    },
    onSuccess: (_r, input) => {
      queryClient.invalidateQueries({ queryKey: ["deal", input.dealId] });
      queryClient.invalidateQueries({ queryKey: ["activities"] });
    },
  });
}
