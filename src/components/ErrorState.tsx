import type { ReactNode } from "react";
import { mensagemDeErro } from "@/lib/mensagemDeErro";

/** Texto passado como string é do app; qualquer outro erro passa pela tradução. */
function messageOf(error: unknown, contexto: string): string {
  if (typeof error === "string") return error;
  return mensagemDeErro(error, contexto);
}

/**
 * Estado de erro padrão do CRM: card com título em coral + mensagem derivada
 * do erro. Extraído do padrão repetido nas páginas de lista para manter
 * consistência. Aceita `error` (Error | string | unknown) ou `message` direto.
 * A mensagem crua da API nunca aparece: vai para o console.
 */
export function ErrorState({
  title = "Não foi possível carregar",
  error,
  message,
  action,
  contexto = "carregar estes dados",
}: {
  title?: string;
  error?: unknown;
  message?: ReactNode;
  action?: ReactNode;
  /** O que a tela tentava fazer, usado no texto padrão (ex.: "carregar os contatos"). */
  contexto?: string;
}) {
  return (
    <div className="via-card p-4" data-testid="error-state">
      <p className="text-sm font-medium text-via-coral">{title}</p>
      <p className="text-sm" style={{ color: "var(--via-text-body)" }}>
        {message ?? messageOf(error, contexto)}
      </p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
