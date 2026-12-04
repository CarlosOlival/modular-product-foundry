// Endereço do app publicado (`app_url` no Vault): base dos links das
// notificações e do iframe do formulário embutido no site do cliente.
//
// POR QUE ISSO EXISTE: antes o `ensure-auth-trigger`, que qualquer visitante
// chama sem login, gravava o header Origin do pedido. Um `curl` com
// `Origin: https://site-falso` trocava o endereço e os formulários embutidos
// passavam a carregar o site falso. Agora só duas fontes valem:
//  1. a variável de ambiente APP_URL, quando existir (vence sempre);
//  2. o Origin do navegador de um ADMINISTRADOR logado, e só enquanto o
//     endereço ainda não foi registrado (primeiro acesso de admin depois do remix).

/** Hosts de pré-visualização da Lovable: não são o endereço que o cliente final usa. */
// id-preview-<commit>--: prévia fixada num commit, que a Lovable também serve.
const HOSTS_DE_PREVIA = [/^id-preview(-[a-z0-9]+)?--/i, /^preview--/i, /\.lovableproject\.com$/i];
const HOSTS_LOCAIS = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/i;

/**
 * Devolve a origem normalizada (`https://host[:porta]`) ou null quando o valor
 * não serve como endereço público do app: não é https, é local ou é prévia.
 */
export function origemPublica(valor: string | null | undefined): string | null {
  if (!valor) return null;
  let url: URL;
  try {
    url = new URL(valor.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (HOSTS_LOCAIS.test(url.hostname)) return null;
  if (HOSTS_DE_PREVIA.some((re) => re.test(url.hostname))) return null;
  return url.origin;
}

export interface EntradaAppUrl {
  /** Valor de Deno.env APP_URL (pode faltar). */
  doAmbiente?: string | null;
  /** Header Origin do pedido. */
  origem?: string | null;
  /** Quem chamou é administrador autenticado. */
  ehAdmin: boolean;
  /** Valor já gravado no Vault (null quando vazio). */
  atual?: string | null;
}

/**
 * Decide o que gravar em `app_url`. Devolve null quando não há nada a gravar.
 * Regra: o ambiente vence; sem ambiente, só o admin registra, e só se vazio.
 */
export function decidirAppUrl({ doAmbiente, origem, ehAdmin, atual }: EntradaAppUrl): string | null {
  const atualNormalizado = origemPublica(atual) ?? (atual ? atual.replace(/\/$/, "") : null);

  const ambiente = origemPublica(doAmbiente);
  if (ambiente) return ambiente === atualNormalizado ? null : ambiente;

  if (!ehAdmin || atual) return null;
  return origemPublica(origem);
}
