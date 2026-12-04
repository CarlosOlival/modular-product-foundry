import { itensDeRastreio } from "@/lib/rastreio";

type Props = {
  customFields: unknown;
  /** `card` na ficha do contato; `secao` dentro do painel lateral. */
  variante?: "card" | "secao";
};

/**
 * De onde o lead veio: UTMs, clique do anúncio e página de entrada gravados no
 * contato. Sem rastreio não ocupa espaço na tela.
 */
export function RastreioDoLead({ customFields, variante = "card" }: Props) {
  const itens = itensDeRastreio(customFields);
  if (!itens.length) return null;

  return (
    <section className={variante === "card" ? "via-card space-y-3 p-4" : "space-y-2"} data-testid="rastreio-do-lead">
      <h3 className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>
        Rastreio
      </h3>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
        {itens.map((item) => (
          <div key={item.chave} className="min-w-0" data-testid={`rastreio-${item.chave}`}>
            <dt className="text-xs" style={{ color: "var(--via-text-muted)" }}>
              {item.rotulo}
            </dt>
            <dd className="break-words text-sm" style={{ color: "var(--via-text-body)" }}>
              {item.valor}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
