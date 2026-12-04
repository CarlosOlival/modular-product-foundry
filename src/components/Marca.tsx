import { MARCA } from "@/config/marca";
import { cn } from "@/lib/utils";

type Fundo = "claro" | "escuro";

type SimboloProps = {
  className?: string;
};

/**
 * Símbolo neutro (placeholder): funil em três barras, branco sobre navy.
 * O mesmo desenho está em public/favicon.svg. Some quando `MARCA.logo` existir.
 */
export function MarcaSimbolo({ className }: SimboloProps) {
  return (
    <svg viewBox="0 0 512 512" className={cn("h-8 w-8 shrink-0", className)} aria-hidden="true" focusable="false">
      <rect width="512" height="512" rx="112" fill="#0A1F3B" />
      <rect x="136" y="164" width="240" height="44" rx="22" fill="#FFFFFF" />
      <rect x="176" y="234" width="160" height="44" rx="22" fill="#FFFFFF" />
      <rect x="216" y="304" width="80" height="44" rx="22" fill="#FFFFFF" />
    </svg>
  );
}

type MarcaProps = {
  /** Fundo onde a marca aparece: decide qual arquivo de logo usar e a cor do nome. */
  fundo: Fundo;
  /** Só o símbolo, sem o nome (sidebar recolhida). */
  compacta?: boolean;
  className?: string;
};

/** Marca do produto (nome e logo vêm de `config/marca.ts`). */
export function Marca({ fundo, compacta = false, className }: MarcaProps) {
  const arquivo = fundo === "escuro" ? MARCA.logo.escura : MARCA.logo.clara;

  if (arquivo && !compacta) {
    return <img src={arquivo} alt={MARCA.nome} className={cn("h-8 w-auto", className)} />;
  }

  return (
    <span className={cn("flex min-w-0 items-center gap-2", className)}>
      <MarcaSimbolo />
      {compacta ? (
        <span className="sr-only">{MARCA.nome}</span>
      ) : (
        <span
          className="truncate text-sm font-medium"
          style={{ letterSpacing: "-0.01em", color: fundo === "escuro" ? "var(--via-white)" : "var(--via-text-primary)" }}
        >
          {MARCA.nome}
        </span>
      )}
    </span>
  );
}
