import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useState } from "react";
import { toast } from "sonner";
import { Copy, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusPill } from "@/components/StatusPill";
import { AssignedChannelsCell } from "@/components/settings/AssignedChannelsCell";
import { ConvidarDialog, linkDeCadastro, ROTULO_FUNCAO, ROTULO_PAPEL } from "@/components/settings/ConvidarDialog";
import { PularEtapa } from "@/components/setup/PularEtapa";
import { useAuth } from "@/hooks/useAuth";
import { useInvites, useRevokeInvite } from "@/hooks/useInvites";
import { useSaveSetupStep } from "@/hooks/useSetup";
import { useTeamManagement } from "@/hooks/useTeamManagement";
import { formatDateTime } from "@/lib/format";
import { BotaoVoltar, RodapeDaEtapa } from "@/components/setup/RodapeDaEtapa";

/**
 * Etapa "Equipe" (P3-5, O2): trazer quem atende junto. O convite é um link,
 * sem e-mail automático: a pessoa cria a conta com o e-mail convidado e entra
 * com o papel escolhido. Reusa o diálogo e os hooks de Configurações > Usuários.
 */
export function StepEquipe({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  const { user } = useAuth();
  const salvarEtapa = useSaveSetupStep();
  const { members, setAssignedChannels } = useTeamManagement();
  const { data: convites } = useInvites();
  const cancelarConvite = useRevokeInvite();
  const [convidarAberto, setConvidarAberto] = useState(false);
  const [emailInicial, setEmailInicial] = useState("");
  const linkCadastro = linkDeCadastro();

  const colegas = members.filter((m) => m.id !== user?.id && m.is_approved && m.is_active);
  const semConvite = members.filter((m) => !m.is_approved && m.is_active);

  const copiarLink = async () => {
    try {
      await navigator.clipboard.writeText(linkCadastro);
      toast.success("Link copiado.");
    } catch {
      toast.error("Não foi possível copiar.");
    }
  };

  const abrirConvite = (email = "") => {
    setEmailInicial(email);
    setConvidarAberto(true);
  };

  const avancar = async () => {
    try {
      await salvarEtapa.mutateAsync({ step: "equipe" });
      onNext();
    } catch (e) {
      toast.error(mensagemDeErro(e, "salvar a equipe"));
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-medium" style={{ color: "var(--via-text-primary)" }}>
          Quem atende com você?
        </h2>
        <p className="mt-1 text-sm" style={{ color: "var(--via-text-body)" }}>
          O convite não depende de e-mail: você cria o convite com o e-mail da pessoa, escolhe o que ela
          pode fazer e manda o link pelo WhatsApp. Ela cria a conta com esse e-mail e já entra com acesso.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="equipe-link">Link de cadastro</Label>
        <div className="flex flex-wrap gap-2">
          <Input id="equipe-link" readOnly className="min-w-64 flex-1 text-[0.8125rem]" value={linkCadastro} />
          <Button variant="outline" className="gap-1.5" onClick={copiarLink}>
            <Copy className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Copiar
          </Button>
          <Button className="gap-1.5" onClick={() => abrirConvite()} data-testid="setup-equipe-convidar">
            <UserPlus className="h-4 w-4" strokeWidth={1.5} aria-hidden /> Convidar pessoa
          </Button>
        </div>
        <p className="text-[0.8125rem]" style={{ color: "var(--via-text-muted)" }}>
          O link é o mesmo para todos; o que libera a entrada é o convite com o e-mail da pessoa.
        </p>
      </div>

      {(convites ?? []).length > 0 && (
        <div className="space-y-2" data-testid="setup-equipe-convites">
          <p className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Convites abertos</p>
          <ul className="divide-y rounded-lg border" style={{ borderColor: "var(--via-border)" }}>
            {(convites ?? []).map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate" style={{ color: "var(--via-text-primary)" }}>{c.email}</span>
                <span style={{ color: "var(--via-text-muted)" }}>
                  {ROTULO_PAPEL[c.role]}{c.crm_role ? ` · ${ROTULO_FUNCAO[c.crm_role]}` : ""} · vale até {formatDateTime(c.expires_at)}
                </span>
                <Button size="sm" variant="outline" onClick={() => cancelarConvite.mutate(c.id)} disabled={cancelarConvite.isPending}
                  aria-label={`Cancelar convite de ${c.email}`}>
                  Cancelar
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {semConvite.length > 0 && (
        <div className="space-y-2" data-testid="setup-equipe-sem-convite">
          <p className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Criaram conta sem convite</p>
          <p className="text-[0.8125rem]" style={{ color: "var(--via-text-muted)" }}>
            Só entra quem tem convite. Convidar o e-mail libera a pessoa no próximo login.
          </p>
          <ul className="divide-y rounded-lg border" style={{ borderColor: "var(--via-border)" }}>
            {semConvite.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate" style={{ color: "var(--via-text-primary)" }}>{m.full_name || m.email}</span>
                <StatusPill tom="suave">Sem convite</StatusPill>
                <Button size="sm" onClick={() => abrirConvite(m.email ?? "")} aria-label={`Convidar ${m.email ?? m.full_name}`}>Convidar</Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {colegas.length > 0 && (
        <div className="space-y-2" data-testid="setup-equipe-membros">
          <p className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Quem já está dentro e os canais que atende</p>
          <ul className="divide-y rounded-lg border" style={{ borderColor: "var(--via-border)" }}>
            {colegas.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate" style={{ color: "var(--via-text-primary)" }}>
                  {m.full_name}
                  {m.role ? <span style={{ color: "var(--via-text-muted)" }}> · {ROTULO_PAPEL[m.role]}</span> : null}
                </span>
                <AssignedChannelsCell
                  channels={m.assigned_channels ?? []}
                  onSave={(channels) => setAssignedChannels.mutate({ userId: m.id, channels })}
                />
              </li>
            ))}
          </ul>
        </div>
      )}

      <RodapeDaEtapa>
        <div className="flex flex-wrap items-end justify-between gap-3 pt-2">
          <BotaoVoltar onClick={onBack} disabled={salvarEtapa.isPending} />
          <PularEtapa
            step="equipe"
            impacto="Você pode convidar a equipe depois em Configurações > Usuários. Até lá, só você atende."
            onPulado={onNext}
            disabled={salvarEtapa.isPending}
          >
            <Button onClick={avancar} disabled={salvarEtapa.isPending} data-testid="setup-equipe-next">
              {salvarEtapa.isPending ? "Salvando…" : "Continuar"}
            </Button>
          </PularEtapa>
        </div>
      </RodapeDaEtapa>

      <ConvidarDialog key={emailInicial} open={convidarAberto} onOpenChange={setConvidarAberto} emailInicial={emailInicial} />
    </div>
  );
}
