import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useState } from "react";
import { toast } from "sonner";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { AppRole } from "@/types/auth";
import { useCreateInvite, type CrmRole } from "@/hooks/useInvites";

export const ROTULO_PAPEL: Record<AppRole, string> = { admin: "Administrador", member: "Membro" };
export const ROTULO_FUNCAO: Record<CrmRole, string> = { agente: "Vendedor", gerente: "Gerente", diretor: "Diretor" };
const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Link de cadastro da instalação: o mesmo para todos; o convite com o e-mail é o que libera a entrada. */
export const linkDeCadastro = () => `${window.location.origin}/auth?cadastro=1`;

/**
 * Convite de uma pessoa para a organização. Usado em Configurações > Usuários e
 * na etapa Equipe do assistente: o convite é um link, sem e-mail automático.
 */
export function ConvidarDialog({ open, onOpenChange, emailInicial }: { open: boolean; onOpenChange: (o: boolean) => void; emailInicial: string }) {
  const criar = useCreateInvite();
  const [email, setEmail] = useState(emailInicial);
  const [papel, setPapel] = useState<AppRole>("member");
  const [funcao, setFuncao] = useState<CrmRole>("agente");
  const [convidado, setConvidado] = useState<string | null>(null);
  const linkCadastro = linkDeCadastro();

  const fechar = (o: boolean) => {
    if (!o) {
      setEmail(emailInicial);
      setPapel("member");
      setFuncao("agente");
      setConvidado(null);
    }
    onOpenChange(o);
  };

  const convidar = async () => {
    try {
      await criar.mutateAsync({ email, role: papel, crmRole: funcao });
      setConvidado(email.trim().toLowerCase());
    } catch (e) {
      toast.error(mensagemDeErro(e, "criar o convite"));
    }
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(linkCadastro);
      toast.success("Link copiado.");
    } catch {
      toast.error("Não foi possível copiar.");
    }
  };

  const descricao = convidado
    ? `Envie o link abaixo para ${convidado}. A pessoa cria a conta com este e-mail, confirma o e-mail e entra com acesso. O convite vale por 7 dias.`
    : "Só entra quem tem convite. Informe o e-mail da pessoa e o que ela vai poder fazer.";

  return (
    <Dialog open={open} onOpenChange={fechar}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{convidado ? "Convite criado" : "Convidar usuário"}</DialogTitle>
          <DialogDescription>{descricao}</DialogDescription>
        </DialogHeader>
        {convidado ? (
          <div className="space-y-2">
            <Label htmlFor="convite-link">Link de cadastro</Label>
            <div className="flex gap-2">
              <Input id="convite-link" readOnly value={linkCadastro} />
              <Button variant="outline" onClick={copiar} aria-label="Copiar link de cadastro">
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="convite-email">E-mail</Label>
              <Input
                id="convite-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="pessoa@empresa.com"
                data-testid="convite-email"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="convite-papel">Permissão</Label>
                <Select value={papel} onValueChange={(v) => setPapel(v as AppRole)}>
                  <SelectTrigger id="convite-papel"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="member">{ROTULO_PAPEL.member}</SelectItem>
                    <SelectItem value="admin">{ROTULO_PAPEL.admin}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="convite-funcao">Função no CRM</Label>
                <Select value={funcao} onValueChange={(v) => setFuncao(v as CrmRole)}>
                  <SelectTrigger id="convite-funcao"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="agente">{ROTULO_FUNCAO.agente}</SelectItem>
                    <SelectItem value="gerente">{ROTULO_FUNCAO.gerente}</SelectItem>
                    <SelectItem value="diretor">{ROTULO_FUNCAO.diretor}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        )}
        <DialogFooter>
          {convidado ? (
            <Button onClick={() => fechar(false)}>Fechar</Button>
          ) : (
            <Button onClick={convidar} disabled={!EMAIL_VALIDO.test(email.trim()) || criar.isPending} data-testid="convite-criar">
              {criar.isPending ? "Criando..." : "Criar convite"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
