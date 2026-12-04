import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { erroDeFunction } from "@/integrations/supabase/functionError";
import { useOrgId } from "@/hooks/useOrgId";
import type { Database } from "@/integrations/supabase/types";

// Sem os tokens: as colunas access_token e refresh_token não têm SELECT para o
// navegador (moram no Vault, migration 20261029130000).
export type EmailConnection = Omit<Database["public"]["Tables"]["email_connections"]["Row"], "access_token" | "refresh_token">;
const COLUNAS_DA_CONEXAO = "id, org_id, user_id, provider, email, token_expiry, is_active, created_at";

/** Conexão de email (Gmail) do usuário logado. */
export function useEmailConnection() {
  const orgId = useOrgId();
  return useQuery({
    queryKey: ["email-connection", orgId],
    enabled: !!orgId,
    queryFn: async (): Promise<EmailConnection | null> => {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) return null;
      const { data, error } = await supabase
        .from("email_connections")
        .select(COLUNAS_DA_CONEXAO)
        .eq("org_id", orgId!)
        .eq("user_id", auth.user.id)
        .eq("is_active", true)
        .maybeSingle();
      if (error) throw error;
      return data ?? null;
    },
  });
}

/**
 * Inicia a conexão com o Gmail.
 *
 * Pede à edge function `gmail-auth-url` o link de consentimento do Google (com
 * client_id, redirect e escopos gmail.readonly + gmail.send) e redireciona o
 * navegador. O callback (`gmail-oauth-callback`) troca o code por tokens e grava
 * em email_connections, depois volta para /inbox.
 */
export function useConnectGmail() {
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("gmail-auth-url", {
        // A origem vai junto para o callback devolver a este mesmo endereço
        // (preview, publicado ou domínio do cliente) sem o secret APP_URL.
        body: { redirect_path: "/inbox", app_origin: window.location.origin },
      });
      if (error) throw await erroDeFunction(error, "Não foi possível iniciar a conexão.");
      if (data?.error) throw new Error(data.error);
      if (!data?.url) throw new Error("URL de autenticação não retornada.");
      window.location.href = data.url as string;
    },
  });
}

export function useDisconnectGmail() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("email_connections").update({ is_active: false }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["email-connection", orgId] }),
  });
}

/** Dispara uma sincronização das mensagens recentes do Gmail. */
export function useSyncGmail() {
  const orgId = useOrgId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke("gmail-sync", { body: {} });
      if (error) throw await erroDeFunction(error, "Falha ao sincronizar.");
      if (data?.error) throw new Error(data.error);
      return data as { synced: number };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["email-threads", orgId] });
    },
  });
}
