// URL de destino cadastrada por um admin para o servidor chamar (Fecha+, Disparo):
// só https e só host público. Rede interna, metadados de nuvem, IP literal e
// credencial na URL ficam de fora, porque o POST vai com a chave da organização.

const HOST_PRIVADO = /^(localhost|.*\.local|.*\.internal|0\.0\.0\.0|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+|\[.*\]|\d+\.\d+\.\d+\.\d+)$/i;

function urlPublica(url: string | null | undefined, protocolos: readonly string[]): string | null {
  const s = (url ?? "").trim();
  if (!s) return null;
  try {
    const u = new URL(s);
    if (!protocolos.includes(u.protocol)) return null;
    if (HOST_PRIVADO.test(u.hostname)) return null;
    if (u.username || u.password) return null;
    return s;
  } catch {
    return null;
  }
}

export function urlPublicaHttps(url: string | null | undefined): string | null {
  return urlPublica(url, ["https:"]);
}

/** Servidor de WebSocket seguro (LiveKit): wss em host público. */
export function urlPublicaWss(url: string | null | undefined): string | null {
  return urlPublica(url, ["wss:"]);
}

/** Serviços terminados em _url cujo destino é um WebSocket, não um endpoint https. */
export const SERVICOS_DE_WEBSOCKET: readonly string[] = ["livekit_url"];

/** Validação do destino de um serviço `*_url` cadastrado pela tela: https ou, para WebSocket, wss. */
export function destinoValido(service: string, url: string | null | undefined): string | null {
  return SERVICOS_DE_WEBSOCKET.includes(service) ? urlPublicaWss(url) : urlPublicaHttps(url);
}
