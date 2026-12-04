import { ExternalLink, Phone, Reply } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { formatarWhatsapp, type BotaoDoTemplate, type EstiloDoTrecho, type TipoDeBotao } from "@/lib/botoesDoTemplate";
import { renderTemplate } from "@/lib/templateWhatsapp";

type Props = {
  corpo: string;
  /** Valores de exemplo, na ordem das variáveis ({{1}}, {{2}}, ...). */
  exemplos: string[];
  rodape: string;
  botoes: readonly BotaoDoTemplate[];
};

const CLASSE_DO_ESTILO: Record<Exclude<EstiloDoTrecho, null>, string> = {
  negrito: "font-semibold",
  italico: "italic",
  riscado: "line-through",
};

const ICONE_DO_TIPO: Record<TipoDeBotao, LucideIcon> = {
  QUICK_REPLY: Reply,
  URL: ExternalLink,
  PHONE_NUMBER: Phone,
};

/** No WhatsApp as respostas rápidas vêm antes de link e telefone. */
function naOrdemDoWhatsapp(botoes: readonly BotaoDoTemplate[]): BotaoDoTemplate[] {
  return [...botoes.filter((b) => b.type === "QUICK_REPLY"), ...botoes.filter((b) => b.type !== "QUICK_REPLY")];
}

/**
 * Como a mensagem chega para o cliente: corpo com os exemplos no lugar das
 * variáveis e a formatação do WhatsApp, rodapé e botões.
 */
export function PreviaDoTemplate({ corpo, exemplos, rodape, botoes }: Props) {
  // Variável sem exemplo continua aparecendo como {{n}}, para a pessoa ver o que falta.
  const comExemplos = exemplos.map((valor, indice) => valor.trim() || `{{${indice + 1}}}`);
  const texto = renderTemplate(corpo, comExemplos);
  const visiveis = naOrdemDoWhatsapp(botoes).filter((b) => b.text.trim());

  return (
    <div
      className="rounded-[var(--via-radius-lg)] p-4"
      style={{ background: "var(--via-navy-06)" }}
      data-testid="tpl-previa"
      role="group"
      aria-label="Prévia da mensagem"
    >
      <p className="mb-2 text-xs font-medium" style={{ color: "var(--via-text-muted)" }}>Prévia</p>
      <div className="max-w-[20rem] overflow-hidden rounded-2xl" style={{ background: "var(--via-surface)" }}>
        <div className="space-y-1 px-3 py-2">
          {texto.trim() ? (
            <p className="whitespace-pre-wrap break-words text-sm" style={{ color: "var(--via-text-primary)" }}>
              {formatarWhatsapp(texto).map((trecho, indice) => (
                <span key={indice} className={trecho.estilo ? CLASSE_DO_ESTILO[trecho.estilo] : undefined}>
                  {trecho.texto}
                </span>
              ))}
            </p>
          ) : (
            <p className="text-sm" style={{ color: "var(--via-text-muted)" }}>O corpo da mensagem aparece aqui.</p>
          )}
          {rodape.trim() && (
            <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>{rodape}</p>
          )}
        </div>
        {visiveis.map((botao, indice) => {
          const Icone = ICONE_DO_TIPO[botao.type];
          return (
            <div
              key={indice}
              className="flex items-center justify-center gap-1.5 border-t px-3 py-2 text-sm font-medium"
              style={{ borderColor: "var(--via-border)", color: "var(--via-brand)" }}
              data-testid="tpl-previa-botao"
            >
              <Icone className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />
              {botao.text}
            </div>
          );
        })}
      </div>
    </div>
  );
}
