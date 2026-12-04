import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { MoreHorizontal, Pencil, Trash2, Users } from "lucide-react";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { ContactStatusBadge } from "@/components/contacts/ContactStatusBadge";
import { ContactsBulkBar } from "@/components/contacts/ContactsBulkBar";
import { alternarNaSelecao, estadoDoSelecionarTodos, selecaoVisivel, selecionarTodos } from "@/lib/selecao";
import { useDeleteContact, type Contact } from "@/hooks/useContacts";
import { useAuth } from "@/hooks/useAuth";
import { useOrgMemberNames } from "@/hooks/useOrgMembers";
import { useIsMobile } from "@/hooks/use-mobile";

function formatDate(iso: string | null) {
  if (!iso) return "-";
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

/** Editar e excluir, igual na tabela e na lista do celular. */
function AcoesDoContato({ nome, onEdit, onDelete }: { nome: string; onEdit: () => void; onDelete: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" data-testid="contact-row-actions" aria-label={`Ações para ${nome}`}>
          <MoreHorizontal className="h-4 w-4" strokeWidth={1.5} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem data-testid="contact-action-edit" onClick={onEdit}>
          <Pencil className="mr-2 h-4 w-4" strokeWidth={1.5} />
          Editar
        </DropdownMenuItem>
        <DropdownMenuItem data-testid="contact-action-delete" onClick={onDelete}>
          <Trash2 className="mr-2 h-4 w-4" strokeWidth={1.5} />
          Excluir
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface Props {
  contacts: Contact[];
  isLoading: boolean;
  /** True quando há busca/filtro ativo: muda o texto do estado vazio. */
  isFiltered: boolean;
  onSelect: (id: string) => void;
  onEdit: (contact: Contact) => void;
  onCreate: () => void;
}

export function ContactsTable({ contacts, isLoading, isFiltered, onSelect, onEdit, onCreate }: Props) {
  const deleteContact = useDeleteContact();
  const nomes = useOrgMemberNames();
  // Na carteira do vendedor todo contato é dele: a coluna não diz nada.
  const { carteiraRestrita } = useAuth();
  const [pendingDelete, setPendingDelete] = useState<Contact | null>(null);
  // Seleção para as ações em lote. Vale só o que está na lista filtrada: o
  // contato que saiu pelo filtro não é excluído nem recebe tag sem ser visto.
  const [selecao, setSelecao] = useState<ReadonlySet<string>>(new Set());
  // Auditoria DS 29/10 (M3): no celular a tabela rolava de lado e escondia tudo
  // depois do e-mail. Abaixo de 768px vira lista: nome, status e como falar.
  const celular = useIsMobile();

  const rows = useMemo(
    () =>
      contacts.map((contact) => ({
        contact,
        name:
          [contact.first_name, contact.last_name].filter(Boolean).join(" ").trim() ||
          "(sem nome)",
      })),
    [contacts],
  );

  const idsDaLista = useMemo(() => contacts.map((c) => c.id), [contacts]);
  const selecionados = selecaoVisivel(selecao, idsDaLista);
  const alternar = (id: string) => setSelecao((atual) => alternarNaSelecao(atual, id));

  const handleDelete = async () => {
    if (!pendingDelete) return;
    try {
      await deleteContact.mutateAsync(pendingDelete.id);
      toast.success("Contato excluído.");
    } catch (error) {
      toast.error(
        mensagemDeErro(error, "excluir o contato"),
      );
    } finally {
      setPendingDelete(null);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="via-card p-10 text-center">
        <Users className="mx-auto mb-3 h-7 w-7" strokeWidth={1.5} style={{ color: "var(--via-text-muted)" }} />
        {isFiltered ? (
          <>
            <p className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>
              Nenhum contato corresponde ao filtro
            </p>
            <p className="text-sm" style={{ color: "var(--via-text-muted)" }}>
              Ajuste a busca ou o status para ver outros contatos.
            </p>
          </>
        ) : (
          <>
            <p className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>
              Nenhum contato ainda
            </p>
            <p className="mb-4 text-sm" style={{ color: "var(--via-text-muted)" }}>
              Crie o primeiro contato ou importe sua base por CSV. Contatos alimentam negócios,
              conversas de WhatsApp e campanhas.
            </p>
            <Button onClick={onCreate}>Criar primeiro contato</Button>
          </>
        )}
      </div>
    );
  }

  const lista = (
    <ul className="via-card divide-y !px-0 !py-1" style={{ borderColor: "var(--via-border)" }} data-testid="contacts-list-mobile">
      {rows.map(({ contact, name }) => {
        const comoFalar = contact.phone ?? contact.whatsapp_phone ?? contact.email;
        return (
          <li
            key={contact.id}
            data-testid="contact-row"
            data-contact-name={name}
            className="flex cursor-pointer items-center gap-3 px-4 py-3"
            onClick={() => onSelect(contact.id)}
          >
            {/* A caixa fica fora do botão de abrir: controle dentro de botão some para o leitor de tela. */}
            <label className="-m-2 flex shrink-0 cursor-pointer items-center p-2" onClick={(e) => e.stopPropagation()}>
              <Checkbox
                checked={selecao.has(contact.id)}
                onCheckedChange={() => alternar(contact.id)}
                aria-label={`Selecionar ${name}`}
                data-testid="contact-select"
              />
            </label>
            <button
              type="button"
              className="min-w-0 flex-1 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={`Abrir ${name}`}
              onClick={(e) => { e.stopPropagation(); onSelect(contact.id); }}
            >
              <span className="flex items-center gap-2">
                <span className="truncate text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>{name}</span>
                <ContactStatusBadge status={contact.status} />
              </span>
              <span className="block truncate text-[13px]" style={{ color: "var(--via-text-muted)" }}>
                {[comoFalar, contact.company?.name].filter(Boolean).join(" · ") || "Sem telefone nem e-mail"}
              </span>
            </button>
            <div onClick={(e) => e.stopPropagation()}>
              <AcoesDoContato nome={name} onEdit={() => onEdit(contact)} onDelete={() => setPendingDelete(contact)} />
            </div>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      <ContactsBulkBar ids={selecionados} onLimpar={() => setSelecao(new Set())} />
      {celular ? lista : (
      <div className="via-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={estadoDoSelecionarTodos(selecao, idsDaLista)}
                  onCheckedChange={() => setSelecao((atual) => selecionarTodos(atual, idsDaLista))}
                  aria-label="Selecionar todos os contatos da lista"
                  data-testid="contact-select-all"
                />
              </TableHead>
              <TableHead>Nome</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Telefone</TableHead>
              <TableHead>Empresa</TableHead>
              <TableHead>Status</TableHead>
              {!carteiraRestrita && <TableHead>Responsável</TableHead>}
              <TableHead className="text-right">Score</TableHead>
              <TableHead>Tags</TableHead>
              <TableHead>Criado em</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ contact, name }) => (
              <TableRow
                key={contact.id}
                data-testid="contact-row"
                data-contact-name={name}
                className="cursor-pointer"
                onClick={() => onSelect(contact.id)}
              >
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <Checkbox
                    checked={selecao.has(contact.id)}
                    onCheckedChange={() => alternar(contact.id)}
                    aria-label={`Selecionar ${name}`}
                    data-testid="contact-select"
                  />
                </TableCell>
                <TableCell className="font-medium">{name}</TableCell>
                <TableCell>{contact.email ?? "-"}</TableCell>
                <TableCell className="whitespace-nowrap">{contact.phone ?? contact.whatsapp_phone ?? "-"}</TableCell>
                <TableCell>{contact.company?.name ?? "-"}</TableCell>
                <TableCell>
                  <ContactStatusBadge status={contact.status} />
                </TableCell>
                {!carteiraRestrita && (
                  <TableCell data-testid="contact-owner">
                    {contact.owner_id ? nomes.get(contact.owner_id) ?? "-" : "Sem responsável"}
                  </TableCell>
                )}
                <TableCell className="text-right tabular-nums">{contact.lead_score}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {contact.contact_tags.slice(0, 2).map(({ tag }) =>
                      tag ? (
                        <span
                          key={tag.id}
                          className="inline-flex items-center rounded-full px-1.5 py-0.5 text-xs text-white"
                          style={{ background: tag.color }}
                        >
                          {tag.name}
                        </span>
                      ) : null,
                    )}
                    {contact.contact_tags.length > 2 && (
                      <span className="text-xs" style={{ color: "var(--via-text-muted)" }}>
                        +{contact.contact_tags.length - 2}
                      </span>
                    )}
                  </div>
                </TableCell>
                <TableCell style={{ color: "var(--via-text-muted)" }}>
                  {formatDate(contact.created_at)}
                </TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <AcoesDoContato nome={name} onEdit={() => onEdit(contact)} onDelete={() => setPendingDelete(contact)} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      )}

      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir este contato?</AlertDialogTitle>
            <AlertDialogDescription>
              O contato sai da lista permanentemente. Negócios, atividades e conversas ligados a ele
              deixam de apontar para o contato, mas não são apagados. A ação fica registrada na auditoria.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction data-testid="confirm-delete" onClick={handleDelete}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
