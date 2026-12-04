import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { AppRole, Profile } from "@/types/auth";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";

// Código que o Postgres devolve num RAISE EXCEPTION de regra de negócio.
const CODIGO_DE_REGRA_DO_BANCO = "P0001";

// Consultas que mostram registros por responsável.
const CONSULTAS_COM_RESPONSAVEL = ["contacts", "companies", "deals", "conversations", "appointments", "org-members"] as const;

export interface TeamMember extends Profile {
  role: AppRole | null;
}

export function useTeamManagement() {
  const qc = useQueryClient();
  const { user } = useAuth();

  const membersQuery = useQuery({
    queryKey: ["team-members"],
    queryFn: async (): Promise<TeamMember[]> => {
      const { data: profiles, error } = await supabase
        .from("profiles").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      const { data: roles } = await supabase.from("user_roles").select("user_id, role");
      const map = new Map((roles ?? []).map((r) => [r.user_id, r.role as AppRole]));
      return (profiles ?? []).map((p) => ({ ...(p as Profile), role: map.get(p.id) ?? null }));
    },
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["team-members"] });

  const rejectMember = useMutation({
    mutationFn: async (userId: string) => {
      // Deleting profile triggers cascade — but auth user must be deleted via admin.
      // For the base template, we deactivate instead.
      const { error } = await supabase.from("profiles")
        .update({ is_active: false, is_approved: false }).eq("id", userId);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Usuário recusado"); invalidate(); },
    onError: (e: Error) => toast.error(mensagemDeErro(e, "recusar o usuário")),
  });

  const changeRole = useMutation({
    mutationFn: async ({ userId, newRole }: { userId: string; newRole: AppRole }) => {
      if (userId === user?.id && newRole !== "admin") {
        // Verify not the only admin
        const { data: admins } = await supabase.from("user_roles").select("user_id").eq("role", "admin");
        if ((admins?.length ?? 0) <= 1) {
          throw new Error("Você é o único administrador. Promova outro usuário antes de alterar seu role.");
        }
      }
      await supabase.from("user_roles").delete().eq("user_id", userId);
      // AppRole é exatamente o enum app_role do banco — o cast era desnecessário.
      const { error } = await supabase.from("user_roles").insert({ user_id: userId, role: newRole });
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Role atualizado"); invalidate(); },
    onError: (e: Error) => toast.error(mensagemDeErro(e, "alterar o papel")),
  });

  const deactivateMember = useMutation({
    mutationFn: async (userId: string) => {
      if (userId === user?.id) throw new Error("Você não pode desativar sua própria conta.");
      const { error } = await supabase.from("profiles").update({ is_active: false }).eq("id", userId);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Usuário desativado"); invalidate(); },
    onError: (e: Error) => toast.error(mensagemDeErro(e, "desativar o usuário")),
  });

  const reactivateMember = useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.from("profiles").update({ is_active: true }).eq("id", userId);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Usuário reativado"); invalidate(); },
    onError: (e: Error) => toast.error(mensagemDeErro(e, "reativar o usuário")),
  });

  // Remover apaga a conta de quem já está inativo e passa a carteira para o
  // herdeiro, tudo numa transação do banco (remover_membro_inativo).
  const removeMember = useMutation({
    mutationFn: async ({ userId, herdeiroId }: { userId: string; herdeiroId: string }) => {
      // A função é nova: os tipos gerados só a conhecem depois da migration aplicada.
      const rpc = supabase.rpc.bind(supabase) as unknown as (
        fn: string, args: Record<string, unknown>,
      ) => Promise<{ error: { message: string; code?: string } | null }>;
      const { error } = await rpc("remover_membro_inativo", { p_membro: userId, p_herdeiro: herdeiroId });
      // P0001 é a regra de negócio dita pelo banco, já em português para a pessoa.
      if (error?.code === CODIGO_DE_REGRA_DO_BANCO) throw new Error(error.message);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Usuário removido. A carteira foi passada adiante.");
      invalidate();
      // A carteira mudou de dono: tudo que lista por responsável recarrega.
      for (const chave of CONSULTAS_COM_RESPONSAVEL) qc.invalidateQueries({ queryKey: [chave] });
    },
    onError: (e: Error) => toast.error(mensagemDeErro(e, "remover o usuário")),
  });

  // Canais que o agente atende. Array vazio = sem restrição (atende todos).
  const setAssignedChannels = useMutation({
    mutationFn: async ({ userId, channels }: { userId: string; channels: string[] }) => {
      const { error } = await supabase
        .from("profiles")
        .update({ assigned_channels: channels, updated_at: new Date().toISOString() })
        .eq("id", userId);
      if (error) throw error;
    },
    onSuccess: () => { toast.success("Canais do agente atualizados"); invalidate(); },
    onError: (e: Error) => toast.error(mensagemDeErro(e, "atualizar os canais do agente")),
  });

  // Gerente de cada pessoa (profiles.manager_id): quem tem função gerente vê a
  // carteira de quem aponta para ele (policy carteira_do_gerente). Só admin muda.
  const setManager = useMutation({
    mutationFn: async ({ userId, managerId }: { userId: string; managerId: string | null }) => {
      if (managerId && managerId === userId) throw new Error("Uma pessoa não pode ser gerente de si mesma.");
      const { data, error } = await supabase
        .from("profiles")
        .update({ manager_id: managerId, updated_at: new Date().toISOString() })
        .eq("id", userId)
        .select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("Só administradores definem o gerente de um usuário.");
    },
    onSuccess: () => { toast.success("Gerente atualizado"); invalidate(); },
    onError: (e: Error) => toast.error(mensagemDeErro(e, "atualizar o gerente")),
  });

  return {
    members: membersQuery.data ?? [],
    isLoading: membersQuery.isLoading,
    rejectMember, changeRole, deactivateMember, reactivateMember, removeMember, setAssignedChannels, setManager,
  };
}
