import { Link } from "react-router-dom";
import { BookOpen } from "lucide-react";

/**
 * Atalho "Como configurar" de uma tela para o guia da Central de ajuda
 * (revisão de lançamento, P2-8: nenhuma tela de configuração levava ao guia).
 */
export function LinkGuia({ guia, rotulo = "Como configurar" }: { guia: string; rotulo?: string }) {
  return (
    <Link
      to={`/help?guia=${guia}`}
      className="inline-flex items-center gap-1 text-xs font-medium text-via-blue dark:text-[color:var(--via-text-primary)] hover:underline"
      data-testid={`link-guia-${guia}`}
    >
      <BookOpen className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />
      {rotulo}
    </Link>
  );
}
