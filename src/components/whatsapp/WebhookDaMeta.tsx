import { useQuery } from "@tanstack/react-query";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { copiar, webhookUrl } from "@/lib/metaWebhook";

/** Token de verificação de um número da Meta (coluna liberada para leitura; os segredos ficam no cofre). */
function useTokenDeVerificacao(metaConfigId: string) {
  return useQuery({
    queryKey: ["meta-webhook-token", metaConfigId],
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await supabase
        .from("meta_configs").select("webhook_verify_token").eq("id", metaConfigId).maybeSingle();
      if (error) throw error;
      return data?.webhook_verify_token ?? null;
    },
  });
}

/**
 * Endereço e token do webhook de um número da Meta já conectado. Antes só
 * apareciam durante o cadastro: quem saía da tela sem configurar a Meta não
 * tinha como recuperar os dois sem refazer a conexão.
 */
export function WebhookDaMeta({ metaConfigId }: { metaConfigId: string }) {
  const { data: token, isLoading, error } = useTokenDeVerificacao(metaConfigId);
  const url = webhookUrl();

  return (
    <div className="space-y-3 border-t pt-4" style={{ borderColor: "var(--via-border)" }} data-testid="webhook-da-meta">
      <div>
        <p className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Webhook na Meta</p>
        <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>
          No painel da Meta, em WhatsApp › Configuração › Webhook, cole o endereço e o token e assine o campo
          messages. O aplicativo da Meta tem um webhook só: se outro número do mesmo aplicativo já está
          configurado, não precisa repetir.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="meta-webhook-url">URL de retorno de chamada</Label>
        <div className="flex gap-2">
          <Input id="meta-webhook-url" readOnly value={url} />
          <Button type="button" variant="outline" size="icon" aria-label="Copiar URL do webhook" onClick={() => copiar(url, "URL copiada.")}>
            <Copy className="h-4 w-4" strokeWidth={1.5} />
          </Button>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="meta-webhook-token">Token de verificação</Label>
        <div className="flex gap-2">
          <Input
            id="meta-webhook-token"
            readOnly
            value={isLoading ? "Carregando…" : token ?? ""}
            placeholder={error ? "Não foi possível ler o token" : undefined}
            data-testid="webhook-da-meta-token"
          />
          <Button
            type="button" variant="outline" size="icon" aria-label="Copiar token de verificação"
            disabled={!token} onClick={() => token && copiar(token, "Token copiado.")}
          >
            <Copy className="h-4 w-4" strokeWidth={1.5} />
          </Button>
        </div>
        {error && (
          <p className="text-xs" style={{ color: "var(--via-danger)" }}>
            Não foi possível ler o token agora. Feche e abra de novo; se continuar, reconecte o número em Adicionar canal.
          </p>
        )}
      </div>
    </div>
  );
}
