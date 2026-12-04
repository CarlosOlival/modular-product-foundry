import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { PularEtapa } from "@/components/setup/PularEtapa";
import { useOrganization, useSaveSetupStep } from "@/hooks/useSetup";
import { alternarModulo, MODULOS, modulosLigados, NUCLEO_SEMPRE_LIGADO, type Modulos } from "@/lib/modulos";
import { RodapeDaEtapa } from "@/components/setup/RodapeDaEtapa";

/**
 * Etapa "O que você quer usar?" (revisão de lançamento, P1-6).
 *
 * O núcleo vem marcado e travado. Cada módulo diz para que serve, o que exige
 * e se tem custo de terceiros. As etapas seguintes do assistente só aparecem
 * para o que ficar ligado; tudo pode ser ligado depois em Configurações >
 * Recursos, e nada é apagado ao desligar.
 */
/** Primeira etapa do assistente: não tem "Voltar". */
export function StepModulos({ onNext }: { onNext: () => void }) {
  const { data: org } = useOrganization();
  const salvar = useSaveSetupStep();
  const [modulos, setModulos] = useState<Modulos>(() => modulosLigados(org?.modulos));
  const [carregouDaOrg, setCarregouDaOrg] = useState(!!org);

  // A organização pode chegar depois do primeiro render: preenche uma vez só.
  useEffect(() => {
    if (org && !carregouDaOrg) {
      setModulos(modulosLigados(org.modulos));
      setCarregouDaOrg(true);
    }
  }, [org, carregouDaOrg]);

  const avancar = async () => {
    try {
      await salvar.mutateAsync({ step: "modulos", patch: { modulos } });
      onNext();
    } catch (e) {
      toast.error(mensagemDeErro(e, "salvar os recursos"));
    }
  };

  return (
    <div className="space-y-5" data-testid="setup-modulos">
      <div>
        <h2 className="font-display text-2xl font-medium" style={{ color: "var(--via-text-primary)" }}>
          O que você quer usar?
        </h2>
        <p className="mt-1 text-sm" style={{ color: "var(--via-text-body)" }}>
          Ligue só o que faz sentido hoje. O que ficar desligado some do menu e deixa de aparecer como pendência.
          Dá para ligar depois em Configurações &gt; Recursos, e desligar não apaga nada.
        </p>
      </div>

      <div className="rounded-md border p-3" style={{ borderColor: "var(--via-border)" }}>
        <p className="text-[0.8125rem] font-medium" style={{ color: "var(--via-text-primary)" }}>Sempre ligado, sem chave nenhuma</p>
        <p className="mt-1 text-[0.8125rem]" style={{ color: "var(--via-text-muted)" }}>{NUCLEO_SEMPRE_LIGADO.join(" · ")}</p>
      </div>

      <ul className="grid gap-2 sm:grid-cols-2" aria-label="Módulos opcionais">
        {MODULOS.map((m) => {
          const ligado = modulos[m.key];
          const paiDesligado = !!m.dependeDe && !modulos[m.dependeDe];
          return (
            <li key={m.key} className="via-card flex items-start justify-between gap-3 p-3" data-testid={`modulo-${m.key}`}>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>{m.nome}</span>
                  {m.custoTerceiros && <Badge variant="outline" className="font-normal">custo de terceiros</Badge>}
                </div>
                <p className="text-[0.8125rem]" style={{ color: "var(--via-text-body)" }}>{m.paraQue}</p>
                <p className="text-[0.8125rem]" style={{ color: "var(--via-text-muted)" }}>Exige: {m.exige}</p>
              </div>
              <Switch
                checked={ligado}
                onCheckedChange={(v) => setModulos((atual) => alternarModulo(atual, m.key, v))}
                aria-label={m.nome}
                disabled={paiDesligado && !ligado}
              />
            </li>
          );
        })}
      </ul>

      <RodapeDaEtapa>
        <div className="flex items-center justify-between gap-3">
          <PularEtapa
            step="modulos"
            impacto="Pular deixa tudo no padrão: WhatsApp com IA, e-mail, automações, formulários, importação, lead scoring e biblioteca ligados."
            onPulado={onNext}
            disabled={salvar.isPending}
          >
            <Button type="button" onClick={avancar} disabled={salvar.isPending} data-testid="setup-modulos-avancar">
              {salvar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Avançar
            </Button>
          </PularEtapa>
        </div>
      </RodapeDaEtapa>
    </div>
  );
}
