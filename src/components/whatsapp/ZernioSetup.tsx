import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, ExternalLink, Loader2, RefreshCw } from "lucide-react";
import { BrandTile } from "@/components/brand/brand-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiKeyTutorialDialog } from "@/components/settings/ApiKeyTutorialDialog";
import { LinkGuia } from "@/components/ajuda/LinkGuia";
import { Badge } from "@/components/ui/badge";
import {
  useConnectZernioChannel, useSaveZernioConfig, useZernioAccounts, useZernioConfig,
} from "@/hooks/useZernioConfig";

interface Props {
  onConnected: () => void;
  onBack: () => void;
}

/** Canais suportados pelo Zernio, com rótulo e ícone (Lucide, strokeWidth 1.5). */
// marca = id do brand-icon (logo oficial, DS SUBIDO C14)
const CHANNELS: { platform: string; label: string; marca: string }[] = [
  { platform: "whatsapp", label: "WhatsApp", marca: "whatsapp" },
  { platform: "instagram", label: "Instagram DMs", marca: "instagram" },
  { platform: "facebook", label: "Facebook Messenger", marca: "messenger" },
  { platform: "telegram", label: "Telegram", marca: "telegram" },
  { platform: "twitter", label: "Twitter/X DMs", marca: "twitter" },
  { platform: "youtube", label: "YouTube", marca: "youtube" },
  { platform: "reddit", label: "Reddit DMs", marca: "reddit" },
  { platform: "bluesky", label: "Bluesky DMs", marca: "bluesky" },
  { platform: "threads", label: "Threads DMs", marca: "threads" },
];

/**
 * Passo de configuração do Zernio: credenciais (api_key + profile_id) e, em
 * seguida, a conexão de canais via OAuth. Multicanal — o mesmo provedor atende
 * WhatsApp, Instagram, Telegram e outros.
 */
export function ZernioSetup({ onConnected, onBack }: Props) {
  const { data: existing } = useZernioConfig();
  const saveConfig = useSaveZernioConfig();
  const connectChannel = useConnectZernioChannel();

  const [form, setForm] = useState({ api_key: "", profile_id: "" });
  const [sub, setSub] = useState<"config" | "channels">(existing ? "channels" : "config");

  // Contas conectadas (só busca quando já estamos na etapa de canais).
  const { data: accounts, isFetching, refetch } = useZernioAccounts(sub === "channels");
  const connectedByPlatform = useMemo(() => {
    const map = new Map<string, boolean>();
    (accounts ?? []).forEach((a) => { if (a.isActive) map.set(a.platform, true); });
    return map;
  }, [accounts]);

  const handleSave = async () => {
    if (!form.api_key.trim() || !form.profile_id.trim()) {
      toast.error("Informe a API Key e o Profile ID do Zernio.");
      return;
    }
    try {
      await saveConfig.mutateAsync({ api_key: form.api_key.trim(), profile_id: form.profile_id.trim() });
      toast.success("Zernio conectado. Agora ative os canais desejados.");
      setSub("channels");
    } catch (error) {
      toast.error(mensagemDeErro(error, "salvar a configuração"));
    }
  };

  const handleConnectChannel = async (platform: string, label: string) => {
    try {
      const url = await connectChannel.mutateAsync(platform);
      window.open(url, "_blank", "noopener,noreferrer");
      toast.info(`Abrimos a autorização do ${label} em outra aba. Conclua e volte aqui.`);
    } catch (error) {
      toast.error(mensagemDeErro(error, `conectar o ${label}`));
    }
  };

  if (sub === "config") {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <ApiKeyTutorialDialog service="zernio" />
          <LinkGuia guia="zernio" />
        </div>
        <div className="grid gap-4">
          <div className="space-y-2">
            <Label htmlFor="zernio_api_key">API Key do Zernio</Label>
            <Input
              id="zernio_api_key"
              type="password"
              placeholder="Cole a chave copiada do painel do Zernio"
              value={form.api_key}
              onChange={(e) => setForm({ ...form, api_key: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="zernio_profile_id">Profile ID</Label>
            <Input
              id="zernio_profile_id"
              placeholder="ID do perfil no Zernio"
              value={form.profile_id}
              onChange={(e) => setForm({ ...form, profile_id: e.target.value })}
            />
            <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>
              Encontre a API Key e o Profile ID no painel do Zernio (Dashboard › API Keys / Profiles). A API Key é a
              senha que deixa o CRM falar com o Zernio em seu nome; o Profile ID é o número do seu perfil lá, o que
              agrupa os canais conectados (WhatsApp, Instagram, Messenger).
            </p>
          </div>
        </div>
        <div className="flex justify-between">
          <Button variant="outline" onClick={onBack} disabled={saveConfig.isPending}>Voltar</Button>
          <Button onClick={handleSave} disabled={saveConfig.isPending}>
            {saveConfig.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" strokeWidth={1.5} />}
            Verificar e conectar
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>
            Selecione os canais que deseja ativar
          </p>
          <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>
            Conecte cada canal pelo login seguro do Zernio. Você pode adicionar outros depois em Configurações › Integrações › Canais de atendimento.
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => refetch()} disabled={isFetching} className="gap-1.5">
          <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} strokeWidth={1.5} />
          Atualizar
        </Button>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        {CHANNELS.map(({ platform, label, marca }) => {
          const connected = connectedByPlatform.get(platform);
          return (
            <div key={platform} className="via-card flex items-center justify-between gap-3 p-3">
              <span className="flex items-center gap-2 text-sm" style={{ color: "var(--via-text-primary)" }}>
                <BrandTile id={marca} size={28} />
                {label}
              </span>
              {connected ? (
                <Badge className="gap-1 bg-success text-success-foreground">
                  <CheckCircle2 className="h-3 w-3" strokeWidth={2} /> Conectado
                </Badge>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => handleConnectChannel(platform, label)}
                  disabled={connectChannel.isPending}
                >
                  <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Conectar
                </Button>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex justify-between">
        <Button variant="outline" onClick={() => setSub("config")}>Voltar</Button>
        <Button onClick={onConnected}>Continuar</Button>
      </div>
    </div>
  );
}
