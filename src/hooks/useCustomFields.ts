import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useOrgId } from "@/hooks/useOrgId";
import type { Json } from "@/integrations/supabase/types";
import {
  alteracoesDosCampos, chaveDoRotulo, ehChaveDoSistema, motivoDosCampos, opcoesDoCampo, temAlteracao, valoresIniciais,
  type AlteracoesDosCampos, type DefinicaoDoCampo, type EntidadeDoCampo, type RascunhoDoCampo, type ValorNoFormulario,
  type ValoresDosCampos,
} from "@/lib/camposPersonalizados";

const CHAVE = "custom-fields";
const SEM_CAMPOS: DefinicaoDoCampo[] = [];

const TABELA_DA_ENTIDADE = { contact: "contacts", company: "companies", deal: "deals" } as const;
/** Lista que recarrega depois de gravar os campos de um registro. */
const CONSULTAS_DA_ENTIDADE = { contact: ["contacts", "contact"], company: ["companies", "company"], deal: ["deals", "deal"] } as const;

/**
 * Campos personalizados de uma entidade, na ordem definida em Configurações.
 * Definição com chave do sistema (uma planilha importada com a coluna
 * "utm_source", por exemplo) fica de fora: o campo deixaria a pessoa editar ou
 * apagar o rastreio e o endereço do contato no canal.
 */
export function useCustomFields(entidade: EntidadeDoCampo) {
  const orgId = useOrgId();
  return useQuery({
    queryKey: [CHAVE, orgId, entidade],
    enabled: !!orgId,
    queryFn: async (): Promise<DefinicaoDoCampo[]> => {
      const { data, error } = await supabase
        .from("custom_field_definitions").select("*")
        .eq("org_id", orgId!).eq("entity_type", entidade)
        .order("field_order", { ascending: true }).order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []).filter((def) => !ehChaveDoSistema(def.field_key));
    },
  });
}

/** Cria um campo (a chave nasce do nome e não muda mais) ou edita nome, opções e obrigatoriedade. */
export function useSaveCustomField(entidade: EntidadeDoCampo) {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (entrada: RascunhoDoCampo & { id?: string; obrigatorio: boolean; ordem: number }) => {
      if (!orgId) throw new Error("Organização não carregada.");
      const comum = {
        field_label: entrada.rotulo.trim(),
        options: opcoesDoCampo(entrada.opcoes),
        is_required: entrada.obrigatorio,
      };
      const { error } = entrada.id
        ? await supabase.from("custom_field_definitions").update(comum).eq("id", entrada.id)
        : await supabase.from("custom_field_definitions").insert({
          ...comum,
          org_id: orgId,
          entity_type: entidade,
          field_key: chaveDoRotulo(entrada.rotulo),
          field_type: entrada.tipo,
          field_order: entrada.ordem,
        });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [CHAVE, orgId, entidade] }),
  });
}

/** Remove o campo. Os valores já gravados nos registros ficam no banco, só deixam de aparecer. */
export function useDeleteCustomField(entidade: EntidadeDoCampo) {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("custom_field_definitions").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [CHAVE, orgId, entidade] }),
  });
}

/**
 * Grava a ordem da lista: cada campo recebe a posição dele. Só as linhas cuja
 * posição mudou são escritas. Regravar a lista inteira resolve o empate (campos
 * da importação nascem todos com ordem 0) e não deixa dois campos na mesma
 * posição se uma escrita falhar no meio: basta ordenar de novo.
 */
export function useReorderCustomFields(entidade: EntidadeDoCampo) {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (naOrdem: DefinicaoDoCampo[]) => {
      const mudaram = naOrdem.map((campo, posicao) => ({ campo, posicao })).filter(({ campo, posicao }) => campo.field_order !== posicao);
      const respostas = await Promise.all(mudaram.map(({ campo, posicao }) =>
        supabase.from("custom_field_definitions").update({ field_order: posicao }).eq("id", campo.id)));
      const comErro = respostas.find((r) => r.error);
      if (comErro?.error) throw comErro.error;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: [CHAVE, orgId, entidade] }),
  });
}

/**
 * Mescla as alterações no `custom_fields` do registro, no banco: só as chaves que
 * a pessoa mudou são gravadas ou removidas. O rastreio e os dados do canal que o
 * servidor grava no mesmo registro não passam pelo navegador.
 */
async function mesclarNoBanco(entidade: EntidadeDoCampo, id: string, alteracoes: AlteracoesDosCampos): Promise<void> {
  // A função nasce na migration 20261113150000 e entra nos tipos gerados na
  // próxima regeneração; até lá o nome não está na lista conhecida do cliente.
  const rpc = supabase.rpc.bind(supabase) as unknown as (
    fn: string, args: Record<string, unknown>,
  ) => Promise<{ data: boolean | null; error: { message: string; code?: string } | null }>;
  const { data, error } = await rpc("mesclar_campos_personalizados", {
    p_tabela: TABELA_DA_ENTIDADE[entidade],
    p_id: id,
    p_definir: alteracoes.definir as Json,
    p_remover: alteracoes.remover,
  });
  if (error) throw error;
  if (data !== true) throw new Error("Os campos personalizados não foram salvos: o registro não existe mais ou você não tem acesso a ele.");
}

/**
 * Campos personalizados dentro de um formulário de contato, empresa ou negócio.
 * Guarda os valores enquanto o diálogo está aberto e entrega só o que a pessoa
 * mudou: no registro novo, como `custom_fields` do cadastro; no existente, como
 * mescla no banco, depois de o resto do formulário ser salvo.
 */
export function useCamposDoFormulario(entidade: EntidadeDoCampo, customFieldsAtual: unknown, aberto: boolean) {
  const queryClient = useQueryClient();
  const { data } = useCustomFields(entidade);
  const definicoes = data ?? SEM_CAMPOS;
  const [valores, setValores] = useState<ValoresDosCampos>({});

  // O gravado é lido na abertura. Um refetch da lista com o diálogo aberto traz
  // outro objeto para o mesmo registro e não pode apagar o que está sendo digitado.
  const gravado = useRef(customFieldsAtual);
  useEffect(() => { gravado.current = customFieldsAtual; }, [customFieldsAtual]);
  const naAbertura = useRef<unknown>(undefined);
  useEffect(() => {
    if (!aberto) return;
    naAbertura.current = gravado.current;
    setValores(valoresIniciais(definicoes, gravado.current));
  }, [aberto, definicoes]);

  const alteracoes = () => alteracoesDosCampos(definicoes, naAbertura.current, valores);

  return {
    definicoes,
    valores,
    definir: (chave: string, valor: ValorNoFormulario) => setValores((atuais) => ({ ...atuais, [chave]: valor })),
    /** Por que não pode salvar (número inválido, obrigatório vazio); null = pode. */
    motivo: () => motivoDosCampos(definicoes, valores),
    /** `custom_fields` de um registro novo; undefined quando nada foi preenchido. */
    paraNovoRegistro: (): Json | undefined => {
      const { definir } = alteracoes();
      return Object.keys(definir).length ? definir as Json : undefined;
    },
    /** Grava o que mudou num registro que já existe. Não faz nada se nada mudou. */
    gravarNoRegistro: async (id: string) => {
      const mudou = alteracoes();
      if (!temAlteracao(mudou)) return;
      await mesclarNoBanco(entidade, id, mudou);
      for (const consulta of CONSULTAS_DA_ENTIDADE[entidade]) queryClient.invalidateQueries({ queryKey: [consulta] });
    },
  };
}
