/**
 * Fotos de perfil do WhatsApp vêm de um CDN com URL assinada que vence
 * (parâmetro `oe`, hex de segundos Unix). Depois de vencida a imagem responde
 * 403: cada abertura do inbox gerava dezenas de erros de rede e de console. Sem
 * `oe` a URL é tratada como válida; o `onError` da imagem continua como reserva.
 */
export function avatarAindaValido(url: string | null | undefined, agora = Date.now()): boolean {
  if (!url) return false;
  try {
    const oe = new URL(url).searchParams.get("oe");
    if (!oe) return true;
    const vence = parseInt(oe, 16);
    if (!Number.isFinite(vence)) return true;
    return vence * 1000 > agora;
  } catch {
    return false;
  }
}

/**
 * Onde a foto de perfil está. `profiles.avatar_url` guarda o caminho no bucket
 * privado `avatars` ({user.id}/avatar.ext); a URL pública de antes do P3-2 e a
 * foto do WhatsApp de um contato também passam por aqui.
 */
export type OrigemDoAvatar = { tipo: "bucket"; caminho: string } | { tipo: "externa"; url: string };

const OBJETO_DO_BUCKET = /\/storage\/v1\/object\/(?:public|sign|authenticated)\/avatars\/([^?#]+)/;

export function origemDoAvatar(valor: string | null | undefined): OrigemDoAvatar | null {
  const v = valor?.trim();
  if (!v) return null;
  const doBucket = v.match(OBJETO_DO_BUCKET);
  if (doBucket) return { tipo: "bucket", caminho: decodeURIComponent(doBucket[1]) };
  if (/^(https?:|data:|blob:)/i.test(v)) return { tipo: "externa", url: v };
  return { tipo: "bucket", caminho: v.replace(/^\/+/, "") };
}
