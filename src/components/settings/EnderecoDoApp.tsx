import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Resposta = { app_url?: string | null; fixo_pelo_ambiente?: boolean; error?: string };

/**
 * Endereço publicado do CRM, base dos links das notificações e do formulário
 * embutido. Só administrador vê e troca (a function confere de novo). Fica em
 * Configurações > Geral para o cliente não precisar de secret na Lovable ao
 * ligar o domínio próprio (guia de implantação, seção 9).
 */
export function EnderecoDoApp() {
  const [valor, setValor] = useState("");
  const [fixo, setFixo] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const { data, error } = await supabase.functions.invoke<Resposta>("registrar-app-url", { body: { action: "ler" } });
      if (!vivo) return;
      if (error || data?.error) {
        toast.error(data?.error ?? "Não deu para ler o endereço do app.");
      } else {
        setValor(data?.app_url ?? "");
        setFixo(!!data?.fixo_pelo_ambiente);
      }
      setCarregando(false);
    })();
    return () => {
      vivo = false;
    };
  }, []);

  const salvar = async () => {
    setSalvando(true);
    const { data, error } = await supabase.functions.invoke<Resposta>("registrar-app-url", {
      body: { action: "gravar", app_url: valor.trim() },
    });
    setSalvando(false);
    if (error || data?.error) {
      toast.error(data?.error ?? "Não deu para gravar o endereço do app.");
      return;
    }
    setValor(data?.app_url ?? valor.trim());
    toast.success("Endereço do app gravado. Os próximos links já saem com ele.");
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold">Endereço do app</CardTitle>
        <CardDescription className="text-sm">
          Base dos links das notificações e do formulário embutido no site. Use o endereço publicado
          (o <code>.lovable.app</code> ou o domínio da empresa), nunca a prévia do editor.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          <Label htmlFor="endereco-do-app">Endereço publicado</Label>
          <Input
            id="endereco-do-app"
            type="url"
            inputMode="url"
            placeholder="https://crm.suaempresa.com.br"
            value={valor}
            disabled={carregando || fixo}
            onChange={(e) => setValor(e.target.value)}
          />
          {fixo && (
            <p className="text-sm" style={{ color: "var(--via-text-muted)" }}>
              Fixado pela variável APP_URL do projeto na Lovable. Para trocar, mude a variável.
            </p>
          )}
        </div>
      </CardContent>
      <CardFooter className="flex justify-end">
        <Button variant="outline" onClick={salvar} disabled={carregando || fixo || salvando || !valor.trim()}>
          {salvando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Gravar endereço
        </Button>
      </CardFooter>
    </Card>
  );
}
