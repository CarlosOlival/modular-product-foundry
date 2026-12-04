// A gravação que o LiveKit terminou vai para o bucket privado da organização.
// O LiveKit Cloud guarda o arquivo por pouco tempo num endereço temporário
// (fileResults[].location). Daqui a function baixa e sobe para
// meeting-recordings/<org_id>/<sala>-<egress>.ogg, que só quem enxerga a sala
// lê (policy do storage) por URL assinada curta.
//
// O endereço vem de um evento assinado, mas quem assina é quem tem as chaves
// do LiveKit da organização: um admin poderia forjar o evento. Por isso o
// download só aceita host do próprio LiveKit (https, sem redirecionamento,
// sem rede interna), é lido por fluxo com teto de bytes e tem tempo limite.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { caminhoDaGravacao, hostDeGravacaoPermitido, MAXIMO_DA_GRAVACAO_BYTES } from "./sala.ts";

export const BUCKET_GRAVACOES = "meeting-recordings";
const TEMPO_LIMITE_DO_DOWNLOAD_MS = 90_000;

interface ResultadoDeArquivo { location?: string; filename?: string; size?: bigint | number }
export interface InfoDoEgress { egressId?: string; fileResults?: ResultadoDeArquivo[] }

export type ResultadoDaGravacao = { ok: true; caminho: string } | { ok: false; motivo: "sem_arquivo" | "host_recusado" | "grande_demais" | "download_falhou" | "upload_falhou" };

/** Endereço do arquivo no evento: só https, no host do LiveKit da organização. */
export function localDaGravacao(info: InfoDoEgress, livekitUrl: string): { url: string; tamanho: number | null } | { recusado: true } | null {
  const arquivo = info.fileResults?.find((f) => typeof f.location === "string" && f.location);
  if (!arquivo) return null;
  if (!hostDeGravacaoPermitido(arquivo.location!, livekitUrl)) return { recusado: true };
  const tamanho = typeof arquivo.size === "bigint" ? Number(arquivo.size) : typeof arquivo.size === "number" ? arquivo.size : null;
  return { url: arquivo.location!, tamanho };
}

/** Lê o corpo por fluxo até o teto; acima dele, aborta e devolve null. */
export async function lerAteOTeto(corpo: ReadableStream<Uint8Array> | null, teto: number): Promise<Uint8Array | null> {
  if (!corpo) return new Uint8Array(0);
  const leitor = corpo.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { value, done } = await leitor.read();
    if (done) break;
    total += value.byteLength;
    if (total > teto) {
      await leitor.cancel().catch(() => {});
      return null;
    }
    partes.push(value);
  }
  const junto = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) { junto.set(p, pos); pos += p.byteLength; }
  return junto;
}

/** Baixa do LiveKit e grava no bucket. Nunca lança por causa do arquivo: devolve o motivo para ficar visível na sala. */
export async function guardarGravacao(admin: SupabaseClient, sala: { id: string; org_id: string }, info: InfoDoEgress, livekitUrl: string): Promise<ResultadoDaGravacao> {
  const local = localDaGravacao(info, livekitUrl);
  if (!local) return { ok: false, motivo: "sem_arquivo" };
  if ("recusado" in local) {
    console.warn(`[gravacao] sala ${sala.id}: endereço do arquivo fora do host do LiveKit; não copiado`);
    return { ok: false, motivo: "host_recusado" };
  }
  if (local.tamanho !== null && local.tamanho > MAXIMO_DA_GRAVACAO_BYTES) return { ok: false, motivo: "grande_demais" };

  let resposta: Response;
  try {
    resposta = await fetch(local.url, { redirect: "manual", signal: AbortSignal.timeout(TEMPO_LIMITE_DO_DOWNLOAD_MS) });
  } catch (e) {
    console.error(`[gravacao] sala ${sala.id}: download: ${e instanceof Error ? e.message : String(e)}`);
    return { ok: false, motivo: "download_falhou" };
  }
  if (!resposta.ok) {
    await resposta.body?.cancel().catch(() => {});
    console.error(`[gravacao] sala ${sala.id}: download respondeu ${resposta.status}`);
    return { ok: false, motivo: resposta.status >= 300 && resposta.status < 400 ? "host_recusado" : "download_falhou" };
  }
  const declarado = Number(resposta.headers.get("content-length") ?? "0");
  if (declarado > MAXIMO_DA_GRAVACAO_BYTES) {
    await resposta.body?.cancel().catch(() => {});
    return { ok: false, motivo: "grande_demais" };
  }
  const bytes = await lerAteOTeto(resposta.body, MAXIMO_DA_GRAVACAO_BYTES);
  if (!bytes) return { ok: false, motivo: "grande_demais" };

  const caminho = caminhoDaGravacao(sala.org_id, sala.id, info.egressId ?? "egress");
  const { error } = await admin.storage.from(BUCKET_GRAVACOES).upload(caminho, bytes, { contentType: "audio/ogg", upsert: true });
  if (error) {
    console.error(`[gravacao] sala ${sala.id}: upload: ${error.message}`);
    return { ok: false, motivo: "upload_falhou" };
  }
  return { ok: true, caminho };
}

export const MENSAGEM_DA_GRAVACAO: Record<Exclude<ResultadoDaGravacao, { ok: true }>["motivo"], string> = {
  sem_arquivo: "O LiveKit encerrou a gravação sem arquivo.",
  host_recusado: "O endereço do arquivo não é do LiveKit; a gravação não foi copiada.",
  grande_demais: "A gravação passou do limite de 40 MB e não foi copiada.",
  download_falhou: "Não deu para baixar a gravação do LiveKit.",
  upload_falhou: "Não deu para guardar a gravação no armazenamento.",
};
