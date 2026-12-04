import { SKIPPED_PREFIX } from "@/hooks/useSetup";

/**
 * Quanto da conta está pronta, para o "Sua conta X% pronta" do assistente.
 *
 * A conta criada já conta como um passo feito (progresso dotado): a barra nasce
 * acima de zero. Etapa pulada não conta como feita, e "Pronto" não entra na
 * conta porque não pede nada.
 */
export function percentualPronto(etapas: readonly string[], passos: readonly string[]): number {
  const contaveis = etapas.filter((e) => e !== "concluido");
  const feitas = contaveis.filter((e) => passos.includes(e)).length;
  return Math.round(((feitas + 1) / (contaveis.length + 1)) * 100);
}

/** Etapas concluídas e puladas, a partir de `completed_steps`. */
export function marcasDoProgresso(passos: readonly string[]): { feitas: Set<string>; puladas: Set<string> } {
  const feitas = new Set<string>();
  const puladas = new Set<string>();
  for (const p of passos) {
    if (p.startsWith(SKIPPED_PREFIX)) puladas.add(p.slice(SKIPPED_PREFIX.length));
    else feitas.add(p);
  }
  return { feitas, puladas };
}
