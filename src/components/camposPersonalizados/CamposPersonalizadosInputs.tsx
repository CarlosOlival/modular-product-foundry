import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  opcoesDoCampo, type DefinicaoDoCampo, type ValorNoFormulario, type ValoresDosCampos,
} from "@/lib/camposPersonalizados";

const SEM_OPCAO = "__vazio__";

type Props = {
  definicoes: readonly DefinicaoDoCampo[];
  valores: ValoresDosCampos;
  onChange: (chave: string, valor: ValorNoFormulario) => void;
};

/** Os campos personalizados de uma entidade, dentro do formulário dela. Sem campos, não ocupa espaço. */
export function CamposPersonalizadosInputs({ definicoes, valores, onChange }: Props) {
  if (!definicoes.length) return null;

  return (
    <fieldset className="space-y-4 border-t pt-4" style={{ borderColor: "var(--via-border)" }} data-testid="campos-personalizados">
      <legend className="sr-only">Campos personalizados</legend>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {definicoes.map((def) => (
          <Campo key={def.id} def={def} valor={valores[def.field_key]} onChange={(v) => onChange(def.field_key, v)} />
        ))}
      </div>
    </fieldset>
  );
}

/** Nome do campo; o obrigatório é dito por extenso para o leitor de tela, não só com asterisco. */
function Rotulo({ def }: { def: DefinicaoDoCampo }) {
  return (
    <>
      {def.field_label}
      {def.is_required && (
        <>
          <span aria-hidden> *</span>
          <span className="sr-only"> (obrigatório)</span>
        </>
      )}
    </>
  );
}

/**
 * Opções do campo mais o valor gravado que já não está na lista (o administrador
 * tirou ou renomeou a opção). Ele continua aparecendo, marcado como removido:
 * em branco, a pessoa acharia que o campo nunca foi preenchido.
 */
function opcoesComAsGravadas(def: DefinicaoDoCampo, gravadas: string[]): { valor: string; rotulo: string }[] {
  const opcoes = opcoesDoCampo(def.options);
  const fora = gravadas.filter((g) => g && !opcoes.includes(g));
  return [...opcoes.map((o) => ({ valor: o, rotulo: o })), ...fora.map((o) => ({ valor: o, rotulo: `${o} (removida)` }))];
}

function Campo({ def, valor, onChange }: { def: DefinicaoDoCampo; valor: ValorNoFormulario | undefined; onChange: (v: ValorNoFormulario) => void }) {
  const id = `campo-${def.field_key}`;

  if (def.field_type === "boolean") {
    return (
      <label htmlFor={id} className="flex items-center gap-2 self-end pb-2 text-sm" style={{ color: "var(--via-text-body)" }}>
        <Switch id={id} checked={valor === true} onCheckedChange={onChange} data-testid={id} />
        {def.field_label}
      </label>
    );
  }

  if (def.field_type === "multi_select") {
    const escolhidas = Array.isArray(valor) ? valor : [];
    const alternar = (opcao: string, marcada: boolean) =>
      onChange(marcada ? [...escolhidas, opcao] : escolhidas.filter((o) => o !== opcao));
    return (
      <fieldset className="space-y-2 sm:col-span-2" data-testid={id}>
        <legend className="text-sm font-medium"><Rotulo def={def} /></legend>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {opcoesComAsGravadas(def, escolhidas).map((opcao) => (
            <label key={opcao.valor} className="flex items-center gap-2 text-sm" style={{ color: "var(--via-text-body)" }}>
              <Checkbox checked={escolhidas.includes(opcao.valor)} onCheckedChange={(marcada) => alternar(opcao.valor, marcada === true)} />
              {opcao.rotulo}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }

  if (def.field_type === "select") {
    const atual = typeof valor === "string" && valor ? valor : SEM_OPCAO;
    return (
      <div className="space-y-2">
        <Label htmlFor={id}><Rotulo def={def} /></Label>
        <Select value={atual} onValueChange={(v) => onChange(v === SEM_OPCAO ? "" : v)}>
          <SelectTrigger id={id} data-testid={id} aria-required={def.is_required}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={SEM_OPCAO}>Não informado</SelectItem>
            {opcoesComAsGravadas(def, [atual === SEM_OPCAO ? "" : atual]).map((opcao) => (
              <SelectItem key={opcao.valor} value={opcao.valor}>{opcao.rotulo}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={id}><Rotulo def={def} /></Label>
      <Input
        id={id}
        type={def.field_type === "date" ? "date" : "text"}
        inputMode={def.field_type === "number" ? "decimal" : undefined}
        value={typeof valor === "string" ? valor : ""}
        onChange={(e) => onChange(e.target.value)}
        aria-required={def.is_required}
        data-testid={id}
      />
    </div>
  );
}
