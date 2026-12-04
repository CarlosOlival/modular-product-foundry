import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useOrgApiKey } from "@/hooks/useOrgApiKey";
import { useSendTestEmail } from "@/hooks/useEmailSettings";
import { GmailSetup } from "@/components/settings/GmailSetup";
import { CredenciaisServico } from "@/components/settings/CredenciaisServico";
import { PularEtapa } from "@/components/setup/PularEtapa";
import { useSaveSetupStep } from "@/hooks/useSetup";
import { useEmailConnection } from "@/hooks/useEmailConnection";
import { BotaoVoltar, RodapeDaEtapa } from "@/components/setup/RodapeDaEtapa";

/**
 * Etapa de e-mail: reusa o GmailSetup de Configurações > Integrações inteiro.
 *
 * Mesma decisão do canal, que reusa o ProviderWizard: duas implementações do
 * mesmo cadastro divergiriam na primeira correção feita só de um lado.
 */
export function StepEmail({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  const salvarEtapa = useSaveSetupStep();
  const { data: conexao } = useEmailConnection();
  const { data: temResend } = useOrgApiKey("resend");
  const enviarTeste = useSendTestEmail();
  const [resultadoTeste, setResultadoTeste] = useState<{ ok: boolean; texto: string } | null>(null);

  const testar = async () => {
    try {
      const r = await enviarTeste.mutateAsync();
      setResultadoTeste({ ok: true, texto: `Enviado para ${r.to} pelo ${r.provider === "resend" ? "Resend" : "Gmail"}. Confira a caixa de entrada.` });
    } catch (e) {
      setResultadoTeste({ ok: false, texto: mensagemDeErro(e, "enviar o e-mail de teste") });
    }
  };

  const avancar = async () => {
    try {
      await salvarEtapa.mutateAsync({ step: "email" });
      onNext();
    } catch (e) {
      toast.error(mensagemDeErro(e, "salvar o e-mail"));
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-medium" style={{ color: "var(--via-text-primary)" }}>
          Seus e-mails no mesmo lugar
        </h2>
        <p className="mt-1 text-sm" style={{ color: "var(--via-text-body)" }}>
          Dois caminhos, e dá para usar os dois: o Gmail traz suas conversas para o histórico do
          contato e responde de dentro do CRM; o Resend manda notificações, automações e sequências
          em nome da empresa, de um domínio seu.
        </p>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Gmail: sua conta</p>
        <GmailSetup conectado={!!conexao} />
      </div>

      <div className="space-y-2 border-t pt-4" style={{ borderColor: "var(--via-border)" }} data-testid="setup-email-resend">
        <p className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Resend: e-mail em nome da empresa (opcional)</p>
        <p className="text-[0.8125rem]" style={{ color: "var(--via-text-muted)" }}>
          Crie a chave em resend.com. Remetente e verificação do domínio ficam em Configurações &gt; E-mail.
        </p>
        <CredenciaisServico campos={[{ service: "resend", label: "Chave de API do Resend", secreto: true, placeholder: "re_..." }]} testIdPrefix="setup-resend" mensagemSalvo="Chave do Resend salva." />
        {temResend && (
          <div className="flex flex-wrap items-center gap-2" data-testid="setup-resend-teste">
            <Button variant="outline" size="sm" onClick={testar} disabled={enviarTeste.isPending}>
              {enviarTeste.isPending ? "Enviando…" : "Enviar e-mail de teste para mim"}
            </Button>
            {resultadoTeste && (
              <p role={resultadoTeste.ok ? "status" : "alert"} className="text-[0.8125rem]"
                style={{ color: resultadoTeste.ok ? "var(--via-text-body)" : "var(--via-coral)" }}>
                {resultadoTeste.texto}
              </p>
            )}
          </div>
        )}
      </div>

      <RodapeDaEtapa>
        <div className="flex flex-wrap items-end justify-between gap-3 pt-2">
          <BotaoVoltar onClick={onBack} disabled={salvarEtapa.isPending} />
          <PularEtapa
            step="email"
            impacto="Sem e-mail conectado, o CRM segue completo no WhatsApp. Gmail e Resend ficam em Configurações > Integrações quando quiser."
            onPulado={onNext}
            disabled={salvarEtapa.isPending}
          >
            <Button onClick={avancar} disabled={salvarEtapa.isPending} data-testid="setup-email-next">
              {salvarEtapa.isPending ? "Salvando…" : "Continuar"}
            </Button>
          </PularEtapa>
        </div>
      </RodapeDaEtapa>
    </div>
  );
}
