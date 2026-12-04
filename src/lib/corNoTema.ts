import { useTheme } from "next-themes";

/**
 * Cores gravadas pelo usuário (etapas do funil) são hex fixos, pensados para o
 * fundo claro. No tema escuro, as muito escuras (o navy padrão) somem no fundo.
 * A regra: abaixo deste brilho, a cor é clareada misturando com branco.
 */
const BRILHO_MINIMO_NO_ESCURO = 0.12;
const MISTURA_COM_BRANCO = 0.55;

function canais(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Luminância relativa (WCAG), de 0 (preto) a 1 (branco). */
export function brilho(hex: string): number | null {
  const c = canais(hex);
  if (!c) return null;
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** A mesma cor, legível sobre o fundo escuro. Cor inválida volta como veio. */
export function corLegivelNoEscuro(hex: string): string {
  const c = canais(hex);
  const b = brilho(hex);
  if (!c || b === null || b >= BRILHO_MINIMO_NO_ESCURO) return hex;
  const misturado = c.map((v) => Math.round(v + (255 - v) * MISTURA_COM_BRANCO));
  return `#${misturado.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/** Ajusta a cor da etapa ao tema atual. */
export function useCorNoTema(): (hex: string | null | undefined) => string | undefined {
  const { resolvedTheme } = useTheme();
  return (hex) => (hex && resolvedTheme === "dark" ? corLegivelNoEscuro(hex) : hex ?? undefined);
}
