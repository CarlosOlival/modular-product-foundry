import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useState } from "react";
import { BarChart3, Copy } from "lucide-react";
import { toast } from "sonner";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { IntegrationCard } from "@/components/settings/IntegrationCard";
import { supabase } from "@/integrations/supabase/client";
import { generateFeedAccess } from "@/lib/subido-feed";

const CONJUNTOS = ["Negócios", "Contatos", "Empresas", "Atividades", "Conversas", "Agendamentos", "Ligações"];
const CHAVE = ["subido-feed-settings"];

/** Configurações > Integrações > SUBIDO AI. Grava só o hash e o final da chave da empresa logada. */
export function SubidoFeedCard({ abrirPorPadrao = false }: { abrirPorPadrao?: boolean }) {
  const queryClient = useQueryClient();
  const [codigo, setCodigo] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const { data: config } = useQuery({
    queryKey: CHAVE,
    queryFn: async () => {
      const { data: org, error: e1 } = await supabase.rpc("current_org_id");
      if (e1) throw e1;
      const { data, error } = await supabase
        .from("subido_feed_settings")
        .select("org_id, api_key_last4")
        .eq("org_id", org)
        .maybeSingle();
      if (error) throw error;
      return { org: org as string, last4: data?.api_key_last4 ?? null };
    },
  });

  const gravar = async (valores: { api_key_hash: string | null; api_key_last4: string | null }) => {
    if (!config?.org) throw new Error("Empresa não encontrada.");
    const { data: u } = await supabase.auth.getUser();
    const { data, error } = await supabase
      .from("subido_feed_settings")
      .upsert(
        { org_id: config.org, ...valores, updated_at: new Date().toISOString(), updated_by: u.user?.id ?? null },
        { onConflict: "org_id" },
      )
      .select();
    if (error) throw error;
    if (!data?.length) throw new Error("Não foi possível salvar.");
  };

  const gerar = async () => {
    setOcupado(true);
    try {
      const { code, hash, last4 } = await generateFeedAccess(import.meta.env.VITE_SUPABASE_URL);
      await gravar({ api_key_hash: hash, api_key_last4: last4 });
      setCodigo(code);
      await queryClient.invalidateQueries({ queryKey: CHAVE });
    } catch (e) {
      setCodigo(null);
      toast.error(mensagemDeErro(e, "gerar o código"));
    } finally {
      setOcupado(false);
    }
  };

  const desligar = async () => {
    setOcupado(true);
    try {
      await gravar({ api_key_hash: null, api_key_last4: null });
      setCodigo(null);
      await queryClient.invalidateQueries({ queryKey: CHAVE });
      toast.success("Acesso desligado.");
    } catch (e) {
      toast.error(mensagemDeErro(e, "desligar o acesso"));
    } finally {
      setOcupado(false);
    }
  };

  const ligado = !!config?.last4;

  return (
    <IntegrationCard
      icon={BarChart3}
      title="SUBIDO AI · My Dashboard"
      purpose="Use os dados desta solução para montar painéis no My Dashboard. O acesso é só de leitura e você pode desligar quando quiser."
      recomendacao="opcional"
      status={ligado ? "ok" : "ausente"}
      statusLabel={ligado ? `Ligado · final ${config?.last4}` : "Desligado"}
      abrirPorPadrao={abrirPorPadrao}
      testId="integration-subido"
    >
      <div className="space-y-4 text-sm">
        <p className="text-muted-foreground">
          Use os dados desta solução para montar painéis no My Dashboard. O acesso é só de leitura e você pode desligar quando quiser.
        </p>

        {codigo && (
          <div className="space-y-2 rounded-md border p-3">
            <code className="block break-all text-xs">{codigo}</code>
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => { navigator.clipboard.writeText(codigo); toast.success("Código copiado."); }}>
              <Copy className="h-4 w-4" strokeWidth={1.5} /> Copiar
            </Button>
            <p className="text-muted-foreground">
              Copie agora e cole no My Dashboard (Nova fonte › Conectar soluções SUBIDO AI): ele não aparece de novo.
            </p>
          </div>
        )}

        {ligado ? (
          <div className="flex flex-wrap items-center gap-3">
            <span>Ligado · final {config?.last4}</span>
            <AlertDialog>
              <AlertDialogTrigger asChild><Button size="sm" variant="outline" disabled={ocupado}>Gerar código novo</Button></AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Gerar código novo?</AlertDialogTitle>
                  <AlertDialogDescription>O código atual para de funcionar e o My Dashboard precisa do novo.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={gerar}>Gerar código novo</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <AlertDialog>
              <AlertDialogTrigger asChild><Button size="sm" variant="outline" disabled={ocupado}>Desligar acesso</Button></AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Desligar acesso?</AlertDialogTitle>
                  <AlertDialogDescription>O My Dashboard deixa de ler os dados desta solução até você gerar um código novo.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={desligar}>Desligar acesso</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        ) : (
          <Button size="sm" onClick={gerar} disabled={ocupado || !config?.org}>Gerar código</Button>
        )}

        <div>
          <p className="font-medium">O que o My Dashboard consegue ler</p>
          <p className="text-muted-foreground">{CONJUNTOS.join(", ")}.</p>
          <p className="text-muted-foreground">
            Nunca saem telefone, e-mail, documentos, o texto das conversas nem as chaves configuradas aqui.
          </p>
        </div>
      </div>
    </IntegrationCard>
  );
}
