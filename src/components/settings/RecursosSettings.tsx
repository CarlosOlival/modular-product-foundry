import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useSetupWizard } from "@/contexts/SetupWizardContext";
import { useAlternarModulo, useModulos } from "@/hooks/useModulos";
import { MODULOS, NUCLEO_SEMPRE_LIGADO, nomeDoModulo, type Modulo, type ModuloKey } from "@/lib/modulos";

/**
 * Configurações > Recursos (revisão de lançamento, P1-6): a mesma lista da
 * etapa "O que você quer usar?", com interruptor por módulo. Ligar abre o
 * mini-onboarding do módulo (a etapa do assistente, sozinha); desligar pede
 * confirmação e explica que nada é apagado.
 */
export default function RecursosSettings() {
  const { modulos, carregando } = useModulos();
  const alternar = useAlternarModulo();
  const { abrirEtapa } = useSetupWizard();
  const [desligando, setDesligando] = useState<Modulo | null>(null);

  const ligar = async (m: Modulo) => {
    try {
      await alternar.mutateAsync({ key: m.key, ligado: true });
      if (m.etapa) {
        abrirEtapa(m.etapa);
      } else {
        toast.success(`${m.nome} ligado.`);
      }
    } catch (e) {
      toast.error(mensagemDeErro(e, "ligar o recurso"));
    }
  };

  const desligar = async (m: Modulo) => {
    try {
      await alternar.mutateAsync({ key: m.key, ligado: false });
      toast.success(`${m.nome} desligado. Nada foi apagado.`);
    } catch (e) {
      toast.error(mensagemDeErro(e, "desligar o recurso"));
    } finally {
      setDesligando(null);
    }
  };

  const dependentes = (key: ModuloKey) => MODULOS.filter((m) => m.dependeDe === key && modulos[m.key]).map((m) => m.nome);

  return (
    <div className="space-y-4" data-testid="settings-recursos">
      <p className="text-sm" style={{ color: "var(--via-text-body)" }}>
        É só ligar ou desligar: não é compra. O que estiver desligado some do menu, do assistente e do status da conta.
        Desligar não apaga configuração nem dado; ligar de volta mostra tudo como estava.
      </p>

      <div className="rounded-md border p-3" style={{ borderColor: "var(--via-border)" }}>
        <p className="text-xs font-medium" style={{ color: "var(--via-text-primary)" }}>Sempre ligado</p>
        <p className="mt-1 text-xs" style={{ color: "var(--via-text-muted)" }}>{NUCLEO_SEMPRE_LIGADO.join(" · ")}</p>
      </div>

      <ul className="grid gap-2 lg:grid-cols-2" aria-label="Recursos opcionais">
        {MODULOS.map((m) => {
          const ligado = modulos[m.key];
          const paiDesligado = !!m.dependeDe && !modulos[m.dependeDe];
          return (
            <li key={m.key} className="via-card flex items-start justify-between gap-3 p-3" data-testid={`recurso-${m.key}`}>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>{m.nome}</span>
                  {m.custoTerceiros && <Badge variant="outline" className="text-[10px] font-normal">custo de terceiros</Badge>}
                </div>
                <p className="text-xs" style={{ color: "var(--via-text-body)" }}>{m.paraQue}</p>
                <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>
                  Exige: {m.exige}
                  {m.dependeDe ? ` · Depende de ${nomeDoModulo(m.dependeDe)}` : ""}
                </p>
                {!ligado && <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>Desligado: {m.desligado}</p>}
              </div>
              <Switch
                checked={ligado}
                disabled={carregando || alternar.isPending || (paiDesligado && !ligado)}
                onCheckedChange={(v) => (v ? ligar(m) : setDesligando(m))}
                aria-label={m.nome}
              />
            </li>
          );
        })}
      </ul>

      <AlertDialog open={!!desligando} onOpenChange={(v) => !v && setDesligando(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desligar {desligando?.nome}?</AlertDialogTitle>
            <AlertDialogDescription>
              {desligando?.desligado} Nada é apagado: configurações e dados continuam guardados, e ligar de volta mostra tudo como estava.
              {desligando && dependentes(desligando.key).length > 0
                ? ` Também desliga: ${dependentes(desligando.key).join(", ")}.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Manter ligado</AlertDialogCancel>
            <AlertDialogAction onClick={() => desligando && desligar(desligando)}>Desligar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
