import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import type { Database } from "@/integrations/supabase/types";

export type Invite = Database["public"]["Tables"]["invites"]["Row"];
export type AppRole = Database["public"]["Enums"]["app_role"];
export type CrmRole = Database["public"]["Enums"]["crm_role"];

const CHAVE = ["invites"];
/** Mesmo prazo do default de invites.expires_at no banco. */
const VALIDADE_DO_CONVITE_MS = 7 * 24 * 60 * 60 * 1000;

/** Convites ainda abertos (nem aceitos, nem cancelados), do mais novo ao mais velho. */
export function useInvites() {
  return useQuery({
    queryKey: CHAVE,
    queryFn: async (): Promise<Invite[]> => {
      const { data, error } = await supabase.from("invites").select("*")
        .is("accepted_at", null).is("revoked_at", null)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useCreateInvite() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({ email, role, crmRole }: { email: string; role: AppRole; crmRole: CrmRole | null }) => {
      const alvo = email.replace(/\s/g, "").toLowerCase();
      const dados = { role, crm_role: crmRole, invited_by: user?.id ?? null };
      // Convidar de novo o mesmo e-mail renova o convite aberto (índice único):
      // papel novo e mais 7 dias, sem passar por um instante sem convite.
      const { data: renovados, error: updErr } = await supabase.from("invites")
        .update({ ...dados, expires_at: new Date(Date.now() + VALIDADE_DO_CONVITE_MS).toISOString() })
        .eq("email", alvo).is("accepted_at", null).is("revoked_at", null)
        .select("id");
      if (updErr) throw updErr;
      if ((renovados ?? []).length > 0) return;
      const { error } = await supabase.from("invites").insert({ email: alvo, ...dados });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: CHAVE }),
  });
}

export function useRevokeInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("invites").update({ revoked_at: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Convite cancelado."); qc.invalidateQueries({ queryKey: CHAVE }); },
    onError: (e: Error) => toast.error(mensagemDeErro(e, "cancelar o convite")),
  });
}
