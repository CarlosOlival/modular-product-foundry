import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { BUSINESS_MODEL_LABELS, SELLS_LABELS, type BusinessModel, type Sells } from "@/lib/produtos";
import { Textarea } from "@/components/ui/textarea";
import { BUSINESS_SECTORS, COMPANY_SIZES, useOrganization, useSaveSetupStep } from "@/hooks/useSetup";
import { PularEtapa } from "@/components/setup/PularEtapa";
import { avisoDoQueFalta, faltandoEmpresa } from "@/components/setup/camposObrigatorios";
import { MelhorarComIA } from "@/components/ai/MelhorarComIA";
import { BotaoVoltar, RodapeDaEtapa } from "@/components/setup/RodapeDaEtapa";

/**
 * Valor padrão da coluna `organizations.name` no banco. Não é o nome de ninguém:
 * no campo ele parecia texto de exemplo, e quem digitava por cima gravava
 * "Minha empresaAgência...". O formulário trata como vazio.
 */
const NOME_PADRAO_DA_EMPRESA = "Minha empresa";

/** Contador de caracteres que fica vermelho ao estourar o limite. */
function Contador({ atual, max }: { atual: number; max: number }) {
  return (
    <span
      className="text-[0.8125rem] tabular-nums"
      style={{ color: atual > max ? "var(--via-coral)" : "var(--via-text-muted)" }}
    >
      {atual}/{max}
    </span>
  );
}

export function StepEmpresa({ onNext, onBack }: { onNext: () => void; onBack?: () => void }) {
  const { data: org } = useOrganization();
  const salvar = useSaveSetupStep();

  const [form, setForm] = useState({
    name: "",
    business_sector: "",
    // Texto livre de "Outro" — persiste como "outro:<descrição>" no banco.
    outro_descricao: "",
    company_size: "",
    business_description: "",
    main_problem_solved: "",
    business_model: "mixed" as BusinessModel,
    sells: "both" as Sells,
  });

  // Hidrata UMA vez — ver a mesma trava em StepPublico. Um refetch da
  // organização no meio da digitação reverteria o formulário para o servidor.
  const hidratado = useRef(false);
  useEffect(() => {
    if (!org || hidratado.current) return;
    hidratado.current = true;
    const setor = org.business_sector ?? "";
    setForm({
      name: org.name === NOME_PADRAO_DA_EMPRESA ? "" : (org.name ?? ""),
      business_sector: setor.startsWith("outro") ? "outro" : setor,
      outro_descricao: setor.startsWith("outro:") ? setor.slice("outro:".length) : "",
      company_size: org.company_size ?? "",
      business_description: org.business_description ?? "",
      main_problem_solved: org.main_problem_solved ?? "",
      business_model: ((org as { business_model?: BusinessModel }).business_model ?? "mixed"),
      sells: ((org as { sells?: Sells }).sells ?? "both"),
    });
  }, [org]);

  const faltando = faltandoEmpresa(form);
  const podeAvancar = faltando.length === 0;
  const aviso = avisoDoQueFalta(faltando);

  const avancar = async () => {
    try {
      // "Outro" com descrição vira "outro:<texto>": o valor canônico continua
      // filtrável (startsWith) e a generate-system-prompt usa o setor descrito.
      const setor =
        form.business_sector === "outro" && form.outro_descricao.trim()
          ? `outro:${form.outro_descricao.trim()}`
          : form.business_sector;
      await salvar.mutateAsync({
        step: "empresa",
        patch: {
          name: form.name.trim(),
          business_sector: setor,
          company_size: form.company_size || null,
          business_description: form.business_description.trim(),
          main_problem_solved: form.main_problem_solved.trim(),
          business_model: form.business_model,
          sells: form.sells,
        },
      });
      onNext();
    } catch (error) {
      toast.error(mensagemDeErro(error, "salvar os dados da empresa"));
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-display text-2xl font-medium" style={{ color: "var(--via-text-primary)" }}>
          Sobre a sua empresa
        </h2>
        <p className="mt-1 text-sm" style={{ color: "var(--via-text-body)" }}>
          Estas respostas definem como sua IA vai se apresentar e o que vai oferecer.
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="org-name">Nome da empresa</Label>
        <Input
          id="org-name"
          data-testid="setup-org-name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          placeholder="Ex.: Clínica Sorriso"
          maxLength={120}
        />
      </div>

      <div className="space-y-2">
        <Label>Setor de atuação</Label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {BUSINESS_SECTORS.map((s) => {
            const ativo = form.business_sector === s.value;
            return (
              <button
                key={s.value}
                type="button"
                data-testid="setup-sector"
                data-sector={s.value}
                onClick={() => setForm({ ...form, business_sector: s.value })}
                className="flex items-center gap-2 rounded-lg border p-3 text-left text-sm transition-colors"
                style={{
                  borderColor: ativo ? "var(--via-text-primary)" : "var(--via-border)",
                  background: ativo ? "var(--via-surface)" : "transparent",
                  color: "var(--via-text-primary)",
                }}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      </div>

      {form.business_sector === "outro" && (
        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <Label htmlFor="org-outro">Descreva seu setor</Label>
            <MelhorarComIA
              valor={form.outro_descricao}
              onChange={(t) => setForm((f) => ({ ...f, outro_descricao: t }))}
              contexto="o setor de atuação da empresa, em poucas palavras"
              maxChars={80}
              data-testid="melhorar-setor"
            />
          </div>
          <Input
            id="org-outro"
            data-testid="setup-outro-descricao"
            value={form.outro_descricao}
            onChange={(e) => setForm({ ...form, outro_descricao: e.target.value })}
            placeholder="Ex.: pet shop, energia solar, marcenaria…"
            maxLength={80}
          />
          <p className="text-[0.8125rem]" style={{ color: "var(--via-text-muted)" }}>
            A IA usa a sua descrição para gerar o conhecimento do setor no prompt.
          </p>
        </div>
      )}

      <div className="space-y-2">
        <Label>Como você vende</Label>
        <div className="grid gap-2 sm:grid-cols-2">
          {(Object.keys(BUSINESS_MODEL_LABELS) as BusinessModel[]).map((m) => {
            const ativo = form.business_model === m;
            return (
              <button
                key={m}
                type="button"
                data-testid="setup-business-model"
                data-model={m}
                onClick={() => setForm({ ...form, business_model: m })}
                className="rounded-lg border p-3 text-left transition-colors"
                style={{ borderColor: ativo ? "var(--via-text-primary)" : "var(--via-border)", background: ativo ? "var(--via-surface)" : "transparent" }}
              >
                <span className="block text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>{BUSINESS_MODEL_LABELS[m].label}</span>
                <span className="block text-[0.8125rem]" style={{ color: "var(--via-text-muted)" }}>{BUSINESS_MODEL_LABELS[m].description}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <Label>O que você vende</Label>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(SELLS_LABELS) as Sells[]).map((v) => {
            const ativo = form.sells === v;
            return (
              <button
                key={v}
                type="button"
                data-testid="setup-sells"
                data-sells={v}
                onClick={() => setForm({ ...form, sells: v })}
                className="rounded-full border px-3 py-1.5 text-sm transition-colors"
                style={{ borderColor: ativo ? "var(--via-text-primary)" : "var(--via-border)", background: ativo ? "var(--via-surface)" : "transparent", color: "var(--via-text-primary)" }}
              >
                {SELLS_LABELS[v]}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <Label>Tamanho da equipe (opcional)</Label>
        <div className="flex flex-wrap gap-2">
          {COMPANY_SIZES.map((t) => {
            const ativo = form.company_size === t.value;
            return (
              <button
                key={t.value}
                type="button"
                data-testid="setup-company-size"
                data-size={t.value}
                onClick={() => setForm({ ...form, company_size: ativo ? "" : t.value })}
                className="rounded-full border px-3 py-1.5 text-sm transition-colors"
                style={{
                  borderColor: ativo ? "var(--via-text-primary)" : "var(--via-border)",
                  background: ativo ? "var(--via-surface)" : "transparent",
                  color: "var(--via-text-primary)",
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-baseline justify-between">
          <Label htmlFor="org-desc">O que sua empresa vende e para quem?</Label>
          <div className="flex items-baseline gap-2">
            <MelhorarComIA
              valor={form.business_description}
              onChange={(t) => setForm((f) => ({ ...f, business_description: t }))}
              contexto="o que a empresa vende e para quem"
              maxChars={300}
              data-testid="melhorar-descricao"
            />
            <Contador atual={form.business_description.length} max={300} />
          </div>
        </div>
        <Textarea
          id="org-desc"
          data-testid="setup-description"
          rows={3}
          value={form.business_description}
          onChange={(e) => setForm({ ...form, business_description: e.target.value })}
          placeholder="Ex.: Vendemos software de gestão para pequenas clínicas odontológicas."
        />
        <p className="text-[0.8125rem]" style={{ color: "var(--via-text-muted)" }}>
          Isso define como sua IA vai se apresentar e o que vai oferecer.
        </p>
      </div>

      <div className="space-y-2">
        <div className="flex items-baseline justify-between">
          <Label htmlFor="org-problem">Qual problema você resolve para seu cliente?</Label>
          <div className="flex items-baseline gap-2">
            <MelhorarComIA
              valor={form.main_problem_solved}
              onChange={(t) => setForm((f) => ({ ...f, main_problem_solved: t }))}
              contexto="o problema que a empresa resolve para o cliente"
              maxChars={200}
              data-testid="melhorar-problema"
            />
            <Contador atual={form.main_problem_solved.length} max={200} />
          </div>
        </div>
        <Textarea
          id="org-problem"
          data-testid="setup-problem"
          rows={3}
          value={form.main_problem_solved}
          onChange={(e) => setForm({ ...form, main_problem_solved: e.target.value })}
          placeholder="Ex.: O cliente passa horas pesquisando sem saber se cabe no orçamento. Resolvemos qualificando antes de mostrar opções."
        />
        <p className="text-[0.8125rem]" style={{ color: "var(--via-text-muted)" }}>
          A IA usa isso para focar nas dores certas.
        </p>
      </div>

      <RodapeDaEtapa>
        <div className="flex flex-wrap items-end justify-between gap-3">
          {onBack ? <BotaoVoltar onClick={onBack} /> : <span />}
          <PularEtapa
            step="empresa"
            impacto="Sem esse contexto, a IA responde de forma genérica. Você completa depois em Configurações > Geral e > IA."
            onPulado={onNext}
            disabled={salvar.isPending}
          >
            <Button onClick={avancar} disabled={!podeAvancar || salvar.isPending} data-testid="setup-next">
              {salvar.isPending ? "Salvando…" : "Avançar"}
            </Button>
          </PularEtapa>
        </div>
        {aviso && (
          <p role="status" className="text-right text-[0.8125rem]" style={{ color: "var(--via-text-body)" }} data-testid="setup-falta">
            {aviso}
          </p>
        )}
      </RodapeDaEtapa>
    </div>
  );
}
