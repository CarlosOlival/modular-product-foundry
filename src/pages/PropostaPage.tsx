import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Mail, MessageCircle, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageTitle } from "@/components/layout/PageTitle";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ErrorState";
import { useAuth } from "@/hooks/useAuth";
import { contactName, useDeal } from "@/hooks/useDeals";
import { useDealProducts } from "@/hooks/useDealProducts";
import { useOrganization } from "@/hooks/useSetup";
import { formatCurrency, formatDate } from "@/lib/format";
import { BILLING_LABELS, type ProductBilling } from "@/lib/produtos";
import {
  CONDICOES_PADRAO, contextoDaProposta, linkDoEmail, linkDoWhatsapp, numeroDaProposta, textoDeEnvio, totaisDaProposta,
  VALIDADE_PADRAO_DIAS, validadeAte,
} from "@/lib/proposta";
import { renderTemplate } from "@/lib/templates";

/** Cores fixas de papel: a folha sai igual nos dois temas e na impressão. */
const COR = { titulo: "#0A1F3B", texto: "#344054", apoio: "#475467", mudo: "#667085", borda: "#E4E7EC", linha: "#F2F4F7" } as const;

const ESTILO_DE_IMPRESSAO = `
  @page { size: A4; margin: 16mm; }
  @media print {
    body, .proposta-raiz { background: #fff !important; min-height: 0 !important; }
    .no-print { display: none !important; }
    .proposta-folha { box-shadow: none !important; margin: 0 !important; max-width: none !important; padding: 0 !important; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
    .proposta-folha tr { break-inside: avoid; }
  }
`;

/**
 * Proposta simples do negócio (recurso 4): página A4 com logo e dados da empresa,
 * cliente, itens, totais, condições e validade do modelo de Configurações > Geral.
 * O PDF sai pelo impresso do navegador; o envio abre o WhatsApp ou o e-mail com
 * o texto pronto, e a pessoa anexa o PDF. Rastreio de leitura, aceite e assinatura
 * ficam com a versão completa (Fecha+ e Assina.ai).
 */
export default function PropostaPage() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();
  const { data: deal, isLoading, error } = useDeal(id ?? null);
  const { data: itens } = useDealProducts(id ?? null);
  const { data: org } = useOrganization();

  const emissao = useMemo(() => new Date(), []);
  const validadeDias = org?.proposta_validade_dias ?? VALIDADE_PADRAO_DIAS;
  const validade = validadeAte(emissao, validadeDias);

  const totais = useMemo(() => totaisDaProposta((itens ?? []).map((i) => ({
    nome: i.product?.name ?? "Item",
    descricao: i.product?.description ?? null,
    quantidade: Number(i.quantity),
    precoUnitario: Number(i.unit_price),
    cobranca: ((i.billing ?? i.product?.billing ?? "one_time") as ProductBilling),
    adesaoUnitaria: Number(i.product?.setup_fee ?? 0),
    moeda: i.product?.currency ?? null,
  }))), [itens]);

  if (isLoading) return <div className="mx-auto max-w-3xl p-6"><Skeleton className="h-96 w-full" /></div>;
  if (error || !deal) {
    return <div className="mx-auto max-w-3xl p-6"><ErrorState title="Não foi possível abrir a proposta" error={error ?? new Error("Negócio não encontrado.")} /></div>;
  }

  const empresa = org?.name?.trim() || "Sua empresa";
  const cliente = contactName(deal.contact);
  const contexto = contextoDaProposta(deal);
  const condicoes = renderTemplate(org?.proposta_condicoes?.trim() || CONDICOES_PADRAO, contexto);
  const rodape = org?.proposta_rodape?.trim() ? renderTemplate(org.proposta_rodape, contexto) : null;
  const moeda = deal.currency;
  const semItens = totais.linhas.length === 0;
  // deals.value pode ter sido ajustado à mão (desconto, valor fechado): quem gera precisa saber.
  const valorDiverge = !semItens && Math.abs(totais.somaDosItens - Number(deal.value)) > 0.005;

  const texto = textoDeEnvio({
    primeiroNome: deal.contact?.first_name ?? null, empresa, titulo: deal.title, validade, formatarData: (d) => formatDate(d.toISOString()),
  });
  const telefoneDoContato = deal.contact?.whatsapp_phone ?? deal.contact?.phone ?? null;
  const whatsapp = linkDoWhatsapp(telefoneDoContato, texto);
  const email = linkDoEmail(deal.contact?.email, `Proposta ${numeroDaProposta(deal.id)}: ${deal.title}`, texto);

  return (
    <div className="proposta-raiz min-h-screen" style={{ background: "var(--via-surface)" }}>
      <style>{ESTILO_DE_IMPRESSAO}</style>

      <div className="no-print mx-auto max-w-3xl px-4 pt-4">
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2 gap-1.5">
          <Link to={`/deals/${deal.id}`}><ArrowLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Voltar ao negócio</Link>
        </Button>
        <PageTitle
          eyebrow="Negócio"
          title={deal.title}
          description="Proposta simples em PDF, pronta para baixar e enviar ao cliente."
          className="mb-3"
          actions={
            <>
              <Button className="gap-1.5" onClick={() => window.print()} data-testid="proposta-pdf">
                <Printer className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Baixar PDF
              </Button>
              {whatsapp && (
                <Button asChild variant="outline" className="gap-1.5">
                  <a href={whatsapp} target="_blank" rel="noopener noreferrer" data-testid="proposta-whatsapp">
                    <MessageCircle className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Enviar pelo WhatsApp
                  </a>
                </Button>
              )}
              {email && (
                <Button asChild variant="outline" className="gap-1.5">
                  <a href={email} data-testid="proposta-email"><Mail className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Enviar por e-mail</a>
                </Button>
              )}
            </>
          }
        />
      </div>
      <p className="no-print mx-auto max-w-3xl px-4 pb-3 text-xs" style={{ color: "var(--via-text-muted)" }}>
        Baixe o PDF e anexe na conversa: o envio abre o WhatsApp ou o e-mail com o texto pronto. Para saber se o
        cliente leu, cobrar na hora certa ou fechar com assinatura, use a proposta completa (Fecha+ e Assina.ai).
      </p>

      <article className="proposta-folha mx-auto mb-8 max-w-3xl bg-white p-10 text-[13px] leading-relaxed shadow-sm" style={{ color: "#101828" }}
        data-testid="proposta-folha">
        <header className="flex items-start justify-between gap-6 border-b pb-6" style={{ borderColor: COR.borda }}>
          <div className="flex items-center gap-4">
            {org?.logo_url && <img src={org.logo_url} alt="" className="h-12 w-auto object-contain" />}
            <div>
              <p className="text-lg font-medium" style={{ color: COR.titulo }}>{empresa}</p>
              {profile?.full_name && <p style={{ color: COR.apoio }}>{profile.full_name}{profile.email ? ` · ${profile.email}` : ""}{profile.phone ? ` · ${profile.phone}` : ""}</p>}
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs uppercase tracking-wide" style={{ color: COR.mudo }}>Proposta comercial</p>
            <p className="font-mono text-sm" style={{ color: COR.titulo }}>Nº {numeroDaProposta(deal.id)}</p>
            <p style={{ color: COR.apoio }}>Emitida em {formatDate(emissao.toISOString())}</p>
            <p style={{ color: COR.apoio }}>Válida até {formatDate(validade.toISOString())}</p>
          </div>
        </header>

        <section className="grid gap-6 py-6 sm:grid-cols-2">
          <div>
            <p className="text-xs uppercase tracking-wide" style={{ color: COR.mudo }}>Para</p>
            <p className="font-medium" style={{ color: COR.titulo }}>{deal.company?.name ?? cliente ?? "Cliente"}</p>
            {deal.company?.name && cliente && <p style={{ color: COR.apoio }}>{cliente}</p>}
            {deal.contact?.email && <p style={{ color: COR.apoio }}>{deal.contact.email}</p>}
            {telefoneDoContato && <p style={{ color: COR.apoio }}>{telefoneDoContato}</p>}
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide" style={{ color: COR.mudo }}>Referente a</p>
            <p className="font-medium" style={{ color: COR.titulo }}>{deal.title}</p>
          </div>
        </section>

        <section>
          {semItens ? (
            <div className="rounded-lg border p-4" style={{ borderColor: COR.borda }}>
              <p className="font-medium" style={{ color: COR.titulo }}>Valor da proposta: {formatCurrency(deal.value, moeda)}</p>
              <p className="no-print text-xs" style={{ color: COR.mudo }}>
                Sem itens no negócio: a proposta mostra só o valor total. Adicione produtos ou serviços no negócio para sair a tabela.
              </p>
            </div>
          ) : (
            <table className="w-full border-collapse">
              <caption className="sr-only">Itens da proposta</caption>
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide" style={{ color: COR.mudo }}>
                  <th scope="col" className="border-b py-2 pr-2 font-medium" style={{ borderColor: COR.borda }}>Item</th>
                  <th scope="col" className="border-b py-2 pr-2 text-right font-medium" style={{ borderColor: COR.borda }}>Qtd.</th>
                  <th scope="col" className="border-b py-2 pr-2 text-right font-medium" style={{ borderColor: COR.borda }}>Unitário</th>
                  <th scope="col" className="border-b py-2 pr-2 font-medium" style={{ borderColor: COR.borda }}>Cobrança</th>
                  <th scope="col" className="border-b py-2 pr-2 text-right font-medium" style={{ borderColor: COR.borda }}>Adesão</th>
                  <th scope="col" className="border-b py-2 text-right font-medium" style={{ borderColor: COR.borda }}>Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {totais.linhas.map((l, i) => (
                  <tr key={itens?.[i]?.id ?? i} className="align-top">
                    <td className="border-b py-2 pr-2" style={{ borderColor: COR.linha }}>
                      <p className="font-medium" style={{ color: COR.titulo }}>{l.nome}</p>
                      {l.descricao && <p className="text-xs" style={{ color: COR.mudo }}>{l.descricao}</p>}
                    </td>
                    <td className="border-b py-2 pr-2 text-right tabular-nums" style={{ borderColor: COR.linha }}>{l.quantidade}</td>
                    <td className="border-b py-2 pr-2 text-right tabular-nums" style={{ borderColor: COR.linha }}>{formatCurrency(l.precoUnitario, l.moeda ?? moeda)}</td>
                    <td className="border-b py-2 pr-2" style={{ borderColor: COR.linha }}>{BILLING_LABELS[l.cobranca as ProductBilling] ?? BILLING_LABELS.one_time}</td>
                    <td className="border-b py-2 pr-2 text-right tabular-nums" style={{ borderColor: COR.linha }}>
                      {l.adesao ? formatCurrency(l.adesao, l.moeda ?? moeda) : <span aria-label="Sem adesão">·</span>}
                    </td>
                    <td className="border-b py-2 text-right tabular-nums" style={{ borderColor: COR.linha }}>{formatCurrency(l.subtotal, l.moeda ?? moeda)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {!semItens && (
            <dl className="ml-auto mt-4 grid max-w-xs gap-1 text-right" data-testid="proposta-totais">
              {totais.aVista > 0 && <Total rotulo={totais.adesoes > 0 ? "À vista (único e adesão)" : "À vista"} valor={formatCurrency(totais.aVista, moeda)} />}
              {totais.mensal > 0 && <Total rotulo="Mensal" valor={formatCurrency(totais.mensal, moeda)} />}
              {totais.anual > 0 && <Total rotulo="Anual" valor={formatCurrency(totais.anual, moeda)} />}
              {totais.porHora > 0 && <Total rotulo="Por hora" valor={formatCurrency(totais.porHora, moeda)} />}
              <Total rotulo="Total da proposta" valor={formatCurrency(deal.value, moeda)} destaque />
            </dl>
          )}
          {valorDiverge && (
            <p className="no-print mt-2 text-right text-xs" style={{ color: COR.mudo }} data-testid="proposta-valor-diverge">
              O total ({formatCurrency(deal.value, moeda)}) é o valor do negócio e difere da soma dos itens ({formatCurrency(totais.somaDosItens, moeda)}). Confira antes de enviar.
            </p>
          )}
        </section>

        <section className="mt-8 space-y-2">
          <p className="text-xs uppercase tracking-wide" style={{ color: COR.mudo }}>Condições</p>
          <p className="whitespace-pre-line" style={{ color: COR.texto }}>{condicoes}</p>
          <p style={{ color: COR.texto }}>Validade: {validadeDias} dias, até {formatDate(validade.toISOString())}.</p>
        </section>

        <footer className="mt-10 border-t pt-4 text-xs" style={{ borderColor: COR.borda, color: COR.mudo }}>
          <p className="whitespace-pre-line">{rodape ?? `${empresa} · ${formatDate(emissao.toISOString())}`}</p>
        </footer>
      </article>
    </div>
  );
}

function Total({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt style={{ color: destaque ? COR.titulo : COR.mudo }} className={destaque ? "font-medium" : undefined}>{rotulo}</dt>
      <dd className={`tabular-nums ${destaque ? "text-base font-medium" : ""}`} style={{ color: COR.titulo }}>{valor}</dd>
    </div>
  );
}
