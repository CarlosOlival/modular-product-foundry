import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Celebration } from "@/components/patterns/Celebration";
import { SetupRail } from "@/components/setup/SetupRail";
import { marcasDoProgresso, percentualPronto } from "@/components/setup/progresso";
import { StepEmpresa } from "@/components/setup/StepEmpresa";
import { StepPublico } from "@/components/setup/StepPublico";
import { StepIA } from "@/components/setup/StepIA";
import { StepVoz } from "@/components/setup/StepVoz";
import { StepEmail } from "@/components/setup/StepEmail";
import { StepPipeline } from "@/components/setup/StepPipeline";
import { StepCanal } from "@/components/setup/StepCanal";
import { StepConcluido } from "@/components/setup/StepConcluido";
import { StepKit } from "@/components/setup/StepKit";
import { StepModulos } from "@/components/setup/StepModulos";
import { StepEquipe } from "@/components/setup/StepEquipe";
import { useSetupWizard } from "@/contexts/SetupWizardContext";
import { PESO_LABEL, SETUP_STEPS, useOrganization, useSetupProgress, type SetupStepKey } from "@/hooks/useSetup";
import { etapasDoAssistente, modulosLigados } from "@/lib/modulos";

/** Tempo da comemoração de etapa: curta, e não segura o avanço. */
const CELEBRACAO_MS = 1200;

/**
 * Assistente de configuração como MODAL sobre a plataforma, no formato do DS
 * SUBIDO: painel navy à esquerda com os passos e o progresso da conta,
 * conteúdo à direita com uma pergunta por passo e rodapé fixo em cada etapa.
 * No celular o painel vira um stepper horizontal no topo.
 *
 * O dashboard fica visível ao fundo e o assistente pode ser fechado a qualquer
 * momento sem perder progresso. A lógica das etapas (ordem, pular,
 * persistência) mora em cada Step e em useSetup.
 */
export function SetupWizardDialog() {
  const { aberto, etapaUnica, fechar } = useSetupWizard();
  const { data: progresso, isLoading } = useSetupProgress();
  // As etapas preenchem o formulário com a organização uma vez só: se aparecessem
  // antes dela chegar, o que a pessoa digitou seria trocado pelo valor do banco.
  const { data: org, isLoading: carregandoOrganizacao } = useOrganization();
  const carregando = isLoading || carregandoOrganizacao;
  const [step, setStep] = useState<SetupStepKey | null>(null);
  const [celebracao, setCelebracao] = useState<string | null>(null);

  // Só as etapas dos módulos ligados (P1-6). Com etapa única (mini-onboarding
  // de um módulo recém-ligado), o assistente mostra só ela.
  const visiveis = etapaUnica
    ? SETUP_STEPS.filter((s) => s.key === etapaUnica)
    : SETUP_STEPS.filter((s) => etapasDoAssistente(modulosLigados(org?.modulos)).includes(s.key));
  // Etapa salva de um módulo que foi desligado depois (ou chave antiga, como
  // "voce"): cai na próxima visível.
  const visivelOuProxima = (key: SetupStepKey | null): SetupStepKey => {
    if (key && visiveis.some((s) => s.key === key)) return key;
    const i = SETUP_STEPS.findIndex((s) => s.key === key);
    return visiveis.find((s) => SETUP_STEPS.findIndex((x) => x.key === s.key) > i)?.key ?? visiveis[0].key;
  };

  // A etapa só é escolhida com a organização carregada: antes dela, os módulos
  // valem o padrão e a etapa salva de um módulo desligado seria escolhida à toa.
  useEffect(() => {
    if (step || !progresso || carregandoOrganizacao) return;
    if (etapaUnica) { setStep(etapaUnica); return; }
    setStep(visivelOuProxima(progresso.current_step as SetupStepKey | null));
    // visivelOuProxima nasce a cada render (depende de visiveis): listar só os gatilhos reais.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progresso, step, etapaUnica, carregandoOrganizacao]);

  // Fechou: a próxima abertura recomeça da etapa salva (ou da etapa única pedida),
  // e não da etapa em que o mini-onboarding parou.
  useEffect(() => {
    if (!aberto) setStep(null);
  }, [aberto]);

  // Reabrir depois de um "Refazer onboarding" volta para a etapa salva; abrir
  // uma etapa única vai direto para ela.
  useEffect(() => {
    if (!aberto || !progresso) return;
    if (etapaUnica) { setStep(etapaUnica); return; }
    const salvo = progresso.current_step as SetupStepKey | null;
    if (salvo && (progresso.completed_steps ?? []).length === 0) setStep(visivelOuProxima(salvo));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, etapaUnica]);

  // Comemoração curta quando uma etapa passa a constar como concluída no banco.
  // Olhar o dado (e não o clique) evita comemorar uma etapa pulada.
  const passos = useMemo(() => progresso?.completed_steps ?? [], [progresso?.completed_steps]);
  const passosAnteriores = useRef<string[] | null>(null);
  useEffect(() => {
    // Só compara depois da primeira leitura: o que já estava feito não comemora.
    if (!progresso) return;
    const antes = passosAnteriores.current;
    passosAnteriores.current = passos;
    if (!antes) return;
    const nova = SETUP_STEPS.find((s) => s.key !== "concluido" && passos.includes(s.key) && !antes.includes(s.key));
    if (nova && aberto) setCelebracao(nova.label);
  }, [passos, progresso, aberto]);
  useEffect(() => {
    if (!celebracao) return;
    const id = setTimeout(() => setCelebracao(null), CELEBRACAO_MS);
    return () => clearTimeout(id);
  }, [celebracao]);

  // Se os módulos mudaram com o assistente aberto, a etapa guardada pode ter
  // sumido: painel e corpo seguem a mesma etapa visível.
  const etapa: SetupStepKey | null = step ? visivelOuProxima(step) : null;
  const indice = Math.max(0, etapa ? visiveis.findIndex((s) => s.key === etapa) : 0);
  const atual = visiveis[indice] ?? visiveis[0];
  const chavesVisiveis = visiveis.map((s) => s.key);
  const pct = percentualPronto(chavesVisiveis, passos);
  const { feitas, puladas } = marcasDoProgresso(passos);

  const ir = (destino: SetupStepKey) => setStep(destino);
  // Etapa única: avançar ou voltar fecha o assistente.
  const proximo = () => (etapaUnica ? fechar() : ir(visiveis[Math.min(indice + 1, visiveis.length - 1)].key));
  const anterior = () => (etapaUnica ? fechar() : ir(visiveis[Math.max(indice - 1, 0)].key));

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && fechar()}>
      <DialogContent
        // Clique fora não fecha: no primeiro acesso, o clique no app que carrega
        // atrás dispensava o assistente sem a pessoa perceber. Fecha pelo X ou Esc.
        onInteractOutside={(e) => e.preventDefault()}
        className={
          "grid h-[min(800px,calc(100dvh-1rem))] max-h-none w-[calc(100%-1rem)] max-w-[1120px] grid-rows-[auto_1fr] gap-0 overflow-hidden p-0 " +
          "sm:rounded-[var(--via-radius-xl)] md:grid-cols-[288px_1fr] md:grid-rows-1 " +
          // O X do diálogo cai sobre o navy no celular e sobre o branco no computador.
          "[&>button:last-child]:z-20 [&>button:last-child]:text-white md:[&>button:last-child]:text-[var(--via-text-primary)] " +
          "max-sm:h-[100dvh] max-sm:w-full max-sm:rounded-none"
        }
        data-testid="setup-dialog"
      >
        <SetupRail
          etapas={visiveis}
          atual={atual.key}
          feitas={feitas}
          puladas={puladas}
          pct={pct}
          onIr={ir}
        />

        <section className="relative flex min-h-0 flex-col" style={{ background: "var(--via-surface)" }}>
          {celebracao && (
            // Sem bloquear: a camada não recebe clique e some sozinha.
            <div className="pointer-events-none absolute inset-0 z-10">
              <Celebration title="Etapa concluída" subtitle={`${celebracao}: pronto.`} />
            </div>
          )}

          {/* Scroll interno: QR Code, seletor de vozes e geração do prompt são altos.
              Sem respiro embaixo: o rodapé de cada etapa fica preso ao pé. */}
          <div
            className="min-h-0 flex-1 overflow-y-auto px-5 pt-6 md:px-8 md:pt-8"
            data-testid={`setup-step-${etapa ?? "loading"}`}
          >
            {carregando || !etapa ? (
              <div className="flex items-center justify-center gap-2 py-12" style={{ color: "var(--via-text-muted)" }}>
                <Loader2 className="h-5 w-5 animate-spin" strokeWidth={1.5} />
                Carregando configuração…
              </div>
            ) : (
              <div key={etapa} className="animate-in fade-in slide-in-from-right-6 duration-300">
                {etapa !== "concluido" && (
                  <div className="mb-4 space-y-1 pr-8">
                    <p className="text-[0.6875rem] font-medium uppercase tracking-[0.08em]" style={{ color: "var(--via-brand)" }}>
                      Passo {indice + 1} de {visiveis.length} · {PESO_LABEL[atual.peso]}
                    </p>
                    {/* O fio da história: por que esta etapa vem agora. */}
                    <p className="text-sm" style={{ color: "var(--via-text-muted)" }} data-testid="setup-historia">
                      {atual.historia}
                    </p>
                  </div>
                )}
                {etapa === "modulos" && <StepModulos onNext={proximo} />}
                {etapa === "empresa" && <StepEmpresa onNext={proximo} onBack={anterior} />}
                {etapa === "canal" && <StepCanal onNext={proximo} onBack={anterior} />}
                {etapa === "publico" && <StepPublico onNext={proximo} onBack={anterior} />}
                {etapa === "ia" && <StepIA onNext={proximo} onBack={anterior} />}
                {etapa === "voz" && <StepVoz onNext={proximo} onBack={anterior} />}
                {etapa === "pipeline" && <StepPipeline onNext={proximo} onBack={anterior} />}
                {etapa === "equipe" && <StepEquipe onNext={proximo} onBack={anterior} />}
                {etapa === "email" && <StepEmail onNext={proximo} onBack={anterior} />}
                {etapa === "kit" && <StepKit onNext={proximo} onBack={anterior} />}
                {etapa === "concluido" && <div className="pb-8"><StepConcluido onClose={fechar} /></div>}
              </div>
            )}
          </div>
        </section>
      </DialogContent>
    </Dialog>
  );
}
