import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import { useOrganization } from "@/hooks/useSetup";
import { alternarModulo, modulosLigados, type ModuloKey, type Modulos } from "@/lib/modulos";

/**
 * Módulos ligados da organização, com o padrão por baixo. Enquanto a
 * organização carrega, tudo conta como ligado: o menu não pisca sumindo e
 * voltando a cada abertura.
 */
export function useModulos() {
  const { data: org, isLoading } = useOrganization();
  const modulos: Modulos = modulosLigados(org?.modulos);
  const ligado = (key: ModuloKey) => isLoading || modulos[key];
  return { modulos, ligado, carregando: isLoading };
}

/** Liga ou desliga um módulo (RLS: só admin da organização). */
export function useAlternarModulo() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ key, ligado }: { key: ModuloKey; ligado: boolean }) => {
      if (!orgId) throw new Error("Organização não carregada. Recarregue a página.");
      // Lê o valor atual do banco, não do cache, para a troca partir do que está
      // gravado (duas abas trocando ao mesmo tempo ainda podem se cruzar: é um
      // interruptor de admin, e a tela mostra o resultado final).
      const { data: atual, error: erroLeitura } = await supabase
        .from("organizations").select("modulos").eq("id", orgId).maybeSingle();
      if (erroLeitura) throw erroLeitura;
      const novo = alternarModulo(modulosLigados(atual?.modulos), key, ligado);
      const { error } = await supabase
        .from("organizations")
        .update({ modulos: novo, updated_at: new Date().toISOString() })
        .eq("id", orgId);
      if (error) throw error;
      return novo;
    },
    onSuccess: (novo) => {
      queryClient.setQueryData(
        ["organization", orgId],
        (anterior: Record<string, unknown> | undefined) => (anterior ? { ...anterior, modulos: novo } : anterior),
      );
      queryClient.invalidateQueries({ queryKey: ["organization", orgId] });
    },
  });
}
