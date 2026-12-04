import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useOrganization, useUpdateOrganization } from "@/hooks/useSetup";
import { CONDICOES_PADRAO, VALIDADE_PADRAO_DIAS } from "@/lib/proposta";

const VALIDADE_MINIMA = 1;
const VALIDADE_MAXIMA = 365;

/**
 * Modelo da proposta simples (recurso 4): um por organização. As variáveis são
 * as mesmas dos modelos de e-mail; a proposta em si é gerada no negócio.
 */
export function ModeloDePropostaCard() {
  const { data: org } = useOrganization();
  const salvar = useUpdateOrganization();
  const [condicoes, setCondicoes] = useState("");
  const [validade, setValidade] = useState(String(VALIDADE_PADRAO_DIAS));
  const [rodape, setRodape] = useState("");

  // Sincroniza uma vez por organização: um refetch do org não apaga o que a pessoa está digitando.
  const orgId = org?.id;
  useEffect(() => {
    if (!org) return;
    setCondicoes(org.proposta_condicoes ?? "");
    setValidade(String(org.proposta_validade_dias ?? VALIDADE_PADRAO_DIAS));
    setRodape(org.proposta_rodape ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId]);

  const dias = Number(validade);
  const validadeOk = Number.isInteger(dias) && dias >= VALIDADE_MINIMA && dias <= VALIDADE_MAXIMA;

  const submeter = async () => {
    if (!validadeOk) return;
    try {
      await salvar.mutateAsync({
        proposta_condicoes: condicoes.trim() || null,
        proposta_validade_dias: dias,
        proposta_rodape: rodape.trim() || null,
      });
      toast.success("Modelo de proposta salvo.");
    } catch (e) {
      toast.error(mensagemDeErro(e, "salvar o modelo de proposta"));
    }
  };

  return (
    <Card data-testid="modelo-de-proposta">
      <CardHeader>
        <CardTitle className="text-base font-semibold">Modelo de proposta</CardTitle>
        <CardDescription>
          Texto que sai em toda proposta gerada pelo botão "Gerar proposta" do negócio. Aceita as variáveis{" "}
          <code>{"{{contact.first_name}}"}</code>, <code>{"{{company.name}}"}</code> e <code>{"{{deal.title}}"}</code>.
          A proposta simples é um PDF para orçamento rápido; leitura rastreada, aceite e assinatura ficam com o Fecha+ e o Assina.ai.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="proposta-condicoes">Condições</Label>
          <Textarea id="proposta-condicoes" rows={4} value={condicoes} onChange={(e) => setCondicoes(e.target.value)} placeholder={CONDICOES_PADRAO}
            data-testid="proposta-condicoes" />
          <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>Em branco, sai o texto do exemplo acima.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="proposta-validade">Validade (dias)</Label>
            <Input id="proposta-validade" type="number" min={VALIDADE_MINIMA} max={VALIDADE_MAXIMA} value={validade}
              onChange={(e) => setValidade(e.target.value)} aria-invalid={!validadeOk}
              aria-describedby={validadeOk ? undefined : "proposta-validade-erro"} data-testid="proposta-validade" />
            {!validadeOk && (
              <p id="proposta-validade-erro" role="alert" className="text-xs" style={{ color: "var(--via-coral)" }}>
                Informe um número de {VALIDADE_MINIMA} a {VALIDADE_MAXIMA} dias.
              </p>
            )}
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="proposta-rodape">Rodapé</Label>
          <Textarea id="proposta-rodape" rows={2} value={rodape} onChange={(e) => setRodape(e.target.value)}
            placeholder="Razão social, CNPJ, endereço, telefone e e-mail de contato" data-testid="proposta-rodape" />
        </div>
      </CardContent>
      <CardFooter className="justify-end">
        <Button variant="outline" onClick={submeter} disabled={salvar.isPending || !validadeOk} data-testid="proposta-salvar">
          {salvar.isPending ? "Salvando…" : "Salvar modelo"}
        </Button>
      </CardFooter>
    </Card>
  );
}
