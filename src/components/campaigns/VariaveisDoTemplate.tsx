import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  FONTES_DA_VARIAVEL, previaDaCampanha, type FonteDaVariavel, type VariavelDaCampanha,
} from "@/lib/campanhaVariaveis";

type Props = {
  /** Corpo do template aprovado, com {{1}}, {{2}}... */
  corpo: string;
  variaveis: VariavelDaCampanha[];
  onChange: (variaveis: VariavelDaCampanha[]) => void;
};

/**
 * Para cada variável do template, de onde sai o valor: um dado do contato ou um
 * texto fixo. Substitui a digitação de {{nome}} na ordem certa, que errava sem
 * avisar e fazia a Meta recusar o envio.
 */
export function VariaveisDoTemplate({ corpo, variaveis, onChange }: Props) {
  const alterar = (indice: number, mudanca: Partial<VariavelDaCampanha>) => {
    onChange(variaveis.map((v, i) => (i === indice ? { ...v, ...mudanca } : v)));
  };

  return (
    <div className="space-y-3" data-testid="campanha-variaveis">
      {variaveis.length > 0 && (
        <div className="space-y-2">
          <Label>Variáveis do template</Label>
          {variaveis.map((variavel, indice) => {
            const numero = indice + 1;
            const fixo = variavel.fonte === "fixo";
            return (
              <div key={numero} className="grid grid-cols-1 gap-2 sm:grid-cols-[auto_1fr_1fr] sm:items-center">
                <span className="text-sm tabular-nums" style={{ color: "var(--via-text-muted)" }}>
                  {`{{${numero}}}`}
                </span>
                <Select value={variavel.fonte} onValueChange={(v) => alterar(indice, { fonte: v as FonteDaVariavel })}>
                  <SelectTrigger aria-label={`De onde vem a variável ${numero}`} data-testid={`campanha-variavel-${numero}-fonte`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FONTES_DA_VARIAVEL.map((fonte) => (
                      <SelectItem key={fonte.valor} value={fonte.valor}>{fonte.rotulo}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  value={variavel.valor}
                  onChange={(e) => alterar(indice, { valor: e.target.value })}
                  aria-label={fixo ? `Texto da variável ${numero}` : `Texto reserva da variável ${numero}`}
                  placeholder={fixo ? "Texto que vai para todos" : "Se o contato não tiver (opcional)"}
                  data-testid={`campanha-variavel-${numero}-valor`}
                />
              </div>
            );
          })}
          <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>
            O WhatsApp não aceita variável vazia: o contato sem o dado escolhido recebe o texto reserva.
            Sem texto reserva, o envio para ele não sai e aparece como falha na campanha.
          </p>
        </div>
      )}

      <div className="space-y-1.5">
        <Label>Como a mensagem vai sair</Label>
        <p
          className="whitespace-pre-wrap rounded-lg p-3 text-sm"
          style={{ background: "var(--via-surface)", color: "var(--via-text-body)" }}
          data-testid="campanha-previa"
        >
          {previaDaCampanha(corpo, variaveis)}
        </p>
      </div>
    </div>
  );
}
