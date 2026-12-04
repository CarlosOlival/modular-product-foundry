/**
 * Variáveis do template numa campanha: para cada {{n}} do corpo, de onde sai o
 * valor. Fica gravado em `campaigns.variables`, na ordem das variáveis, e é o
 * disparador (supabase/functions/_shared/campanha.ts) que troca pelo dado de
 * cada contato na hora do envio. As chaves de `fonte` são as mesmas de lá.
 */
import { renderTemplate, sugerirParametros, variaveisDoTemplate } from "@/lib/templateWhatsapp";

export const FONTES_DA_VARIAVEL = [
  { valor: "nome", rotulo: "Nome" },
  { valor: "sobrenome", rotulo: "Sobrenome" },
  { valor: "nome_completo", rotulo: "Nome completo" },
  { valor: "empresa", rotulo: "Empresa" },
  { valor: "email", rotulo: "E-mail" },
  { valor: "telefone", rotulo: "Telefone" },
  { valor: "fixo", rotulo: "Texto fixo" },
] as const;

export type FonteDaVariavel = (typeof FONTES_DA_VARIAVEL)[number]["valor"];

/** `valor` é o texto da fonte "fixo"; nas outras, o texto reserva para o contato sem aquele dado. */
export interface VariavelDaCampanha {
  fonte: FonteDaVariavel;
  valor: string;
}

/** Marcador que só serve para descobrir qual variável vem depois de um cumprimento. */
const E_NOME = "\u0000nome";

/**
 * Uma variável por {{n}} do corpo. A que vem depois de um cumprimento ("Olá
 * {{1}}") já nasce como Nome; as outras ficam para a pessoa escolher, porque
 * adivinhar o dado mandaria a mensagem errada sem ninguém perceber.
 */
export function variaveisIniciais(corpo: string): VariavelDaCampanha[] {
  return sugerirParametros(corpo, E_NOME).map((sugestao) => ({ fonte: sugestao === E_NOME ? "nome" : "fixo", valor: "" }));
}

const rotuloDaFonte = (fonte: FonteDaVariavel): string => FONTES_DA_VARIAVEL.find((f) => f.valor === fonte)?.rotulo ?? fonte;

/** Como a mensagem vai sair: dado do contato entre colchetes, texto fixo como foi escrito. */
export function previaDaCampanha(corpo: string, variaveis: readonly VariavelDaCampanha[]): string {
  const numeros = variaveisDoTemplate(corpo);
  const valores = variaveis.map((v, i) => {
    if (v.fonte !== "fixo") return `[${rotuloDaFonte(v.fonte)}]`;
    return v.valor.trim() || `{{${numeros[i] ?? i + 1}}}`;
  });
  return renderTemplate(corpo, valores);
}

/** Por que as variáveis ainda não podem ser salvas (null = podem). */
export function motivoDasVariaveis(variaveis: readonly VariavelDaCampanha[]): string | null {
  for (const [indice, variavel] of variaveis.entries()) {
    const numero = indice + 1;
    if (/[\r\n\t]/.test(variavel.valor)) return `A variável {{${numero}}} não pode ter quebra de linha.`;
    if (variavel.fonte === "fixo" && !variavel.valor.trim()) return `Escreva o texto da variável {{${numero}}}.`;
  }
  return null;
}
