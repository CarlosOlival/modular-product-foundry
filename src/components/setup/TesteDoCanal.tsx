import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { formatDateTime } from "@/lib/format";

const INTERVALO_MS = 5_000;
const ESPERA_MAXIMA_MS = 5 * 60 * 1000;
/** A IA responde em segundos; dois minutos sem resposta já é sinal de problema. */
const ESPERA_DA_IA_MS = 2 * 60 * 1000;
/** Relógio do navegador pode estar adiantado em relação ao servidor. */
const MARGEM_DO_RELOGIO_MS = 30_000;
/** Comparar os últimos dígitos ignora DDI e formatação. */
const DIGITOS_COMPARADOS = 8;

const CAUSAS_COMUNS = [
  "A mensagem foi para outro número: confira qual número está conectado em Contas conectadas.",
  "A conta caiu depois de conectar: o card Saúde das conexões em Integrações > Canais mostra se precisa reconectar.",
  "Zernio: o webhook ainda não foi registrado; clique em Verificar e conectar de novo.",
  "Evolution: a instância ainda não foi pareada; leia o QR code de novo.",
  "Meta: em modo de teste, só números cadastrados na lista de testadores recebem e enviam.",
  "O WhatsApp informado não é o número de onde você mandou: clique em Tentar de novo e corrija.",
];

interface MensagemRecebida {
  content: string | null;
  created_at: string;
  conversation_id: string;
}

const digitos = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "");

/**
 * Teste de ponta a ponta do canal (P3-5): a pessoa manda uma mensagem do próprio
 * WhatsApp para o número conectado e a etapa mostra quando ela chega. Sem
 * template aprovado o CRM não pode iniciar conversa pelo Zernio nem pela Meta,
 * então o teste honesto é o inverso: receber.
 *
 * O teste dá certo quando a mensagem CHEGA. O canal vem antes da etapa IA, então
 * a resposta da agente só é conferida quando ela já está ativa (`iaPronta`).
 *
 * O telefone de quem testa é pedido aqui, onde ele é usado, e grava no perfil
 * (o mesmo campo de Configurações > Geral): só conta a mensagem da conversa cujo
 * número termina como ele.
 */
export function TesteDoCanal({ iaPronta }: { iaPronta: boolean }) {
  const { user, profile, refreshProfile } = useAuth();
  const [telefone, setTelefone] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [fimDoTelefone, setFimDoTelefone] = useState("");
  const [inicio, setInicio] = useState<string | null>(null);
  const [expirou, setExpirou] = useState(false);
  const [iaDemorou, setIaDemorou] = useState(false);

  // Hidrata uma vez: refetch do perfil no meio da digitação não pode apagar o campo.
  const hidratado = useRef(false);
  useEffect(() => {
    if (!profile || hidratado.current) return;
    hidratado.current = true;
    setTelefone(profile.phone ?? "");
  }, [profile]);

  const telefoneValido = digitos(telefone).length >= DIGITOS_COMPARADOS;

  const { data: chegada } = useQuery({
    queryKey: ["teste-do-canal", inicio, fimDoTelefone],
    enabled: !!inicio && !expirou && !!fimDoTelefone,
    refetchInterval: (q) => (q.state.data ? false : INTERVALO_MS),
    queryFn: async (): Promise<MensagemRecebida | null> => {
      const { data, error } = await supabase
        .from("conversation_messages")
        .select("content, created_at, conversation_id, conversation:conversations!inner(phone_number)")
        .eq("direction", "inbound")
        .gt("created_at", inicio!)
        .ilike("conversation.phone_number", `%${fimDoTelefone}`)
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) throw error;
      const primeira = data?.[0];
      return primeira ? { content: primeira.content, created_at: primeira.created_at, conversation_id: primeira.conversation_id } : null;
    },
  });

  // Com a IA ativa, a prova completa é a agente responder na mesma conversa.
  const { data: respostaDaIa } = useQuery({
    queryKey: ["teste-do-canal-ia", chegada?.conversation_id, chegada?.created_at],
    enabled: iaPronta && !!chegada && !iaDemorou,
    refetchInterval: (q) => (q.state.data ? false : INTERVALO_MS),
    queryFn: async (): Promise<{ created_at: string } | null> => {
      const { data, error } = await supabase
        .from("conversation_messages")
        .select("created_at")
        .eq("conversation_id", chegada!.conversation_id)
        .eq("direction", "outbound")
        .eq("is_from_ai", true)
        .gte("created_at", chegada!.created_at)
        .order("created_at", { ascending: true })
        .limit(1);
      if (error) throw error;
      return data?.[0] ?? null;
    },
  });

  useEffect(() => {
    if (!inicio || chegada) return;
    const id = setTimeout(() => setExpirou(true), ESPERA_MAXIMA_MS);
    return () => clearTimeout(id);
  }, [inicio, chegada]);

  useEffect(() => {
    if (!iaPronta || !chegada || respostaDaIa) return;
    const id = setTimeout(() => setIaDemorou(true), ESPERA_DA_IA_MS);
    return () => clearTimeout(id);
  }, [iaPronta, chegada, respostaDaIa]);

  const comecar = async () => {
    if (!user || !telefoneValido) return;
    const novo = telefone.trim();
    if (novo !== (profile?.phone ?? "")) {
      setSalvando(true);
      try {
        const { error } = await supabase
          .from("profiles")
          .update({ phone: novo, updated_at: new Date().toISOString() })
          .eq("id", user.id);
        if (error) throw error;
        await refreshProfile();
      } catch (e) {
        toast.error(mensagemDeErro(e, "salvar o seu WhatsApp"));
        return;
      } finally {
        setSalvando(false);
      }
    }
    setFimDoTelefone(digitos(novo).slice(-DIGITOS_COMPARADOS));
    setExpirou(false);
    setIaDemorou(false);
    setInicio(new Date(Date.now() - MARGEM_DO_RELOGIO_MS).toISOString());
  };

  return (
    <div className="via-card space-y-3 p-4" data-testid="setup-teste-canal">
      <p className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Teste de ponta a ponta</p>
      <p className="text-sm" style={{ color: "var(--via-text-body)" }}>
        Mande uma mensagem do seu WhatsApp para o número que você acabou de conectar. Assim que ela chegar, aparece aqui.
      </p>

      {!inicio && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[14rem] flex-1 space-y-2">
              <Label htmlFor="teste-canal-telefone">Seu WhatsApp para o teste</Label>
              <Input
                id="teste-canal-telefone"
                data-testid="setup-teste-canal-telefone"
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
                placeholder="(11) 99999-9999"
                inputMode="tel"
                autoComplete="tel"
                maxLength={30}
              />
            </div>
            <Button
              variant="outline"
              onClick={comecar}
              disabled={!telefoneValido || salvando}
              data-testid="setup-teste-canal-comecar"
            >
              {salvando ? "Salvando…" : "Vou mandar agora"}
            </Button>
          </div>
          <p className="text-[0.8125rem]" style={{ color: "var(--via-text-muted)" }} data-testid="setup-teste-canal-ajuda">
            É por ele que reconhecemos a sua mensagem. Fica salvo no seu perfil, em Configurações &gt; Geral.
          </p>
        </div>
      )}

      <div role="status" aria-live="polite" className="space-y-2">
        {inicio && chegada && (
          <div className="space-y-2" data-testid="setup-teste-canal-chegou">
            <p className="flex items-center gap-2 text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>
              <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} aria-hidden />
              Chegou às {formatDateTime(chegada.created_at)}{chegada.content ? `: "${chegada.content}"` : ""}
            </p>
            {!iaPronta && (
              <p className="text-sm" style={{ color: "var(--via-text-body)" }} data-testid="setup-teste-canal-ia-depois">
                O canal está funcionando. A IA passa a responder depois da etapa IA.
              </p>
            )}
            {iaPronta && respostaDaIa && (
              <p className="flex items-center gap-2 text-sm" style={{ color: "var(--via-text-body)" }} data-testid="setup-teste-canal-ia-respondeu">
                <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} aria-hidden />
                A IA respondeu às {formatDateTime(respostaDaIa.created_at)}.
              </p>
            )}
            {iaPronta && !respostaDaIa && !iaDemorou && (
              <p className="flex items-center gap-2 text-sm" style={{ color: "var(--via-text-muted)" }} data-testid="setup-teste-canal-ia-esperando">
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} aria-hidden />
                Esperando a resposta da IA…
              </p>
            )}
            {iaPronta && !respostaDaIa && iaDemorou && (
              <p className="text-sm" style={{ color: "var(--via-text-body)" }} data-testid="setup-teste-canal-ia-nao-respondeu">
                A mensagem chegou, mas a IA não respondeu em 2 minutos. Confira se ela está ativa em Configurações &gt; IA.
              </p>
            )}
            <Button asChild variant="outline" size="sm">
              <Link to={`/whatsapp?conversa=${chegada.conversation_id}`}>Abrir no Atendimento</Link>
            </Button>
          </div>
        )}

        {inicio && !chegada && !expirou && (
          <p className="flex items-center gap-2 text-sm" style={{ color: "var(--via-text-muted)" }} data-testid="setup-teste-canal-esperando">
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} aria-hidden />
            Esperando a mensagem chegar…
          </p>
        )}

        {inicio && !chegada && expirou && (
          <div className="space-y-2" data-testid="setup-teste-canal-nao-chegou">
            <p className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Não chegou em 5 minutos. As causas mais comuns:</p>
            <ul className="list-disc space-y-1 pl-5 text-sm" style={{ color: "var(--via-text-body)" }}>
              {CAUSAS_COMUNS.map((c) => <li key={c}>{c}</li>)}
            </ul>
            {/* Volta ao campo do WhatsApp: a causa pode ser o número informado. */}
            <Button variant="outline" size="sm" onClick={() => setInicio(null)}>Tentar de novo</Button>
          </div>
        )}
      </div>
    </div>
  );
}
