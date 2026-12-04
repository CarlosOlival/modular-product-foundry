import type { HTMLAttributes } from "react";

/**
 * Chip de estado no padrão do DS: pill canônica (11px, peso 500, sem caps lock)
 * em tons de navy. Semáforo (verde/âmbar/vermelho) em chip é proibido; a
 * diferença entre estados vem da intensidade:
 *  - forte:  concluído, ganho, ativo, aprovado
 *  - suave:  em andamento, pendente
 *  - neutro: rascunho, encerrado, perdido, inativo
 *  - alerta: só erro real (recusado, SLA estourado), contorno coral
 * As cores vêm de tokens (`index.css`, `.via-status--*`) e adaptam no dark mode.
 */
export type TomStatus = "forte" | "suave" | "neutro" | "alerta";

interface StatusPillProps extends HTMLAttributes<HTMLSpanElement> {
  tom: TomStatus;
}

export function StatusPill({ tom, className, children, ...props }: StatusPillProps) {
  return (
    // Sem cn(): o tailwind-merge lê "via-*" como cor de gradiente e descarta
    // "via-pill" quando vem junto de "via-status--*".
    <span className={["via-pill", `via-status--${tom}`, className].filter(Boolean).join(" ")} data-tom={tom} {...props}>
      {children}
    </span>
  );
}
