import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

type Props = {
  /** Sidebar recolhida: só o ícone. */
  compacto?: boolean;
  className?: string;
};

/**
 * Alterna claro e escuro. O primeiro valor segue o sistema (`defaultTheme`
 * "system" no ThemeProvider de App.tsx); depois do clique a escolha fica salva
 * no navegador. O tema é gravado em `data-theme` no <html>, que é onde os
 * tokens `--via-*` do index.css trocam (DS: dark mode CSS-first).
 */
export function AlternarTema({ compacto = false, className }: Props) {
  const { resolvedTheme, setTheme } = useTheme();
  // O tema só é conhecido depois de montar (lê o navegador): evita rótulo trocado.
  const [montado, setMontado] = useState(false);
  useEffect(() => setMontado(true), []);

  const escuro = montado && resolvedTheme === "dark";
  const rotulo = escuro ? "Usar tema claro" : "Usar tema escuro";
  const Icone = escuro ? Sun : Moon;

  return (
    <button
      type="button"
      onClick={() => setTheme(escuro ? "light" : "dark")}
      aria-label={rotulo}
      title={rotulo}
      // Mesmo desenho dos itens de navegação do DS SUBIDO (40px, ícone 18px, pílula no hover).
      className={cn(
        "ds-nav-link flex w-full items-center gap-3 rounded-[var(--via-radius-md)] px-3 py-2.5 text-sm font-medium text-sidebar-foreground transition-all hover:bg-sidebar-accent",
        compacto && "justify-center px-0",
        className,
      )}
    >
      <Icone className="h-[18px] w-[18px] shrink-0 text-sidebar-icon" strokeWidth={2} aria-hidden />
      {!compacto && <span>{escuro ? "Tema claro" : "Tema escuro"}</span>}
    </button>
  );
}
