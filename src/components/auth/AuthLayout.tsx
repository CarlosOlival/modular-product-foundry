import { useEffect, useState } from "react";
import { LoginForm } from "./LoginForm";
import { SignupForm } from "./SignupForm";
import { AuthShell } from "./AuthShell";
import { PalcoFlowCrm, PRODUTO_ACESSO } from "./PalcoFlowCrm";
import { usePrimeiroAcesso } from "@/hooks/usePrimeiroAcesso";

/**
 * Tela de /auth no DS SUBIDO: a mesma do My Dashboard, adaptada ao CRM.
 * Formulário à esquerda (marca, eyebrow, título, abas Entrar / Criar conta) e,
 * em telas largas, o palco navy animado à direita.
 *
 * Instância nova (nenhum cadastro ainda): abre direto em "Criar administrador",
 * porque o primeiro cadastro é quem vira administrador da plataforma. É o caso de
 * todo projeto recém-remixado, que antes caía num "Entrar" sem conta nenhuma.
 * Depois disso, o cadastro é só por convite: a aba "Criar conta" aparece apenas
 * com o link do convite (?cadastro=1). Sem ele, a tela é só o login (P1-2 da
 * conferência de 29/10: qualquer visitante via "Criar conta").
 */
export function AuthLayout() {
  const { primeiroAcesso, carregando } = usePrimeiroAcesso();
  const [isActive, setIsActive] = useState(false);
  const [temConvite] = useState(() => new URLSearchParams(window.location.search).has("cadastro"));
  const mostrarCadastro = primeiroAcesso || temConvite;

  // Só empurra para o cadastro quando a resposta chega; enquanto isso mostra o
  // login, que é o caso normal.
  useEffect(() => {
    // ?cadastro=1 é o link do convite: abre direto em "Criar conta".
    if (mostrarCadastro) setIsActive(true);
  }, [mostrarCadastro]);

  const mode = isActive && mostrarCadastro ? "register" : "login";
  const eyebrow = mode === "login" ? "Entrar" : primeiroAcesso ? "Primeiro acesso" : "Criar conta";
  const title =
    mode === "login"
      ? "Entre no seu CRM."
      : primeiroAcesso
        ? "Configure a sua instalação."
        : "Crie sua conta.";
  const lead =
    mode === "login"
      ? "Contatos, negócios e conversas da sua equipe, no mesmo lugar."
      : primeiroAcesso
        ? "Esta instância ainda não tem administrador. A conta criada aqui vai configurar a empresa."
        : "O cadastro é por convite. Use o e-mail que o administrador convidou.";
  const rotuloCadastro = primeiroAcesso ? "Criar administrador" : "Criar conta";

  return (
    <AuthShell
      produto={PRODUTO_ACESSO}
      palco={<PalcoFlowCrm />}
      eyebrow={eyebrow}
      title={title}
      lead={lead}
      trocaKey={mode}
      testId={carregando ? "auth-carregando" : primeiroAcesso ? "auth-primeiro-acesso" : "auth-login"}
    >
      {mostrarCadastro && (
        <div
          className="lsf-seg lsf-in"
          style={{ "--i": 4 } as React.CSSProperties}
          data-mode={mode}
          role="tablist"
          aria-label="Entrar ou criar conta"
        >
          <span className="lsf-seg-thumb" aria-hidden="true" />
          <button type="button" role="tab" aria-selected={mode === "login"} onClick={() => setIsActive(false)}>
            Entrar
          </button>
          <button type="button" role="tab" aria-selected={mode === "register"} onClick={() => setIsActive(true)}>
            {rotuloCadastro}
          </button>
        </div>
      )}

      <div className="lsf-in" style={{ "--i": 5 } as React.CSSProperties}>
        {mode === "login" ? <LoginForm /> : <SignupForm primeiroAcesso={primeiroAcesso} />}
      </div>
    </AuthShell>
  );
}
