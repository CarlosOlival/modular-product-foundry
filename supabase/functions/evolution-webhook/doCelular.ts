// Mensagem enviada pelo celular (ou WhatsApp Web) do número conectado: entra na
// conversa do CRM como mensagem da empresa. Ver _shared/mensagemDoCelular.ts
// para a regra que separa isso do eco do que o próprio CRM enviou.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { extensaoDeAudio, salvarAudioNoBucket, salvarMidiaNoBucket } from "../_shared/audio.ts";
import { gravarEnviadaPorFora } from "../_shared/enviadaPorFora.ts";
import { conteudoDaMensagemEnviada, telefoneDaConversa, type TipoDeMensagem } from "../_shared/mensagemDoCelular.ts";

interface Instancia {
  id: string;
  org_id: string;
}

interface MidiaBaixada {
  bytes: Uint8Array;
  mimetype: string;
}

/** Pasta e extensão de cada tipo de mídia no bucket, iguais às da mensagem recebida. */
const ARQUIVO_POR_TIPO: Record<Exclude<TipoDeMensagem, "text" | "audio">, { pasta: string; ext: string }> = {
  image: { pasta: "imagem", ext: "jpg" },
  video: { pasta: "video", ext: "mp4" },
  document: { pasta: "documento", ext: "bin" },
};

/** O nome do arquivo vem do id da mensagem: a reentrega do mesmo aviso não sobe outro arquivo. */
async function guardarMidia(
  admin: SupabaseClient, orgId: string, conversaId: string, tipo: TipoDeMensagem, midia: MidiaBaixada | null,
  idNoProvedor: string,
): Promise<string | null> {
  if (!midia || tipo === "text") return null;
  const nome = idNoProvedor.replace(/[^\w-]/g, "_");
  if (tipo === "audio") {
    return await salvarAudioNoBucket(
      admin, orgId, conversaId, midia.bytes, `${nome}.${extensaoDeAudio(midia.mimetype)}`, midia.mimetype,
    );
  }
  const { pasta, ext } = ARQUIVO_POR_TIPO[tipo];
  return await salvarMidiaNoBucket(admin, orgId, conversaId, pasta, midia.bytes, `${nome}.${ext}`, midia.mimetype);
}

/**
 * Grava a mensagem enviada por fora do CRM, se ela for de uma conversa que já
 * existe. Devolve o motivo em texto, para o log do webhook.
 *
 * Conversa nova não é criada aqui: quem a empresa procura pelo celular vira
 * conversa quando responder, como já acontece hoje.
 */
export async function registrarMensagemDoCelular(
  admin: SupabaseClient,
  instancia: Instancia,
  data: Record<string, unknown>,
  baixarMidia: () => Promise<MidiaBaixada | null>,
): Promise<string> {
  const key = (data.key ?? {}) as { id?: string; remoteJid?: string };
  const telefone = telefoneDaConversa(String(key.remoteJid ?? ""));
  if (!telefone) return "enviada fora de conversa individual";

  const conteudo = conteudoDaMensagemEnviada((data.message ?? {}) as Record<string, unknown>);
  if (!conteudo) return "enviada sem texto nem mídia";

  // Sem id do provedor não há como garantir que a mensagem não vai duplicar.
  const idNoProvedor = key.id ?? null;
  if (!idNoProvedor) return "enviada sem id do provedor";

  const { data: conta, error: erroConta } = await admin
    .from("channel_accounts").select("id").eq("evolution_config_id", instancia.id).maybeSingle();
  if (erroConta) throw new Error(`conta do canal não lida: ${erroConta.message}`);

  // A conversa deste número. Conversa antiga, de antes das contas de canal, ainda
  // não tem conta: vale a mesma regra da mensagem recebida (_shared/conversa.ts).
  // conta.id é uuid lido do banco, não vem do corpo da chamada.
  let consulta = admin
    .from("conversations").select("id")
    .eq("org_id", instancia.org_id).eq("phone_number", telefone).eq("channel", "whatsapp").eq("provider", "evolution");
  consulta = conta?.id
    ? consulta.or(`channel_account_id.eq.${conta.id},channel_account_id.is.null`)
    : consulta.is("channel_account_id", null);
  const { data: conversa, error: erroConversa } = await consulta
    .order("channel_account_id", { ascending: true, nullsFirst: false }).limit(1).maybeSingle();
  if (erroConversa) throw new Error(`conversa do celular não lida: ${erroConversa.message}`);
  if (!conversa) return "enviada para quem ainda não tem conversa";

  return await gravarEnviadaPorFora(admin, {
    orgId: instancia.org_id,
    conversaId: conversa.id,
    ids: [idNoProvedor],
    conteudo,
    origem: "celular",
    guardarMidia: async () =>
      guardarMidia(admin, instancia.org_id, conversa.id, conteudo.tipo, await baixarMidia(), idNoProvedor),
  });
}
