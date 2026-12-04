import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Copy, Download, MoreHorizontal, Plus, Search, Upload } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PageTitle } from "@/components/layout/PageTitle";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { ErrorState } from "@/components/ErrorState";
import { ContactsTable } from "@/components/contacts/ContactsTable";
import { ContactDrawer } from "@/components/contacts/ContactDrawer";
import { ContactFormDialog } from "@/components/contacts/ContactFormDialog";
import { ContactImportDialog } from "@/components/contacts/ContactImportDialog";
import { DuplicatesDialog } from "@/components/contacts/DuplicatesDialog";
import { TagsPanel } from "@/components/contacts/TagsPanel";
import { GroupsPanel } from "@/components/contacts/GroupsPanel";
import { CONTACT_STATUS_LABEL, useContacts, type Contact, type ContactStatus } from "@/hooks/useContacts";
import { downloadCsv, toCsv } from "@/lib/csv";

const ALL_STATUS = "__all__";
const STATUSES = Object.keys(CONTACT_STATUS_LABEL) as ContactStatus[];

export default function ContactsPage() {
  const { data: contacts, isLoading, error } = useContacts();

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<string>(ALL_STATUS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [duplicatesOpen, setDuplicatesOpen] = useState(false);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (contacts ?? []).filter((contact) => {
      if (status !== ALL_STATUS && contact.status !== status) return false;
      if (!term) return true;

      const haystack = [
        contact.first_name,
        contact.last_name,
        contact.email,
        contact.phone,
        contact.whatsapp_phone,
        contact.company?.name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(term);
    });
  }, [contacts, search, status]);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (contact: Contact) => {
    setEditing(contact);
    setFormOpen(true);
    setSelectedId(null);
  };

  const handleExport = () => {
    if (filtered.length === 0) {
      toast.error("Não há contatos para exportar com o filtro atual.");
      return;
    }
    downloadCsv(
      "contatos.csv",
      toCsv(
        ["Nome", "Sobrenome", "Email", "Telefone", "WhatsApp", "Cargo", "Empresa", "Status", "Score", "Origem", "Tags"],
        filtered.map((c) => [
          c.first_name,
          c.last_name,
          c.email,
          c.phone,
          c.whatsapp_phone,
          c.title,
          c.company?.name,
          CONTACT_STATUS_LABEL[c.status],
          c.lead_score,
          c.source,
          c.contact_tags.map((ct) => ct.tag?.name).filter(Boolean).join(", "),
        ]),
      ),
    );
    toast.success(`${filtered.length} contato(s) exportado(s).`);
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <PageTitle
          eyebrow="CRM"
          title="Contatos"
          description="Pessoas que falam com a sua empresa, de onde vieram e em que pé estão."
          actions={
            <>
              {/* M3: no celular as 3 ações secundárias vão para "Mais" e o
                  cabeçalho fica numa linha só com o botão principal. */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" className="gap-1.5 md:hidden" data-testid="contacts-mais">
                    <MoreHorizontal className="h-4 w-4" strokeWidth={1.5} />
                    Mais
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setDuplicatesOpen(true)}>
                    <Copy className="mr-2 h-4 w-4" strokeWidth={1.5} />
                    Verificar duplicatas
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => setImportOpen(true)}>
                    <Upload className="mr-2 h-4 w-4" strokeWidth={1.5} />
                    Importar
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleExport}>
                    <Download className="mr-2 h-4 w-4" strokeWidth={1.5} />
                    Exportar
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button
                variant="outline"
                onClick={() => setDuplicatesOpen(true)}
                className="hidden gap-1.5 md:inline-flex"
                data-testid="contacts-check-duplicates"
              >
                <Copy className="h-4 w-4" strokeWidth={1.5} />
                Verificar duplicatas
              </Button>
              <Button variant="outline" onClick={() => setImportOpen(true)} className="hidden gap-1.5 md:inline-flex">
                <Upload className="h-4 w-4" strokeWidth={1.5} />
                Importar
              </Button>
              <Button variant="outline" onClick={handleExport} className="hidden gap-1.5 md:inline-flex">
                <Download className="h-4 w-4" strokeWidth={1.5} />
                Exportar
              </Button>
              {/* Lista vazia: o estado vazio já traz o botão navy; o do topo recua. */}
              <Button
                variant={contacts?.length === 0 ? "outline" : "default"}
                onClick={openCreate}
                className="gap-1.5"
                data-testid="contact-new"
              >
                <Plus className="h-4 w-4" strokeWidth={1.5} />
                Novo contato
              </Button>
            </>
          }
        />

        {error && (
          <ErrorState
            title="Não foi possível carregar os contatos"
            error={error}
            contexto="carregar os contatos"
          />
        )}

        <Tabs defaultValue="list">
          {/* w-24 em cada aba: os três rótulos têm larguras diferentes e as abas
              ficavam desiguais; largura fixa as equaliza. */}
          <TabsList>
            <TabsTrigger value="list" className="w-24">Lista</TabsTrigger>
            <TabsTrigger value="groups" className="w-24">Grupos</TabsTrigger>
            <TabsTrigger value="tags" className="w-24">Tags</TabsTrigger>
          </TabsList>

          <TabsContent value="list" className="space-y-4 pt-4">
            <div className="flex flex-wrap gap-2">
              <div className="relative min-w-0 flex-1 basis-64">
                <Search
                  className="absolute left-2.5 top-2.5 h-4 w-4"
                  strokeWidth={1.5}
                  style={{ color: "var(--via-text-muted)" }}
                />
                <Input
                  className="pl-8"
                  data-testid="contact-search"
                  placeholder="Buscar por nome, email, telefone ou empresa"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="w-44" aria-label="Filtrar por status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_STATUS}>Todos os status</SelectItem>
                  {STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>{CONTACT_STATUS_LABEL[s]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <ContactsTable
              contacts={filtered}
              isLoading={isLoading}
              isFiltered={search.trim() !== "" || status !== ALL_STATUS}
              onSelect={setSelectedId}
              onEdit={openEdit}
              onCreate={openCreate}
            />
          </TabsContent>

          <TabsContent value="groups" className="pt-4">
            <GroupsPanel />
          </TabsContent>

          <TabsContent value="tags" className="pt-4">
            <TagsPanel />
          </TabsContent>
        </Tabs>
      </div>

      <ContactDrawer
        contactId={selectedId}
        onOpenChange={(open) => !open && setSelectedId(null)}
        onEdit={openEdit}
      />
      <ContactFormDialog open={formOpen} onOpenChange={setFormOpen} contact={editing} />
      <ContactImportDialog open={importOpen} onOpenChange={setImportOpen} />
      <DuplicatesDialog open={duplicatesOpen} onOpenChange={setDuplicatesOpen} contacts={contacts ?? []} />
    </AppShell>
  );
}
