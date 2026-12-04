import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { erroDeFunction } from "@/integrations/supabase/functionError";
import { useCredenciaisProntas } from "@/components/settings/CredenciaisServico";

/** Serviços do Vault que a conexão com o Disparo usa (mesmos nomes da function). */
export const SERVICOS_DISPARO = ["disparo_url", "disparo_api_key"] as const;

/** O Disparo está configurado nesta organização (URL e chave cadastradas). */
export function useDisparoPronto(): boolean {
  return useCredenciaisProntas([...SERVICOS_DISPARO]);
}

export interface ResumoDoEnvio {
  enviados: number;
  sem_telefone: number;
  repetidos: number;
  /** Contatos do grupo que a pessoa consegue ver (a function resolve o grupo sob a RLS dela). */
  lidos: number;
}

/** Manda um grupo para o Disparo pela function, que resolve os contatos no servidor. */
export function useEnviarGrupoParaDisparo() {
  return useMutation({
    mutationFn: async (input: { groupId: string; listName?: string }): Promise<ResumoDoEnvio> => {
      const { data, error } = await supabase.functions.invoke("enviar-para-disparo", {
        body: { group_id: input.groupId, list_name: input.listName },
      });
      if (error) throw await erroDeFunction(error, "Não foi possível enviar o grupo ao Disparo.");
      if (data?.error) throw new Error(data.error);
      return data as ResumoDoEnvio;
    },
  });
}
