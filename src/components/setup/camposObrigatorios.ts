/**
 * O que falta para avançar em cada etapa do assistente. O botão "Avançar" fica
 * desabilitado enquanto a lista não estiver vazia, e a própria lista aparece no
 * rodapé: a pessoa vê o que preencher em vez de adivinhar.
 */

export const LIMITE_DESCRICAO = 300;
export const LIMITE_PROBLEMA = 200;
export const LIMITE_PUBLICO = 200;

export interface FormEmpresa {
  name: string;
  business_sector: string;
  business_description: string;
  main_problem_solved: string;
}

export function faltandoEmpresa(form: FormEmpresa): string[] {
  const faltando: string[] = [];
  if (!form.name.trim()) faltando.push("nome da empresa");
  if (!form.business_sector) faltando.push("setor de atuação");
  if (!form.business_description.trim()) faltando.push("o que a empresa vende e para quem");
  else if (form.business_description.length > LIMITE_DESCRICAO) faltando.push(`o que a empresa vende em até ${LIMITE_DESCRICAO} caracteres`);
  if (!form.main_problem_solved.trim()) faltando.push("o problema que você resolve");
  else if (form.main_problem_solved.length > LIMITE_PROBLEMA) faltando.push(`o problema que você resolve em até ${LIMITE_PROBLEMA} caracteres`);
  return faltando;
}

export interface FormPublico {
  target_audience: string;
  brand_tone: string;
}

export function faltandoPublico(form: FormPublico): string[] {
  const faltando: string[] = [];
  if (!form.target_audience.trim()) faltando.push("para quem você vende");
  else if (form.target_audience.length > LIMITE_PUBLICO) faltando.push(`para quem você vende em até ${LIMITE_PUBLICO} caracteres`);
  if (!form.brand_tone) faltando.push("como sua empresa se comunica");
  return faltando;
}

/** "Para avançar, preencha: a, b e c." */
export function avisoDoQueFalta(faltando: string[]): string | null {
  if (faltando.length === 0) return null;
  const lista = faltando.length === 1
    ? faltando[0]
    : `${faltando.slice(0, -1).join(", ")} e ${faltando[faltando.length - 1]}`;
  return `Para avançar, preencha: ${lista}.`;
}
