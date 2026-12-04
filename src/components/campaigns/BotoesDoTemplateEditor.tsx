import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  MAX_TEXTO_DO_BOTAO, ROTULO_DO_TIPO, novoBotao, podeAcrescentar, type BotaoDoTemplate, type TipoDeBotao,
} from "@/lib/botoesDoTemplate";

type Props = {
  botoes: readonly BotaoDoTemplate[];
  onChange: (botoes: BotaoDoTemplate[]) => void;
};

const TIPOS: readonly TipoDeBotao[] = ["QUICK_REPLY", "URL", "PHONE_NUMBER"];

const DICA_DO_TIPO: Record<TipoDeBotao, string> = {
  QUICK_REPLY: "O cliente toca e a resposta chega na conversa como mensagem dele.",
  URL: "Abre um endereço no navegador do cliente.",
  PHONE_NUMBER: "Liga para o número informado.",
};

/** Lista editável dos botões do template: resposta rápida, link e telefone. */
export function BotoesDoTemplateEditor({ botoes, onChange }: Props) {
  const trocar = (indice: number, campos: Partial<BotaoDoTemplate>) =>
    onChange(botoes.map((b, i) => (i === indice ? { ...b, ...campos } : b)));
  const remover = (indice: number) => onChange(botoes.filter((_, i) => i !== indice));

  return (
    <div className="space-y-3" data-testid="tpl-botoes">
      <div>
        <Label>Botões (opcional)</Label>
        <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>
          Até 10 botões: respostas rápidas, 2 links e 1 telefone. No WhatsApp as respostas rápidas aparecem primeiro.
        </p>
      </div>

      {botoes.map((botao, indice) => (
        <div
          key={indice}
          className="space-y-2 rounded-[var(--via-radius-md)] border p-3"
          style={{ borderColor: "var(--via-border)" }}
          data-testid="tpl-botao"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium" style={{ color: "var(--via-text-muted)" }}>
              {ROTULO_DO_TIPO[botao.type]}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => remover(indice)}
              aria-label={`Remover o botão ${botao.text || indice + 1}`}
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.5} />
            </Button>
          </div>
          <Input
            value={botao.text}
            maxLength={MAX_TEXTO_DO_BOTAO}
            onChange={(e) => trocar(indice, { text: e.target.value })}
            placeholder="Texto do botão"
            aria-label={`Texto do botão ${indice + 1}`}
            data-testid="tpl-botao-texto"
          />
          {botao.type === "URL" && (
            <Input
              value={botao.url ?? ""}
              onChange={(e) => trocar(indice, { url: e.target.value })}
              placeholder="https://seusite.com.br"
              inputMode="url"
              aria-label={`Link do botão ${indice + 1}`}
              data-testid="tpl-botao-link"
            />
          )}
          {botao.type === "PHONE_NUMBER" && (
            <Input
              value={botao.phone_number ?? ""}
              onChange={(e) => trocar(indice, { phone_number: e.target.value })}
              placeholder="+5511999990000"
              inputMode="tel"
              aria-label={`Telefone do botão ${indice + 1}`}
              data-testid="tpl-botao-telefone"
            />
          )}
        </div>
      ))}

      <div className="flex flex-wrap gap-2">
        {TIPOS.map((tipo) => (
          <Button
            key={tipo}
            type="button"
            variant="outline"
            size="sm"
            className="gap-1.5"
            disabled={!podeAcrescentar(botoes, tipo)}
            title={DICA_DO_TIPO[tipo]}
            onClick={() => onChange([...botoes, novoBotao(tipo)])}
            data-testid={`tpl-botao-novo-${tipo}`}
          >
            <Plus className="h-4 w-4" strokeWidth={1.5} />
            {ROTULO_DO_TIPO[tipo]}
          </Button>
        ))}
      </div>
    </div>
  );
}
