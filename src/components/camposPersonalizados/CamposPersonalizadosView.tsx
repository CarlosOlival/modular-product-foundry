import { useCustomFields } from "@/hooks/useCustomFields";
import { valorDoCampoParaExibir, type EntidadeDoCampo } from "@/lib/camposPersonalizados";

type Props = {
  entidade: EntidadeDoCampo;
  customFields: unknown;
  /** `card` na ficha; `secao` dentro de um painel lateral. */
  variante?: "card" | "secao";
};

/**
 * Campos personalizados preenchidos de um contato, empresa ou negócio. Só mostra
 * o que tem valor: campo vazio não vira linha em branco na ficha.
 */
export function CamposPersonalizadosView({ entidade, customFields, variante = "card" }: Props) {
  const { data: definicoes } = useCustomFields(entidade);
  const campos = customFields && typeof customFields === "object" && !Array.isArray(customFields)
    ? customFields as Record<string, unknown> : {};
  const itens = (definicoes ?? []).flatMap((def) => {
    const valor = valorDoCampoParaExibir(def, campos[def.field_key]);
    return valor === null ? [] : [{ chave: def.field_key, rotulo: def.field_label, valor }];
  });
  if (!itens.length) return null;

  return (
    <section className={variante === "card" ? "via-card space-y-3 p-4" : "space-y-2"} data-testid="campos-personalizados-ficha">
      <h3 className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Mais informações</h3>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
        {itens.map((item) => (
          <div key={item.chave} className="min-w-0" data-testid={`campo-ficha-${item.chave}`}>
            <dt className="text-xs" style={{ color: "var(--via-text-muted)" }}>{item.rotulo}</dt>
            <dd className="break-words text-sm" style={{ color: "var(--via-text-body)" }}>{item.valor}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
