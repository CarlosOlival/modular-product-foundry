import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, ChevronDown, ChevronUp, ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { usePendenciasDeConfiguracao } from "@/hooks/usePendenciasDeConfiguracao";

const CHAVE_RECOLHIDO = "flowcrm.falta-configurar.recolhido";
const ID_DA_LISTA = "falta-configurar-lista";

function lerRecolhido(): boolean {
  try {
    return localStorage.getItem(CHAVE_RECOLHIDO) === "1";
  } catch {
    return false;
  }
}

function guardarRecolhido(valor: boolean) {
  try {
    localStorage.setItem(CHAVE_RECOLHIDO, valor ? "1" : "0");
  } catch {
    /* sem armazenamento local: o card só não lembra a escolha */
  }
}

/**
 * Card "Falta configurar" no topo do Dashboard (P3-5). Só para admin, enquanto
 * houver etapa pulada ou canal sem conta conectada (inclusive "Precisa
 * reconectar"). Cada linha leva à tela certa; some quando tudo estiver feito.
 * A casca decide pelo papel antes de qualquer consulta: membro não paga as queries.
 */
export function FaltaConfigurar() {
  const { role } = useAuth();
  if (role !== "admin") return null;
  return <CardFaltaConfigurar />;
}

function CardFaltaConfigurar() {
  const { carregando, itens } = usePendenciasDeConfiguracao();
  const [recolhido, setRecolhido] = useState(lerRecolhido);
  if (carregando || itens.length === 0) return null;

  const alternar = () => {
    guardarRecolhido(!recolhido);
    setRecolhido(!recolhido);
  };

  return (
    <section className="via-card p-4" data-testid="falta-configurar" aria-labelledby="falta-configurar-titulo">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="falta-configurar-titulo" className="flex items-center gap-2 text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>
          <ListChecks className="h-4 w-4" strokeWidth={1.5} aria-hidden />
          Falta configurar
          <span className="via-pill via-status--suave">{itens.length}</span>
        </h2>
        <Button variant="ghost" size="sm" className="gap-1" onClick={alternar} aria-expanded={!recolhido} aria-controls={ID_DA_LISTA}
          data-testid="falta-configurar-alternar">
          {recolhido ? <ChevronDown className="h-4 w-4" strokeWidth={1.5} aria-hidden /> : <ChevronUp className="h-4 w-4" strokeWidth={1.5} aria-hidden />}
          {recolhido ? "Mostrar" : "Recolher"}
        </Button>
      </div>
      <ul id={ID_DA_LISTA} hidden={recolhido} className="mt-3 divide-y" style={{ borderColor: "var(--via-border)" }}>
        {itens.map((item) => (
          <li key={item.chave} className="flex flex-wrap items-center justify-between gap-2 py-2" data-testid={`falta-configurar-${item.chave}`}>
            <div className="min-w-0">
              <p className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>{item.rotulo}</p>
              <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>{item.detalhe}</p>
            </div>
            <Button asChild variant="outline" size="sm" className="gap-1">
              <Link to={item.to} aria-label={`Resolver: ${item.rotulo}`}>
                Resolver <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden />
              </Link>
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
