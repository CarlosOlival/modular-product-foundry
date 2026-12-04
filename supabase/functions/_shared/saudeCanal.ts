// Estado de uma conta do Zernio visto pelo CRM.
//
// POR QUE ISSO EXISTE (relato 3 da revisão de lançamento): quando a sessão do
// WhatsApp cai do lado do Zernio, o painel do CRM continuava "Conectada" e a IA
// "parava de responder" sem ninguém saber por quê. O Zernio devolve, por conta,
// `isActive` e `needsReconnection`; aqui essa dupla vira um estado único, que a
// rotina zernio-sync-status grava em channel_accounts.provider_status e que o
// webhook account.connected/account.disconnected atualiza na hora.

export interface ContaZernioApi {
  _id?: string;
  platform?: string;
  username?: string | null;
  displayName?: string | null;
  isActive?: boolean;
  needsReconnection?: boolean;
}

export type StatusDoProvedor = "ok" | "desconectada";

export interface EstadoDoProvedor {
  status: StatusDoProvedor;
  /** Motivo curto para a tela; null quando está tudo certo. */
  detalhe: string | null;
}

/** Regra pura: precisa reconectar ou está inativa no Zernio = desconectada. */
export function decidirEstadoZernio(conta: Pick<ContaZernioApi, "isActive" | "needsReconnection">): EstadoDoProvedor {
  if (conta.needsReconnection === true) {
    return { status: "desconectada", detalhe: "O Zernio pede para reconectar esta conta." };
  }
  if (conta.isActive === false) {
    return { status: "desconectada", detalhe: "A conta está inativa no Zernio." };
  }
  return { status: "ok", detalhe: null };
}

/** Só avisa na transição: conta que já estava fora não gera aviso a cada 15 min. */
export function deveAvisarQueda(anterior: string | null | undefined, novo: StatusDoProvedor): boolean {
  return novo === "desconectada" && anterior !== "desconectada";
}

export function nomeDaPlataforma(platform: string | null | undefined): string {
  const nomes: Record<string, string> = {
    whatsapp: "WhatsApp", instagram: "Instagram", facebook: "Facebook", telegram: "Telegram",
    twitter: "X", youtube: "YouTube", reddit: "Reddit", bluesky: "Bluesky", threads: "Threads",
  };
  return (platform && nomes[platform]) || platform || "canal";
}

/** Texto do aviso para os administradores. */
export function avisoDeQueda(platform: string | null | undefined, rotulo: string | null | undefined): { title: string; body: string } {
  const canal = nomeDaPlataforma(platform);
  const quem = rotulo ? ` (${rotulo})` : "";
  return {
    title: `Canal ${canal} desconectado no Zernio`,
    body: `O ${canal}${quem} caiu no Zernio e a IA parou de receber mensagens por ele. Reconecte em Configurações > Integrações > Canais.`,
  };
}
