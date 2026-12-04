// subido-feed · código de conexão (kit SUBIDO AI). Usado pela tela Configurações › Integrações › SUBIDO AI
// da solução. A chave é sorteada no navegador, mostrada UMA vez dentro do código e nunca guardada: no banco
// vai só o SHA-256 (hash) e os 4 últimos caracteres (para a tela mostrar "final XXXX").

/** Chave nova: "feed_" + 24 bytes aleatórios em hex. */
export function newFeedKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return "feed_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * O que a pessoa copia e cola no My Dashboard: "subido1." + base64url de {u, k}. supabaseUrl é o
 * VITE_SUPABASE_URL do projeto (https://<ref>.supabase.co) — o My Dashboard só aceita esse formato.
 */
export function buildConnectionCode(supabaseUrl: string, key: string): string {
  const u = `${supabaseUrl.replace(/\/+$/, "")}/functions/v1/subido-feed`;
  const b64 = btoa(JSON.stringify({ u, k: key }));
  return "subido1." + b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Tudo de uma vez para o botão "Gerar código": grave hash e last4, mostre code UMA vez. supabaseUrl: use
 * import.meta.env.VITE_SUPABASE_URL ou, se não existir, a URL escrita em src/integrations/supabase/client.ts.
 */
export async function generateFeedAccess(supabaseUrl: string | undefined) {
  const base = (supabaseUrl ?? "").trim().replace(/\/+$/, "");
  // o My Dashboard só aceita https://<ref de 20 letras>.supabase.co: falhar aqui é melhor que gerar código inútil
  if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(base))
    throw new Error(
      `Endereço do Supabase inesperado: "${base}". Use o VITE_SUPABASE_URL do projeto.`,
    );
  const key = newFeedKey();
  return {
    code: buildConnectionCode(base, key),
    hash: await sha256Hex(key),
    last4: key.slice(-4),
  };
}
