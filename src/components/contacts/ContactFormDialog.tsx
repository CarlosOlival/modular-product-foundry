import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { CamposPersonalizadosInputs } from "@/components/camposPersonalizados/CamposPersonalizadosInputs";
import { useCamposDoFormulario } from "@/hooks/useCustomFields";
import { useCompanies } from "@/hooks/useCompanies";
import { useAuth } from "@/hooks/useAuth";
import { useOrgMembers } from "@/hooks/useOrgMembers";
import {
  CONTACT_STATUS_LABEL, useCheckDuplicateContact, useCreateContact, useUpdateContact,
  type Contact, type ContactStatus,
} from "@/hooks/useContacts";

const STATUSES = Object.keys(CONTACT_STATUS_LABEL) as ContactStatus[];
const NO_COMPANY = "__none__";
const NO_OWNER = "__no_owner__";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Quando presente, o diálogo edita em vez de criar. */
  contact?: Contact | null;
}

export function ContactFormDialog({ open, onOpenChange, contact }: Props) {
  const isEdit = !!contact;
  const { data: companies } = useCompanies();
  const { data: members } = useOrgMembers();
  const { carteiraRestrita } = useAuth();
  const createContact = useCreateContact();
  const updateContact = useUpdateContact();
  const checkDuplicate = useCheckDuplicateContact();
  const camposExtras = useCamposDoFormulario("contact", contact?.custom_fields, open);

  // Duplicata encontrada na primeira tentativa de criar: o submit vira
  // "Criar mesmo assim" e o alerta mostra quem já existe.
  const [duplicate, setDuplicate] = useState<Contact | null>(null);

  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    whatsapp_phone: "",
    title: "",
    status: "lead" as ContactStatus,
    company_id: NO_COMPANY,
    source: "",
    owner_id: NO_OWNER,
  });

  // Recarrega o formulário sempre que o diálogo abre, para não vazar o estado da edição anterior.
  useEffect(() => {
    if (!open) return;
    setDuplicate(null);
    setForm({
      first_name: contact?.first_name ?? "",
      last_name: contact?.last_name ?? "",
      email: contact?.email ?? "",
      phone: contact?.phone ?? "",
      whatsapp_phone: contact?.whatsapp_phone ?? "",
      title: contact?.title ?? "",
      status: contact?.status ?? "lead",
      company_id: contact?.company_id ?? NO_COMPANY,
      source: contact?.source ?? "",
      owner_id: contact?.owner_id ?? NO_OWNER,
    });
  }, [open, contact]);

  const isSaving = createContact.isPending || updateContact.isPending || checkDuplicate.isPending;

  /** Mudou email/telefone/WhatsApp depois do alerta? A checagem vale de novo. */
  const setIdentityField = (field: "email" | "phone" | "whatsapp_phone", value: string) => {
    setDuplicate(null);
    setForm((f) => ({ ...f, [field]: value }));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!form.first_name.trim() && !form.email.trim() && !form.whatsapp_phone.trim()) {
      toast.error("Informe ao menos o nome, o email ou o WhatsApp do contato.");
      return;
    }

    const motivoDosCampos = camposExtras.motivo();
    if (motivoDosCampos) {
      toast.error(motivoDosCampos);
      return;
    }

    const payload = {
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim() || null,
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      whatsapp_phone: form.whatsapp_phone.trim() || null,
      title: form.title.trim() || null,
      status: form.status,
      company_id: form.company_id === NO_COMPANY ? null : form.company_id,
      source: form.source.trim() || null,
      // Vendedor não escolhe responsável: o banco põe o contato novo na carteira dele.
      ...(carteiraRestrita ? {} : { owner_id: form.owner_id === NO_OWNER ? null : form.owner_id }),
    };

    try {
      if (isEdit && contact) {
        await updateContact.mutateAsync({ id: contact.id, ...payload });
        // Campos personalizados: só o que mudou, mesclado no banco.
        await camposExtras.gravarNoRegistro(contact.id);
        toast.success("Contato atualizado.");
      } else {
        // Antes de criar, procura duplicata por email/telefone/WhatsApp. A
        // checagem é best-effort: se falhar, cria normalmente — bloquear a
        // criação por causa de uma consulta auxiliar seria pior que a duplicata.
        if (!duplicate) {
          const existente = await checkDuplicate
            .mutateAsync({
              email: payload.email,
              phone: payload.phone,
              whatsapp_phone: payload.whatsapp_phone,
            })
            .catch(() => null);
          if (existente) {
            setDuplicate(existente);
            return;
          }
        }
        const campos = camposExtras.paraNovoRegistro();
        await createContact.mutateAsync(campos ? { ...payload, custom_fields: campos } : payload);
        toast.success("Contato criado.");
      }
      onOpenChange(false);
    } catch (error) {
      toast.error(
        mensagemDeErro(error, "salvar o contato"),
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg" data-testid="contact-dialog">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>{isEdit ? "Editar contato" : "Novo contato"}</DialogTitle>
            <DialogDescription>
              Nome, email ou WhatsApp: ao menos um é necessário para identificar o contato.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="first_name">Nome</Label>
              <Input
                id="first_name"
                value={form.first_name}
                onChange={(e) => setForm({ ...form, first_name: e.target.value })}
                autoFocus
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="last_name">Sobrenome</Label>
              <Input
                id="last_name"
                value={form.last_name}
                onChange={(e) => setForm({ ...form, last_name: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={form.email}
                onChange={(e) => setIdentityField("email", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Telefone</Label>
              <Input
                id="phone"
                value={form.phone}
                onChange={(e) => setIdentityField("phone", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="whatsapp_phone">WhatsApp</Label>
              <Input
                id="whatsapp_phone"
                placeholder="5511999999999"
                value={form.whatsapp_phone}
                onChange={(e) => setIdentityField("whatsapp_phone", e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="title">Cargo</Label>
              <Input
                id="title"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="status">Status</Label>
              <Select
                value={form.status}
                onValueChange={(value) => setForm({ ...form, status: value as ContactStatus })}
              >
                <SelectTrigger id="status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUSES.map((status) => (
                    <SelectItem key={status} value={status}>
                      {CONTACT_STATUS_LABEL[status]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="company">Empresa</Label>
              <Select
                value={form.company_id}
                onValueChange={(value) => setForm({ ...form, company_id: value })}
              >
                <SelectTrigger id="company" data-testid="contact-company-select">
                  <SelectValue placeholder="Sem empresa" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_COMPANY}>Sem empresa</SelectItem>
                  {(companies ?? []).map((company) => (
                    <SelectItem key={company.id} value={company.id}>
                      {company.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {!carteiraRestrita && (
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="contact-owner">Responsável</Label>
                <Select value={form.owner_id} onValueChange={(value) => setForm({ ...form, owner_id: value })}>
                  <SelectTrigger id="contact-owner">
                    <SelectValue placeholder="Sem responsável" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_OWNER}>Sem responsável</SelectItem>
                    {(members ?? []).map((member) => (
                      <SelectItem key={member.id} value={member.id}>{member.full_name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="source">Origem</Label>
              <Input
                id="source"
                placeholder="Indicação, site, campanha…"
                value={form.source}
                onChange={(e) => setForm({ ...form, source: e.target.value })}
              />
            </div>
          </div>

          <div className="pb-4">
            <CamposPersonalizadosInputs
              definicoes={camposExtras.definicoes}
              valores={camposExtras.valores}
              onChange={camposExtras.definir}
            />
          </div>

          {duplicate && (
            <div
              className="mb-4 flex items-start gap-2 rounded-lg border p-3 text-sm"
              style={{ borderColor: "var(--via-border)", color: "var(--via-text-body)" }}
              data-testid="contact-duplicate-alert"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-via-coral" strokeWidth={1.5} aria-hidden />
              <p>
                Já existe um contato com este email ou telefone:{" "}
                <span className="font-medium" style={{ color: "var(--via-text-primary)" }}>
                  {[duplicate.first_name, duplicate.last_name].filter(Boolean).join(" ") || duplicate.email}
                </span>
                {duplicate.email ? ` (${duplicate.email})` : ""}. Confira antes de criar uma duplicata
                ou use "Verificar duplicatas" em Contatos para mesclar.
              </p>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSaving} data-testid="contact-submit">
              {isSaving ? "Salvando…" : isEdit ? "Salvar" : duplicate ? "Criar mesmo assim" : "Criar contato"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
