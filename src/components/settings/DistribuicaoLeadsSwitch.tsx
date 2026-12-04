import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { useOrganization, useUpdateOrganization } from "@/hooks/useSetup";

/**
 * Distribuição dos leads que chegam sozinhos (WhatsApp, formulário, webhook,
 * IA). Desligado (manual), o lead fica sem responsável até o admin ou o
 * gerente atribuir; ligado, o banco entrega ao vendedor ativo que recebeu lead
 * há mais tempo (trigger definir_dono_do_contato).
 *
 * Vendedor vê só os leads de que é responsável, então lead sem responsável
 * fica fora da tela de todos os vendedores.
 */
export function DistribuicaoLeadsSwitch() {
  const { data: org } = useOrganization();
  const salvar = useUpdateOrganization();
  const rodizio = org?.distribuicao_leads === "rodizio";

  const alternar = async (valor: boolean) => {
    try {
      await salvar.mutateAsync({ distribuicao_leads: valor ? "rodizio" : "manual" });
      toast.success(
        valor
          ? "Leads novos passam a ser distribuídos em rodízio entre os vendedores."
          : "Leads novos chegam sem responsável, para você distribuir.",
      );
    } catch (e) {
      toast.error(mensagemDeErro(e, "salvar a distribuição de leads"));
    }
  };

  return (
    <div className="via-card flex items-start justify-between gap-3 p-4">
      <div>
        <p className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>
          Distribuir leads em rodízio
        </p>
        <p className="mt-0.5 max-w-xl text-xs" style={{ color: "var(--via-text-muted)" }}>
          Cada vendedor vê só os leads de que é responsável. Ligado, todo lead que chega pelo
          WhatsApp, formulário ou outra solução vai para o vendedor ativo que recebeu lead há mais
          tempo. Desligado, o lead chega sem responsável e você ou o gerente escolhe quem atende,
          no cadastro do contato.
        </p>
      </div>
      <Switch
        aria-label="Distribuir leads em rodízio"
        checked={rodizio}
        disabled={salvar.isPending || !org}
        onCheckedChange={alternar}
        data-testid="toggle-distribuicao-leads"
      />
    </div>
  );
}
