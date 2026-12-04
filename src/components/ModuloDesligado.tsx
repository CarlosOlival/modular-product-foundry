import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { PowerOff } from "lucide-react";
import { AppShell, grupoDaRota } from "@/components/AppShell";
import { PageSkeleton } from "@/components/PageSkeleton";
import { PageTitle } from "@/components/layout/PageTitle";
import { EmptyState } from "@/components/patterns/Estados";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useModulos } from "@/hooks/useModulos";
import { MODULOS, nomeDoModulo, type ModuloKey } from "@/lib/modulos";

/**
 * Rota de um módulo desligado: em vez da tela, o aviso com o caminho para ligar
 * (admin) ou o pedido ao administrador (membro). Link salvo ou digitado não cai
 * em erro nem numa tela que pede chave.
 *
 * DS SUBIDO (auditoria de 29/10, A2): dentro da moldura, com o cabeçalho de
 * página de sempre (eyebrow do grupo, título sem ícone, descrição) e o estado
 * vazio com uma ação, como a Gestão de RH faz no mesmo caso.
 */
export function SoComModulo({ modulo, children }: { modulo: ModuloKey; children: ReactNode }) {
  const { ligado, carregando } = useModulos();
  const { isAdmin } = useAuth();
  const { pathname } = useLocation();
  // Enquanto a organização carrega, nem a página nem o aviso: senão a tela
  // monta, dispara as consultas e é trocada pelo aviso logo depois.
  if (carregando) return <PageSkeleton />;
  if (ligado(modulo)) return <>{children}</>;

  const detalhe = MODULOS.find((m) => m.key === modulo);
  return (
    <AppShell>
      <div data-testid="modulo-desligado">
        <PageTitle
          eyebrow={grupoDaRota(pathname)}
          title="Este recurso está desligado"
          description={
            isAdmin
              ? "Ligue em Configurações › Recursos e a tela volta com tudo que já estava guardado."
              : "Peça ao administrador da empresa para ligar em Configurações › Recursos."
          }
        />
        <EmptyState
          icon={PowerOff}
          titulo={nomeDoModulo(modulo)}
          descricao={detalhe?.paraQue}
          acao={
            isAdmin ? (
              <Button asChild>
                <Link to="/settings/recursos">Ligar em Recursos</Link>
              </Button>
            ) : undefined
          }
        />
      </div>
    </AppShell>
  );
}
