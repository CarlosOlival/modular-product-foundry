/**
 * Marca do produto: o ÚNICO lugar de nome e logo na interface.
 *
 * Quem consome: `components/Marca.tsx` (sidebar e login). Os arquivos
 * estáticos que não leem TypeScript repetem o nome e precisam ser trocados
 * junto (lista em docs/IMPLANTACAO.md, seção "Marca"):
 *   index.html (title e metas), public/manifest.webmanifest,
 *   public/favicon.svg, public/favicon.ico, public/apple-touch-icon.png,
 *   public/pwa-*.png, public/pwa-icon.svg.
 *
 * Enquanto a logo do produto não chega, `logo` fica vazio e o componente
 * desenha o símbolo neutro (funil em navy) com o nome em texto.
 */
export interface Marca {
  /** Nome exibido na sidebar, no login e no título da aba. */
  nome: string;
  /** Uma frase sobre o produto (meta description e login). */
  descricao: string;
  /**
   * Logo em arquivo (caminho em /public ou URL). `clara` é a versão para fundo
   * claro; `escura`, para fundo escuro (sidebar navy, dark mode). Nunca
   * inverter por CSS: arquivo dedicado para cada fundo (DS, seção 9).
   */
  logo: { clara: string | null; escura: string | null };
}

export const MARCA: Marca = {
  nome: "B Branding",
  descricao: "CRM com WhatsApp, e-mail e IA para a equipe comercial.",
  logo: { clara: null, escura: null },
};
