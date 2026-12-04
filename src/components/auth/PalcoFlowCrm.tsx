import { LoginStage, type StageCard } from "./LoginStage";
import { MARCA } from "@/config/marca";

/** Nome do produto que aparece com o logo nas telas de acesso. */
export const PRODUTO_ACESSO = MARCA.nome;

/** Números decorativos do palco (aria-hidden no componente): plausíveis e redondos. */
const CARDS: [StageCard, StageCard, StageCard] = [
  { rotulo: "Vendas em 30 dias", valor: 482.6, formato: "moeda-mil", sub: "18,4% vs. mês anterior", delta: true },
  { rotulo: "Conversas atendidas", valor: 11920, formato: "inteiro", sub: "WhatsApp, e-mail e voz · 90 dias" },
  { rotulo: "Etapas do funil", valor: 6, formato: "inteiro" },
];

/** O palco navy da direita com os textos do Flow CRM, o mesmo nas três telas de acesso. */
export function PalcoFlowCrm() {
  return (
    <LoginStage
      titulo="Cada conversa vira negócio. Cada negócio, receita."
      lead="WhatsApp, e-mail e voz atendidos pela IA, num funil que a equipe inteira enxerga."
      cards={CARDS}
    />
  );
}
