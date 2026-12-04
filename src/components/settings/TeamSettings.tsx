import { useState, useMemo } from "react";
import { useTeamManagement, type TeamMember } from "@/hooks/useTeamManagement";
import { FotoDePerfil } from "@/components/FotoDePerfil";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { UserPlus } from "lucide-react";
import { toast } from "sonner";
import type { AppRole } from "@/types/auth";
import { AssignedChannelsCell } from "@/components/settings/AssignedChannelsCell";
import { StatusPill } from "@/components/StatusPill";
import { useInvites, useRevokeInvite } from "@/hooks/useInvites";
import { ConvidarDialog, ROTULO_FUNCAO, ROTULO_PAPEL } from "@/components/settings/ConvidarDialog";
import { formatDateTime } from "@/lib/format";
import { herdeirosDaCarteira, podeSerRemovido } from "@/lib/equipe";
import { RemoverMembroDialog } from "@/components/settings/RemoverMembroDialog";
import { useAuth } from "@/hooks/useAuth";


const SEM_GERENTE = "__nenhum__";

export default function TeamSettings() {
  const { members, isLoading, rejectMember, changeRole, deactivateMember, reactivateMember, removeMember, setAssignedChannels, setManager } = useTeamManagement();
  const { user } = useAuth();
  const [removendo, setRemovendo] = useState<TeamMember | null>(null);
  // Quem pode liderar: gerentes e diretores aprovados e ativos.
  const lideres = members.filter((m) => m.is_approved && m.is_active && (m.crm_role === "gerente" || m.crm_role === "diretor"));
  // Gerente apontado que deixou de ser gerente ou foi desativado: continua na
  // lista, marcado, para o admin ver e trocar (a regra do banco já não vale para ele).
  const opcoesDeGerente = (m: TeamMember) => {
    const atual = m.manager_id ? members.find((l) => l.id === m.manager_id) : null;
    const lista = lideres.filter((l) => l.id !== m.id).map((l) => ({ id: l.id, rotulo: `${l.full_name}${l.crm_role ? ` · ${ROTULO_FUNCAO[l.crm_role]}` : ""}` }));
    if (atual && !lideres.some((l) => l.id === atual.id)) lista.unshift({ id: atual.id, rotulo: `${atual.full_name} (não é mais gerente)` });
    return lista;
  };
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [emailConvite, setEmailConvite] = useState("");
  const convidar = (email = "") => { setEmailConvite(email); setInviteOpen(true); };
  const { data: convites } = useInvites();
  const cancelarConvite = useRevokeInvite();

  const filtered = useMemo(() => members.filter((m) => {
    if (roleFilter !== "all" && m.role !== roleFilter) return false;
    if (statusFilter === "active" && !(m.is_approved && m.is_active)) return false;
    if (statusFilter === "inactive" && !(m.is_approved && !m.is_active)) return false;
    if (statusFilter === "pending" && m.is_approved) return false;
    return true;
  }), [members, roleFilter, statusFilter]);

  const roleColor = (r: AppRole | null) =>
    r === "admin" ? "bg-accent text-accent-foreground"
      : "bg-secondary text-secondary-foreground";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-3">
          <Select value={roleFilter} onValueChange={setRoleFilter}>
            <SelectTrigger className="w-[180px]" aria-label="Filtrar por permissão"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas permissões</SelectItem>
              <SelectItem value="admin">{ROTULO_PAPEL.admin}</SelectItem>
              <SelectItem value="member">{ROTULO_PAPEL.member}</SelectItem>
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[180px]" aria-label="Filtrar por status"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos status</SelectItem>
              <SelectItem value="active">Ativos</SelectItem>
              <SelectItem value="inactive">Inativos</SelectItem>
              <SelectItem value="pending">Pendentes</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Button onClick={() => convidar()}>
          <UserPlus className="h-4 w-4 mr-1" /> Convidar usuário
        </Button>
      </div>

      <div className="rounded-md border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Permissões</TableHead>
              <TableHead>Canais</TableHead>
              <TableHead>Gerente</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">Carregando...</TableCell></TableRow>
            ) : filtered.length === 0 ? (
              <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">Nenhum membro</TableCell></TableRow>
            ) : filtered.map((m) => (
              <TableRow key={m.id}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <FotoDePerfil valor={m.avatar_url} versao={m.updated_at} nome={m.full_name} iniciais={m.full_name.slice(0, 2).toUpperCase()} className="h-8 w-8" />
                    <span>{m.full_name}</span>
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground">{m.email}</TableCell>
                <TableCell>
                  <Select value={m.role ?? "member"} onValueChange={(v) => changeRole.mutate({ userId: m.id, newRole: v as AppRole })}>
                    <SelectTrigger className="w-[140px]" aria-label={`Permissão de ${m.full_name ?? m.email ?? "membro"}`}>
                      <Badge className={roleColor(m.role)}>{m.role ? ROTULO_PAPEL[m.role] : "Sem papel"}</Badge>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="admin">{ROTULO_PAPEL.admin}</SelectItem>
                      <SelectItem value="member">{ROTULO_PAPEL.member}</SelectItem>
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell>
                  {m.is_approved && m.is_active ? (
                    <AssignedChannelsCell
                      channels={m.assigned_channels ?? []}
                      onSave={(channels) => setAssignedChannels.mutate({ userId: m.id, channels })}
                    />
                  ) : (
                    <span className="text-sm text-muted-foreground">Nenhum</span>
                  )}
                </TableCell>
                <TableCell>
                  {m.is_approved && m.is_active ? (
                    <Select
                      value={m.manager_id ?? SEM_GERENTE}
                      onValueChange={(v) => setManager.mutate({ userId: m.id, managerId: v === SEM_GERENTE ? null : v })}
                      disabled={setManager.isPending}
                    >
                      <SelectTrigger className="w-[170px]" aria-label={`Gerente de ${m.full_name ?? m.email ?? "membro"}`} data-testid={`team-manager-${m.id}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={SEM_GERENTE}>Sem gerente</SelectItem>
                        {opcoesDeGerente(m).map((l) => (
                          <SelectItem key={l.id} value={l.id}>{l.rotulo}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <span className="text-sm text-muted-foreground">Nenhum</span>
                  )}
                </TableCell>
                <TableCell>
                  {!m.is_approved && m.is_active && <StatusPill tom="suave">Sem convite</StatusPill>}
                  {!m.is_approved && !m.is_active && <StatusPill tom="neutro">Recusado</StatusPill>}
                  {m.is_approved && m.is_active && <StatusPill tom="forte">Ativo</StatusPill>}
                  {m.is_approved && !m.is_active && <StatusPill tom="neutro">Inativo</StatusPill>}
                </TableCell>
                <TableCell className="text-right space-x-2">
                  {/* Cadastro sem convite não se aprova aqui: o acesso vem só do convite.
                      Convidar o mesmo e-mail libera no próximo login da pessoa. */}
                  {!m.is_approved && (
                    <Button size="sm" onClick={() => convidar(m.email ?? "")}>Convidar</Button>
                  )}
                  {!m.is_approved && m.is_active && (
                    <Button size="sm" variant="outline" onClick={() => rejectMember.mutate(m.id)}>Recusar</Button>
                  )}
                  {m.is_approved && m.is_active && (
                    <Button size="sm" variant="outline" onClick={() => deactivateMember.mutate(m.id)}>Desativar</Button>
                  )}
                  {m.is_approved && !m.is_active && (
                    <Button size="sm" onClick={() => reactivateMember.mutate(m.id)}>Reativar</Button>
                  )}
                  {podeSerRemovido(m, user?.id) && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-destructive"
                      onClick={() => setRemovendo(m)}
                      data-testid={`team-remover-${m.id}`}
                    >
                      Remover
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {(convites ?? []).length > 0 && (
        <div className="space-y-2" data-testid="convites-abertos">
          <h3 className="text-sm font-medium">Convites abertos</h3>
          <ul className="divide-y rounded-md border bg-card">
            {(convites ?? []).map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{c.email}</span>
                <span className="text-muted-foreground">
                  {ROTULO_PAPEL[c.role]}{c.crm_role ? ` · ${ROTULO_FUNCAO[c.crm_role]}` : ""}
                </span>
                <span className="text-muted-foreground">vale até {formatDateTime(c.expires_at)}</span>
                <Button size="sm" variant="outline" onClick={() => cancelarConvite.mutate(c.id)} disabled={cancelarConvite.isPending}>
                  Cancelar
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <RemoverMembroDialog
        key={removendo?.id ?? "fechado"}
        membro={removendo}
        herdeiros={removendo ? herdeirosDaCarteira(members, removendo.id) : []}
        isRemovendo={removeMember.isPending}
        onFechar={() => setRemovendo(null)}
        onConfirmar={(herdeiroId) =>
          removendo && removeMember.mutate(
            { userId: removendo.id, herdeiroId },
            { onSuccess: () => setRemovendo(null) },
          )}
      />

      <ConvidarDialog key={emailConvite} open={inviteOpen} onOpenChange={setInviteOpen} emailInicial={emailConvite} />
    </div>
  );
}
