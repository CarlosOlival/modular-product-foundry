import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Rodapé fixo de cada etapa (DS SUBIDO): fica preso ao pé da área de conteúdo
 * enquanto o formulário rola, com "Voltar" em texto à esquerda e a ação navy à
 * direita. As margens negativas casam com o respiro da área de conteúdo do
 * SetupWizardDialog (px-5, md:px-8).
 */
export function RodapeDaEtapa({ children }: { children: ReactNode }) {
  return (
    <footer
      className="sticky bottom-0 z-[1] -mx-5 mt-6 space-y-2 border-t px-5 py-4 md:-mx-8 md:px-8"
      style={{ borderColor: "var(--via-border-soft)", background: "var(--via-surface)" }}
      data-testid="setup-rodape"
    >
      {children}
    </footer>
  );
}

/** "Voltar" do rodapé: texto com seta, sem moldura, para não competir com a ação principal. */
export function BotaoVoltar({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) {
  return (
    <Button type="button" variant="ghost" onClick={onClick} disabled={disabled} className="gap-1.5 px-2">
      <ArrowLeft aria-hidden />
      Voltar
    </Button>
  );
}
