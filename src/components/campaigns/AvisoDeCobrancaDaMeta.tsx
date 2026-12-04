import { CreditCard } from "lucide-react";

/**
 * Quem paga o disparo oficial do WhatsApp. Clientes recarregavam o saldo do
 * Zernio achando que era ele que pagava os templates.
 */
export function AvisoDeCobrancaDaMeta() {
  return (
    <div
      className="flex items-start gap-2 rounded-lg border p-3"
      style={{ borderColor: "var(--via-border)" }}
      data-testid="aviso-cobranca-meta"
    >
      <CreditCard className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.5} style={{ color: "var(--via-text-muted)" }} aria-hidden />
      <p className="text-xs" style={{ color: "var(--via-text-body)" }}>
        Quem cobra o disparo de template é a Meta, por mensagem entregue, no cartão cadastrado na conta
        do WhatsApp Business (Gerenciador de Negócios). Isso vale também quando o envio passa pelo Zernio:
        o saldo do Zernio não paga os templates. Confira a forma de pagamento na Meta antes de disparar.
      </p>
    </div>
  );
}
