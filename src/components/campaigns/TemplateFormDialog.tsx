import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Bold, Braces, Italic } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useCreateMessageTemplate } from "@/hooks/useMessageTemplates";
import { BotoesDoTemplateEditor } from "@/components/campaigns/BotoesDoTemplateEditor";
import { PreviaDoTemplate } from "@/components/campaigns/PreviaDoTemplate";
import {
  MAX_CORPO_DO_TEMPLATE, MAX_RODAPE_DO_TEMPLATE, botoesParaEnvio, validarBotoes, type BotaoDoTemplate,
} from "@/lib/botoesDoTemplate";
import { variaveisDoTemplate } from "@/lib/templateWhatsapp";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type Categoria = "MARKETING" | "UTILITY" | "AUTHENTICATION";

const FORM_VAZIO = { name: "", category: "UTILITY" as Categoria, language: "pt_BR", body: "", footer: "" };

const NOME_VALIDO = /^[a-z][a-z0-9_]*$/;

/** Marcadores de formatação do WhatsApp aplicados ao trecho selecionado do corpo. */
const FORMATOS = [
  { rotulo: "Negrito", marcador: "*", icone: Bold },
  { rotulo: "Itálico", marcador: "_", icone: Italic },
] as const;

export function TemplateFormDialog({ open, onOpenChange }: Props) {
  const createTemplate = useCreateMessageTemplate();

  const [form, setForm] = useState(FORM_VAZIO);
  const [examples, setExamples] = useState<Record<string, string>>({});
  const [botoes, setBotoes] = useState<BotaoDoTemplate[]>([]);
  const corpoRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) {
      setForm(FORM_VAZIO);
      setExamples({});
      setBotoes([]);
    }
  }, [open]);

  const params = variaveisDoTemplate(form.body);
  // Template de autenticação só aceita o botão de código, que a Meta monta sozinha.
  const aceitaBotoes = form.category !== "AUTHENTICATION";
  const botoesDoPedido = aceitaBotoes ? botoes : [];
  const nameValid = NOME_VALIDO.test(form.name);

  /** Troca o trecho selecionado do corpo e devolve o cursor para depois dele. */
  const trocarSelecao = (montar: (selecionado: string) => string) => {
    const campo = corpoRef.current;
    const inicio = campo?.selectionStart ?? form.body.length;
    const fim = campo?.selectionEnd ?? form.body.length;
    const novo = montar(form.body.slice(inicio, fim));
    setForm({ ...form, body: form.body.slice(0, inicio) + novo + form.body.slice(fim) });
    requestAnimationFrame(() => {
      campo?.focus();
      campo?.setSelectionRange(inicio + novo.length, inicio + novo.length);
    });
  };

  const inserirVariavel = () => {
    const proxima = params.length > 0 ? Math.max(...params.map(Number)) + 1 : 1;
    trocarSelecao(() => `{{${proxima}}}`);
  };

  const submit = async () => {
    if (!form.name.trim() || !form.body.trim()) {
      toast.error("Informe o nome e o corpo do template.");
      return;
    }
    if (!nameValid) {
      toast.error("Nome inválido. Use minúsculas, números e underscore, começando por letra.");
      return;
    }
    const missing = params.filter((p) => !examples[p]?.trim());
    if (missing.length > 0) {
      toast.error(`Informe um valor de exemplo para {{${missing[0]}}}.`);
      return;
    }
    const erroDosBotoes = validarBotoes(botoesDoPedido);
    if (erroDosBotoes) {
      toast.error(erroDosBotoes);
      return;
    }
    try {
      const created = await createTemplate.mutateAsync({
        name: form.name.trim(),
        category: form.category,
        language: form.language.trim(),
        body_text: form.body.trim(),
        footer_text: form.footer.trim() || undefined,
        example_params: params.map((p) => examples[p].trim()),
        buttons: botoesParaEnvio(botoesDoPedido),
      });
      if (created.botoesCriados < botoesDoPedido.length) {
        toast.warning(
          `Template "${created.name}" criado SEM os botões: a publicação das functions está desatualizada. Peça a um administrador para republicar e crie o template de novo.`,
        );
        onOpenChange(false);
        return;
      }
      toast.success(
        created.status === "APPROVED"
          ? `Template "${created.name}" aprovado e pronto para uso.`
          : `Template "${created.name}" enviado para revisão da Meta (pode levar até 24h).`,
      );
      onOpenChange(false);
    } catch (error) {
      toast.error(mensagemDeErro(error, "criar o template"));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl" data-testid="tpl-dialog">
        <DialogHeader>
          <DialogTitle>Novo template</DialogTitle>
          <DialogDescription>
            O WhatsApp exige um template aprovado para iniciar conversa de negócio. Use{" "}
            {"{{1}}"}, {"{{2}}"} como variáveis no corpo.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_20rem]">
          {/* px-1: a rolagem corta o que passa da borda, e o anel de foco dos campos passa. */}
          <div className="max-h-[65vh] space-y-4 overflow-y-auto px-1 py-2">
            <div className="space-y-2">
              <Label htmlFor="tpl-name">Nome</Label>
              <Input
                id="tpl-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value.toLowerCase() })}
                placeholder="confirmacao_pedido"
                autoFocus
              />
              {form.name && !nameValid && (
                <p className="text-xs" style={{ color: "var(--via-danger)" }}>
                  Use apenas minúsculas, números e underscore, começando por letra.
                </p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="tpl-category">Categoria</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v as Categoria })}>
                  <SelectTrigger id="tpl-category"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="UTILITY">Utilidade</SelectItem>
                    <SelectItem value="MARKETING">Marketing</SelectItem>
                    <SelectItem value="AUTHENTICATION">Autenticação</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="tpl-lang">Idioma</Label>
                <Input
                  id="tpl-lang"
                  value={form.language}
                  onChange={(e) => setForm({ ...form, language: e.target.value })}
                  placeholder="pt_BR"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="tpl-body">Corpo</Label>
                <div className="flex gap-1" role="toolbar" aria-label="Formatação do corpo">
                  {FORMATOS.map(({ rotulo, marcador, icone: Icone }) => (
                    <Button
                      key={rotulo}
                      type="button"
                      variant="ghost"
                      size="sm"
                      title={rotulo}
                      aria-label={rotulo}
                      // O WhatsApp só formata marcador colado no texto: espaço das pontas fica de fora.
                      onClick={() => trocarSelecao((s) => {
                        const miolo = s.trim() || "texto";
                        const [antes, depois] = s.trim() ? s.split(s.trim()) : ["", ""];
                        return `${antes}${marcador}${miolo}${marcador}${depois}`;
                      })}
                    >
                      <Icone className="h-4 w-4" strokeWidth={1.5} />
                    </Button>
                  ))}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="gap-1.5"
                    onClick={inserirVariavel}
                    data-testid="tpl-inserir-variavel"
                  >
                    <Braces className="h-4 w-4" strokeWidth={1.5} />
                    Variável
                  </Button>
                </div>
              </div>
              <Textarea
                id="tpl-body"
                ref={corpoRef}
                rows={6}
                maxLength={MAX_CORPO_DO_TEMPLATE}
                value={form.body}
                onChange={(e) => setForm({ ...form, body: e.target.value })}
                placeholder="Olá {{1}}, seu pedido em {{2}} foi confirmado."
              />
            </div>

            {params.length > 0 && (
              <div className="space-y-2">
                <Label>Valores de exemplo</Label>
                <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>
                  A Meta exige um exemplo por variável para revisar o template.
                </p>
                {params.map((p) => (
                  <div key={p} className="flex items-center gap-2">
                    <span className="w-12 shrink-0 text-xs tabular-nums" style={{ color: "var(--via-text-muted)" }}>
                      {`{{${p}}}`}
                    </span>
                    <Input
                      value={examples[p] ?? ""}
                      onChange={(e) => setExamples({ ...examples, [p]: e.target.value })}
                      placeholder={p === "1" ? "Maria" : "exemplo"}
                      aria-label={`Exemplo da variável ${p}`}
                    />
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="tpl-footer">Rodapé (opcional)</Label>
              <Input
                id="tpl-footer"
                maxLength={MAX_RODAPE_DO_TEMPLATE}
                value={form.footer}
                onChange={(e) => setForm({ ...form, footer: e.target.value })}
                placeholder="Equipe FlowCRM"
              />
            </div>

            {aceitaBotoes && <BotoesDoTemplateEditor botoes={botoes} onChange={setBotoes} />}
          </div>

          <PreviaDoTemplate
            corpo={form.body}
            exemplos={params.map((p) => examples[p] ?? "")}
            rodape={form.footer}
            botoes={botoesDoPedido}
          />
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={submit} disabled={createTemplate.isPending}>
            {createTemplate.isPending ? "Enviando…" : "Criar template"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
