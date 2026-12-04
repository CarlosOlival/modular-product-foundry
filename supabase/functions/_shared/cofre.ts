// Credenciais de canal no Vault (revisão de lançamento, P1-3).
//
// O gatilho espelhar_segredos_de_canal grava cada segredo das tabelas de canal
// no Vault com o nome '<provedor>_<campo>:<id da linha>'. Aqui as functions
// leem pelo Vault; enquanto a coluna existir (etapa D ainda não feita), ela
// vale de reserva, então um segredo que não chegou ao Vault não derruba o canal.

interface ClienteRpc {
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

export const NOME_SEGREDO = {
  evolutionApiKey: (id: string) => `evolution_api_key:${id}`,
  metaAccessToken: (id: string) => `meta_access_token:${id}`,
  metaAppSecret: (id: string) => `meta_app_secret:${id}`,
  zernioApiKey: (id: string) => `zernio_api_key:${id}`,
  zernioWebhookSecret: (id: string) => `zernio_webhook_secret:${id}`,
  // Gmail (email_connections): o gatilho guardar_tokens_do_gmail grava aqui e
  // zera a coluna (migration 20261029130000).
  gmailAccessToken: (id: string) => `gmail_access_token:${id}`,
  gmailRefreshToken: (id: string) => `gmail_refresh_token:${id}`,
} as const;

/** Lê um segredo do Vault pelo nome; null se não existir ou a leitura falhar. */
export async function segredoDoCofre(admin: ClienteRpc, nome: string): Promise<string | null> {
  const { data, error } = await admin.rpc("get_secret", { p_name: nome });
  if (error) {
    console.error(`[cofre] não deu para ler ${nome}: ${error.message}`);
    return null;
  }
  return typeof data === "string" && data ? data : null;
}

/** Vault primeiro; a coluna é a reserva enquanto existir. */
export async function segredoOuColuna(admin: ClienteRpc, nome: string, coluna: string | null | undefined): Promise<string> {
  const doCofre = await segredoDoCofre(admin, nome);
  // Só o nome vai para o log, nunca o valor. É este aviso que prova, antes da
  // etapa D, que nenhum caminho ainda depende da coluna.
  if (doCofre === null && coluna) console.warn(`[cofre] segredo ausente no Vault, usando a coluna: ${nome}`);
  return doCofre ?? coluna ?? "";
}

/** Regra pura, para teste: o Vault vence; sem Vault vale a coluna; sem nada, vazio. */
export function escolherSegredo(doCofre: string | null, coluna: string | null | undefined): string {
  return doCofre ?? coluna ?? "";
}
