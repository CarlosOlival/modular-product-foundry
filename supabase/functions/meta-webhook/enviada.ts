// Campo `smb_message_echoes` do webhook da Meta: mensagem enviada pelo
// aplicativo do WhatsApp Business em número com Coexistence (o mesmo número no
// aplicativo e na API). Entra na conversa do CRM como enviada pelo celular.
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { extensaoDeAudio, salvarAudioNoBucket } from "../_shared/audio.ts";
import { gravarEnviadaPorFora } from "../_shared/enviadaPorFora.ts";
import { conteudoEnviado, ecoDaMeta } from "../_shared/mensagemDoCelular.ts";

interface NumeroDaMeta {
  orgId: string;
  /** Conta de canal do número; conversa antiga ainda não tem conta. */
  contaId: string | null;
}

type BaixarMidia = (midiaId: string) => Promise<{ bytes: Uint8Array; mimetype: string } | null>;

/**
 * Devolve o que foi feito, em texto, para o log. Conversa nova não é criada
 * aqui: quem a empresa procura pelo celular vira conversa quando responder.
 */
export async function registrarEcoDaMeta(
  admin: SupabaseClient, numero: NumeroDaMeta, eco: Record<string, unknown>, baixarMidia: BaixarMidia,
  esperaMs?: number,
): Promise<string> {
  const lido = ecoDaMeta(eco, Date.now());
  if (typeof lido === "string") return lido;
  const conteudo = conteudoEnviado(lido.tipo, lido.texto);
  if (!conteudo) return "enviada sem texto nem áudio";

  // Mesma regra da mensagem recebida (_shared/conversa.ts): a conversa deste
  // número, ou a antiga que ainda não tem conta. contaId é uuid lido do banco.
  let consulta = admin
    .from("conversations").select("id")
    .eq("org_id", numero.orgId).eq("phone_number", lido.telefone).eq("channel", "whatsapp").eq("provider", "meta_official");
  consulta = numero.contaId
    ? consulta.or(`channel_account_id.eq.${numero.contaId},channel_account_id.is.null`)
    : consulta.is("channel_account_id", null);
  const { data: conversa, error } = await consulta
    .order("channel_account_id", { ascending: true, nullsFirst: false }).limit(1).maybeSingle();
  if (error) throw new Error(`conversa do celular não lida: ${error.message}`);
  if (!conversa) return "enviada para quem ainda não tem conversa";
  const conversaId = conversa.id as string;

  return await gravarEnviadaPorFora(admin, {
    orgId: numero.orgId,
    conversaId,
    ids: [lido.id],
    conteudo,
    origem: "celular",
    enviadaEm: lido.enviadaEm,
    guardarMidia: async () => {
      const midia = lido.midiaId ? await baixarMidia(lido.midiaId) : null;
      if (!midia) return null;
      // O nome vem do id da mensagem: a reentrega do mesmo aviso não sobe outro arquivo.
      const nome = lido.id.replace(/[^\w-]/g, "_");
      return await salvarAudioNoBucket(
        admin, numero.orgId, conversaId, midia.bytes, `${nome}.${extensaoDeAudio(midia.mimetype)}`, midia.mimetype,
      );
    },
  }, esperaMs);
}
