// E-mail recebido vira texto antes de aparecer na tela.
//
// POR QUE: o corpo HTML vem de qualquer pessoa de fora (gmail-sync grava o que
// chegou na caixa conectada). Renderizar com dangerouslySetInnerHTML rodava o
// script do remetente na sessão do usuário, que tem o token no localStorage.
// O projeto não tem sanitizador como dependência, então o corpo é lido por um
// DOMParser (documento inerte: não roda script nem carrega imagem) e só o
// texto sai dele.

const BLOCOS = "p, div, br, li, tr, h1, h2, h3, h4, h5, h6, blockquote, pre, hr, table";
const MAX_LINHAS_EM_BRANCO = /\n{3,}/g;
/** Espaço, tab ou espaço não separável antes da quebra de linha. */
const ESPACO_NO_FIM_DA_LINHA = /[^\S\n]+\n/g;

/** Texto legível do HTML de um e-mail, com quebras de linha e links visíveis. */
export function htmlParaTexto(html: string | null | undefined): string {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script, style, head, noscript, template").forEach((el) => el.remove());

  doc.querySelectorAll("a[href]").forEach((a) => {
    const href = a.getAttribute("href") ?? "";
    const texto = (a.textContent ?? "").trim();
    if (/^https?:\/\//i.test(href) && href !== texto) a.append(` (${href})`);
  });
  doc.querySelectorAll(BLOCOS).forEach((el) => el.append("\n"));

  return (doc.body?.textContent ?? "")
    .replace(ESPACO_NO_FIM_DA_LINHA, "\n")
    .replace(MAX_LINHAS_EM_BRANCO, "\n\n")
    .trim();
}
