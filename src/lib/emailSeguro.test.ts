import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { createElement } from "react";
import { htmlParaTexto } from "./emailSeguro";

describe("htmlParaTexto", () => {
  it("tira script, style e atributos de evento", () => {
    const html = `<p>Olá</p><script>window.__xss = 1</script><img src=x onerror="window.__xss = 2"><style>p{}</style>`;
    expect(htmlParaTexto(html)).toBe("Olá");
    expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
  });

  it("mantém quebras de parágrafo e de linha", () => {
    expect(htmlParaTexto("<p>Linha 1</p><p>Linha 2<br>Linha 3</p>")).toBe("Linha 1\nLinha 2\nLinha 3");
  });

  it("mostra o endereço dos links", () => {
    expect(htmlParaTexto(`<a href="https://exemplo.com/x">clique</a>`)).toBe("clique (https://exemplo.com/x)");
    expect(htmlParaTexto(`<a href="javascript:alert(1)">clique</a>`)).toBe("clique");
  });

  it("vazio e nulo viram texto vazio", () => {
    expect(htmlParaTexto(null)).toBe("");
    expect(htmlParaTexto("")).toBe("");
  });

  it("renderizado no React, o resultado é texto e não HTML", () => {
    const { container } = render(createElement("div", null, htmlParaTexto(`<b>oi</b><img src=x onerror="alert(1)">`)));
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("b")).toBeNull();
    expect(container.textContent).toBe("oi");
  });
});
