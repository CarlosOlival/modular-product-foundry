import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ProviderWizard, type ProviderWizardStep } from "@/components/whatsapp/ProviderWizard";
import { TesteDoCanal } from "@/components/setup/TesteDoCanal";
import { BotaoVoltar, RodapeDaEtapa } from "@/components/setup/RodapeDaEtapa";
import { useSaveSetupStep, useSkipSetupStep } from "@/hooks/useSetup";
import { useSetupChecklist } from "@/hooks/useSetupChecklist";

/**
 * Etapa de canal: reusa o ProviderWizard do Sprint 7 inteiro.
 *
 * Não duplica nem adapta a lógica de conexão: Evolution, Meta e Zernio já têm
 * fluxos próprios funcionando ali, e reescrevê-los para o setup criaria duas
 * implementações para divergir.
 */
export function StepCanal({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  const salvarEtapa = useSaveSetupStep();
  const pularEtapa = useSkipSetupStep();
  const [passoProvedor, setPassoProvedor] = useState<ProviderWizardStep>("choose");
  // Conectou agora ou já tinha conta conectada: antes de seguir, prova que a mensagem chega.
  const { canal, ia } = useSetupChecklist();
  const [conectouAgora, setConectouAgora] = useState(false);
  const mostrarTeste = conectouAgora || canal.ok;

  const concluir = async (pulou: boolean) => {
    try {
      // Pular grava `pulado:canal` em vez de `canal`: o checklist final precisa
      // continuar mostrando esta etapa como pendente.
      if (pulou) await pularEtapa.mutateAsync({ step: "canal" });
      else await salvarEtapa.mutateAsync({ step: "canal" });
      if (pulou) toast.info("Você pode conectar um canal depois em Configurações > Integrações > Canais.");
      onNext();
    } catch (e) {
      toast.error(mensagemDeErro(e, "salvar o canal"));
    }
  };

  const ocupado = salvarEtapa.isPending || pularEtapa.isPending;

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-2xl font-medium" style={{ color: "var(--via-text-primary)" }}>
            Como seus clientes vão falar com você?
          </h2>
        </div>
        <p className="mt-1 text-sm" style={{ color: "var(--via-text-body)" }}>
          Sem canal conectado a IA não atende ninguém. Conecte agora ou deixe para depois em
          Configurações &gt; Canais: isso não bloqueia o resto da plataforma.
        </p>
      </div>

      <ProviderWizard onDone={() => setConectouAgora(true)} onStepChange={setPassoProvedor} />

      {mostrarTeste && <TesteDoCanal iaPronta={ia.ok} />}

      <RodapeDaEtapa>
        <div className="flex flex-wrap items-end justify-between gap-3">
          {/* A tela de conexão de cada provedor traz o próprio "Voltar" (que volta
              à escolha do provedor). Mostrar o da etapa junto deixava dois botões
              iguais com destinos diferentes na mesma tela. */}
          {passoProvedor === "setup" ? <span /> : <BotaoVoltar onClick={onBack} disabled={ocupado} />}
          <p className="max-w-xs flex-1 text-[0.8125rem]" style={{ color: "var(--via-text-muted)" }}>
            Até conectar um canal, a IA não recebe nem responde mensagens. Você conecta depois em
            Configurações &gt; Canais.
          </p>
          <div className="flex flex-col items-stretch gap-1.5 sm:items-end">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => concluir(true)}
              disabled={ocupado}
              data-testid="setup-skip-channel"
            >
              Pular esta etapa
            </Button>
            {mostrarTeste && (
              <Button onClick={() => concluir(false)} disabled={ocupado} data-testid="setup-canal-next">Continuar</Button>
            )}
          </div>
        </div>
      </RodapeDaEtapa>
    </div>
  );
}
