import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useState } from "react";
import { toast } from "sonner";
import { Check, CheckCircle2, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandTile } from "@/components/brand/brand-icon";
import { EvolutionSetup } from "@/components/whatsapp/EvolutionSetup";
import { MetaSetup } from "@/components/whatsapp/MetaSetup";
import { ZernioSetup } from "@/components/whatsapp/ZernioSetup";
import { useSetProvider, type WhatsAppProvider } from "@/hooks/useWhatsAppConfig";

const PROVIDER_LABEL: Record<WhatsAppProvider, string> = {
  evolution: "Evolution API",
  meta_official: "API Oficial (Meta)",
  zernio: "Zernio (multicanal)",
};

export type ProviderWizardStep = "choose" | "setup" | "done";
type Step = ProviderWizardStep;

const STEPS: { key: Step; label: string }[] = [
  { key: "choose", label: "Provedor" },
  { key: "setup", label: "Conexão" },
  { key: "done", label: "Pronto" },
];

interface ProviderOption {
  value: WhatsAppProvider;
  title: string;
  description: string;
  /** Id do logo oficial no brand-icon (DS SUBIDO: provedor aparece com a marca, não com ícone genérico). */
  marca: string;
  note: string;
}

const OPTIONS: ProviderOption[] = [
  {
    value: "evolution",
    title: "Evolution API",
    description: "Conecta um número comum de WhatsApp via QR Code, através de um servidor Evolution.",
    marca: "evolution",
    note: "Ideal para começar rápido com um número existente. Campanhas em massa não ficam disponíveis.",
  },
  {
    value: "meta_official",
    title: "API Oficial (Meta)",
    description: "Usa a WhatsApp Business Platform oficial, com número verificado e recursos de campanha.",
    marca: "meta_official",
    note: "Requer conta Business aprovada na Meta. Libera campanhas e templates oficiais.",
  },
  {
    value: "zernio",
    title: "Zernio",
    description: "Plataforma multicanal: WhatsApp, Instagram, Telegram, Facebook e mais, tudo em um só inbox.",
    marca: "zernio",
    note: "Conecte vários canais por OAuth. Libera campanhas. Ideal para atender além do WhatsApp.",
  },
];

/**
 * `onStepChange` avisa quem hospeda o wizard em que passo ele está.
 *
 * Existe porque cada tela de conexão (Evolution, Meta, Zernio) já tem o próprio
 * "Voltar" — que volta à escolha do provedor. No onboarding isso aparecia junto
 * com o "Voltar" da etapa, e a tela ficava com dois botões idênticos e destinos
 * diferentes. Quem hospeda usa isso para esconder o seu enquanto o interno está
 * na tela.
 */
export function ProviderWizard({
  onDone,
  onStepChange,
  doneLabel = "Abrir inbox",
}: {
  onDone: () => void;
  onStepChange?: (step: ProviderWizardStep) => void;
  /** Texto do botão final: em Integrações volta para a lista de contas, não para a Inbox. */
  doneLabel?: string;
}) {
  const setProvider = useSetProvider();
  const [step, setStep] = useState<Step>("choose");
  const [provider, setProvider_] = useState<WhatsAppProvider | null>(null);

  const stepIndex = STEPS.findIndex((s) => s.key === step);

  const irPara = (destino: Step) => {
    setStep(destino);
    onStepChange?.(destino);
  };

  const chooseProvider = async (value: WhatsAppProvider) => {
    setProvider_(value);
    try {
      // Grava a escolha já aqui: o inbox e as campanhas dependem do provider,
      // e se o usuário abandonar no meio a config parcial ainda faz sentido.
      await setProvider.mutateAsync(value);
      irPara("setup");
    } catch (error) {
      toast.error(mensagemDeErro(error, "salvar o provedor"));
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      {/* Cabeçalho + stepper */}
      <div className="space-y-4 text-center">
        <div className="flex justify-center">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-full"
            style={{ background: "var(--via-surface)" }}
          >
            <MessageCircle className="h-6 w-6" strokeWidth={1.5} style={{ color: "var(--via-text-muted)" }} />
          </div>
        </div>
        <div>
          <h2 className="text-xl font-medium tracking-[-0.015em]" style={{ color: "var(--via-text-primary)" }}>
            Configurar WhatsApp
          </h2>
          <p className="text-sm" style={{ color: "var(--via-text-muted)" }}>
            Conecte um provedor para começar a atender pelo WhatsApp com IA.
          </p>
        </div>

        <div className="flex items-center justify-center gap-2">
          {STEPS.map((s, i) => (
            <div key={s.key} className="flex items-center gap-2">
              <span
                className="flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium"
                style={
                  i <= stepIndex
                    ? { background: "var(--via-destaque-bg)", color: "var(--via-destaque-text)" }
                    : { background: "var(--via-surface)", color: "var(--via-text-muted)" }
                }
              >
                {i < stepIndex ? <Check className="h-3 w-3" strokeWidth={2} aria-hidden /> : i + 1}
              </span>
              <span
                className="text-xs"
                style={{ color: i <= stepIndex ? "var(--via-text-primary)" : "var(--via-text-muted)" }}
              >
                {s.label}
              </span>
              {i < STEPS.length - 1 && (
                <span className="h-px w-6" style={{ background: "var(--via-border)" }} />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Passo 1: escolha do provedor */}
      {step === "choose" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {OPTIONS.map((option) => {
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => chooseProvider(option.value)}
                disabled={setProvider.isPending}
                // Card clicável do DS: hover com borda navy-20 e lavagem, sem "levitar" com sombra.
                className="via-card flex flex-col gap-3 p-5 text-left transition-colors hover:border-[var(--via-navy-20)] hover:bg-[var(--via-navy-02)] disabled:opacity-60"
              >
                <BrandTile id={option.marca} size={40} />
                <div>
                  <p className="text-base font-medium" style={{ color: "var(--via-text-primary)" }}>
                    {option.title}
                  </p>
                  <p className="mt-1 text-sm" style={{ color: "var(--via-text-body)" }}>
                    {option.description}
                  </p>
                </div>
                <p className="mt-auto text-xs" style={{ color: "var(--via-text-muted)" }}>
                  {option.note}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* Passo 2: conexão específica do provedor */}
      {step === "setup" && provider === "evolution" && (
        <EvolutionSetup onConnected={() => irPara("done")} onBack={() => irPara("choose")} />
      )}
      {step === "setup" && provider === "meta_official" && (
        <MetaSetup onConnected={() => irPara("done")} onBack={() => irPara("choose")} />
      )}
      {step === "setup" && provider === "zernio" && (
        <ZernioSetup onConnected={() => irPara("done")} onBack={() => irPara("choose")} />
      )}

      {/* Passo 3: resumo */}
      {step === "done" && (
        <div className="via-card flex flex-col items-center gap-4 p-8 text-center">
          <CheckCircle2 className="h-12 w-12" strokeWidth={1.5} style={{ color: "var(--via-text-primary)" }} />
          <div>
            <p className="text-lg font-medium" style={{ color: "var(--via-text-primary)" }}>
              Atendimento configurado
            </p>
            <p className="text-sm" style={{ color: "var(--via-text-muted)" }}>
              Provedor: {provider ? PROVIDER_LABEL[provider] : "-"}. As conversas recebidas passam a
              aparecer no inbox. O número começa como “Só responde”: para ele também prospectar
              (abordagem ativa, campanhas, lembretes), mude o papel em Integrações › Canais. A
              personalidade geral da IA fica em Configurações › IA.
            </p>
          </div>
          <Button onClick={onDone}>{doneLabel}</Button>
        </div>
      )}
    </div>
  );
}
