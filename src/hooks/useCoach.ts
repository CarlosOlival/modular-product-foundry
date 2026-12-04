import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { erroDeFunction } from "@/integrations/supabase/functionError";
import { useOrgId } from "@/hooks/useOrgId";
import { useAuth } from "@/hooks/useAuth";
import { type EstadoDoCoach, type ItemDoChecklist, lerChecklist, type Playbook } from "@/lib/coach";

const COLUNAS = "id, name, meeting_type, playbook_content, checklist, is_default";

type Linha = Omit<Playbook, "checklist"> & { checklist: unknown };

/** Playbooks de reunião da organização (RLS: membro lê, admin escreve). */
export function usePlaybooks() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["playbooks", orgId],
    enabled: !!orgId,
    queryFn: async (): Promise<Playbook[]> => {
      const { data, error } = await supabase.from("meeting_playbooks").select(COLUNAS).eq("org_id", orgId!).order("is_default", { ascending: false }).order("name");
      if (error) throw error;
      return ((data ?? []) as Linha[]).map((l) => ({ ...l, checklist: lerChecklist(l.checklist) }));
    },
  });
}

export interface EntradaPlaybook {
  id?: string;
  name: string;
  meeting_type: string;
  playbook_content: string;
  checklist: ItemDoChecklist[];
  is_default: boolean;
}

/** Cria ou altera um playbook (admin). Marcar como padrão desmarca o anterior. */
export function useSalvarPlaybook() {
  const orgId = useOrgId();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (p: EntradaPlaybook) => {
      if (!orgId) throw new Error("Organização não carregada. Recarregue a página.");
      if (p.is_default) {
        const { error } = await supabase.from("meeting_playbooks").update({ is_default: false }).eq("org_id", orgId).eq("is_default", true).neq("id", p.id ?? "00000000-0000-0000-0000-000000000000");
        if (error) throw error;
      }
      // O checklist é jsonb: o tipo gerado quer Json, e a function refaz a validação ao usar.
      const campos = { name: p.name.trim(), meeting_type: p.meeting_type.trim() || "Reunião de vendas", playbook_content: p.playbook_content, checklist: p.checklist as unknown as Json, is_default: p.is_default, updated_at: new Date().toISOString() };
      const { data, error } = p.id
        ? await supabase.from("meeting_playbooks").update(campos).eq("id", p.id).eq("org_id", orgId).select("id").single()
        : await supabase.from("meeting_playbooks").insert({ ...campos, org_id: orgId, created_by: user?.id ?? null }).select("id").single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["playbooks", orgId] }),
  });
}

export function useApagarPlaybook() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("meeting_playbooks").delete().eq("id", id).eq("org_id", orgId!);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["playbooks", orgId] }),
  });
}

export interface RespostaDoCoach {
  ok: boolean;
  coach: EstadoDoCoach | null;
  pulado?: "cedo" | "sem_novidade" | "em_andamento";
  playbook?: { id: string | null; name: string };
  motivo?: string;
  aviso?: string;
  conhecimento_indisponivel?: boolean;
}

/** Pede a análise ao servidor (só o anfitrião; a function confere). */
export function useAnalisarComCoach(roomId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { playbookId?: string | null; embutido?: boolean; forcar?: boolean }): Promise<RespostaDoCoach> => {
      const { data, error } = await supabase.functions.invoke("meeting-coach", {
        body: { room_id: roomId, playbook_id: input.playbookId ?? null, playbook: input.embutido ? "padrao" : undefined, forcar: input.forcar === true },
      });
      if (error) throw await erroDeFunction(error, "O coach não conseguiu analisar a reunião.");
      if (data?.error) throw new Error(data.error);
      return data as RespostaDoCoach;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["sala", roomId] }),
  });
}
