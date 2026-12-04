import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowRight, AudioLines, CalendarCheck2, CalendarDays, Database, FileSignature, History, Mail, MessageSquare, PhoneCall, Plug, Send, Video, Webhook,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAIConfig } from "@/hooks/useAIConfig";
import { useOrgApiKey } from "@/hooks/useOrgApiKey";
import { useCalcomConfig } from "@/hooks/useCalcom";
import { useChannelStatus } from "@/hooks/useChannelStatus";
import { useEmailConnection } from "@/hooks/useEmailConnection";
import { useErpConfig, useSaveErpConfig } from "@/hooks/useErpIntegration";
import { useConversationImports } from "@/hooks/useConversationImport";
import { IntegrationCard, TituloDaSecao, type StatusIntegracao } from "@/components/settings/IntegrationCard";
import { ApiKeysList } from "@/components/settings/ApiKeysList";
import { NewApiKeyButton } from "@/components/settings/NewApiKeyButton";
import ChannelsSettings from "@/components/settings/ChannelsSettings";
import { ApiKeyTutorialDialog } from "@/components/settings/ApiKeyTutorialDialog";
import { DesconectarIntegracao } from "@/components/settings/DesconectarIntegracao";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { erroDeFunction } from "@/integrations/supabase/functionError";
import CalcomSettings from "@/components/settings/CalcomSettings";
import ErpSettings from "@/components/settings/ErpSettings";
import WebhooksSettings from "@/components/settings/WebhooksSettings";
import { useWebhookEndpoints, useWebhookInboundKeys } from "@/hooks/useWebhooks";
import ImportHistorySettings from "@/components/settings/ImportHistorySettings";
import { CredenciaisServico, useCredenciaisProntas } from "@/components/settings/CredenciaisServico";
import { GmailSetup } from "@/components/settings/GmailSetup";
import { SERVICOS_FECHAMAIS, useFechaMaisPronto } from "@/hooks/useProposta";
import { SERVICOS_DISPARO, useDisparoPronto } from "@/hooks/useDisparo";
import { ProvedoresIACard } from "@/components/settings/ProvedoresIACard";
import { useModulos } from "@/hooks/useModulos";
import { useSalaPronta } from "@/hooks/useSala";
import { SERVICO_TRANSCRICAO, SERVICOS_SALA } from "@/lib/sala";
import { SaudeDasConexoes } from "@/components/settings/SaudeDasConexoes";
import { SubidoFeedCard } from "@/components/settings/SubidoFeedCard";

const CALLBACK_NYLAS = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/calendar-oauth-callback`;
const CALLBACK_SALESFORCE = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/crm-oauth-callback`;

/**
 * Configurações > Integrações.
 *
 * Tudo colapsado por padrão e ordenado por importância para quem está começando
 * (Canais → Voz → E-mail → Agendamento → ERP). Status vem sempre de hooks que
 * leem o estado real; nenhum card diz "conectado" por ter sido visitado.
 * `?integration=<id>` abre um card específico (navegação direcionada).
 *
 * Chaves de API não são uma seção: só um botão discreto no topo e, quando
 * existem chaves, a lista compacta no fim da página.
 *
 * Regra da casa: TODA credencial de serviço externo (ElevenLabs, Twilio, Nylas,
 * Salesforce…) é cadastrada aqui. As telas de uso (Voz, Agenda, Importação)
 * mostram só o estado e apontam para o card correspondente.
 */
export default function IntegrationsTab() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const alvo = params.get("integration");

  const canal = useChannelStatus();
  const { ligado } = useModulos();
  const salaPronta = useSalaPronta();
  const { data: email } = useEmailConnection();
  const { data: aiConfig } = useAIConfig();
  const { data: temChaveVoz } = useOrgApiKey("elevenlabs");
  const { data: temChaveResend } = useOrgApiKey("resend");
  const twilioPronto = useCredenciaisProntas(["twilio_account_sid", "twilio_auth_token"]);
  const nylasPronto = useCredenciaisProntas(["nylas_client_id", "nylas_api_key"]);
  const salesforcePronto = useCredenciaisProntas(["salesforce_client_id", "salesforce_client_secret"]);
  const { data: calcom } = useCalcomConfig();
  const { data: erp } = useErpConfig();
  const salvarErp = useSaveErpConfig();
  const { data: importacoes } = useConversationImports();
  const { data: destinosWebhook } = useWebhookEndpoints();
  const { data: chavesWebhook } = useWebhookInboundKeys();
  const totalWebhooks =
    (destinosWebhook ?? []).filter((d) => d.is_active).length + (chavesWebhook ?? []).filter((k) => k.is_active).length;

  const totalImportacoes = (importacoes ?? []).filter((i) => i.status === "completed").length;

  const queryClient = useQueryClient();

  /** Mesma remoção da lista de chaves — a do Vault, por organização. */
  const removerChaveVoz = async () => {
    const { error } = await supabase.functions.invoke("delete-api-key", {
      body: { service_name: "elevenlabs" },
    });
    if (error) {
      toast.error((await erroDeFunction(error, "Falha ao remover a chave.")).message);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["org-api-key"] });
    toast.success("Chave removida. A agente volta a atender só por texto.");
  };

  // Voz: a chave sozinha não faz a agente falar — o estado intermediário precisa
  // aparecer, senão o usuário acha que terminou.
  const voz: { status: StatusIntegracao; label: string } = temChaveVoz
    ? aiConfig?.voice_enabled
      ? { status: "ok", label: "Configurada" }
      : { status: "pendente", label: "Chave salva, voz desativada" }
    : { status: "ausente", label: "Não configurada" };

  const temLinkCalcom = !!calcom?.config.scheduling_link?.trim();
  const fechaMaisPronto = useFechaMaisPronto();
  const disparoPronto = useDisparoPronto();
  const urlEntrada = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/webhook-inbound`;
  const emailLabel = [email && "Gmail conectado", temChaveResend && "Resend com chave"].filter(Boolean).join(" · ") || "Não configurado";

  const alternarErp = async (ativo: boolean) => {
    try {
      await salvarErp.mutateAsync({ is_active: ativo });
      toast.success(ativo ? "Integração ERP ativada." : "Integração ERP desativada.");
    } catch (e) {
      toast.error(mensagemDeErro(e, "salvar a integração ERP"));
    }
  };

  return (
    // Duas colunas em telas largas: em lista única a página ficava longa demais
    // (pedido de 24/09/2026). Cada card abre e fecha sozinho dentro da coluna.
    // grid-cols-1 (minmax(0,1fr)) no celular: sem ele a coluna cresce até o
    // texto truncado dos cards e a página rola de lado.
    <div className="grid grid-cols-1 items-start gap-3 2xl:grid-cols-2">
      <div className="flex justify-end 2xl:col-span-2">
        <NewApiKeyButton />
      </div>

      <TituloDaSecao titulo="Canais de atendimento" />

      <IntegrationCard
        icon={MessageSquare}
        title="Canais de atendimento (WhatsApp, Instagram…)"
        marcas={["whatsapp", "instagram", "telegram"]}
        guia="whatsapp"
        purpose="É por aqui que a IA atende: sem canal conectado, nenhuma mensagem entra nem sai."
        recomendacao="essencial"
        status={canal.estado === "conectado" ? "ok" : canal.estado === "aguardando_pareamento" ? "pendente" : "ausente"}
        statusLabel={canal.label}
        abrirPorPadrao={alvo === "channels"}
        testId="integration-channels"
      >
        <div className="space-y-3">
          {canal.detalhe && (
            <p className="text-sm" style={{ color: "var(--via-text-body)" }}>
              {canal.detalhe}
            </p>
          )}
          {/* Desligar é por número, no cartão de cada conta (ChannelAccountsPanel). */}
          <ChannelsSettings />
        </div>
      </IntegrationCard>

      {ligado("campanhas") && (
        <IntegrationCard
          icon={Send}
          title="Disparo WhatsApp (API oficial): campanhas em massa"
          marcas={["meta_official"]}
          purpose="Lista fria ou importada, fluxos com resposta automática e variações para não bloquear o número. A campanha própria do CRM continua servindo para avisos à base por tag e template."
          recomendacao="opcional"
          status={disparoPronto ? "ok" : "ausente"}
          statusLabel={disparoPronto ? "Disparo configurado" : "Não configurado"}
          abrirPorPadrao={alvo === "disparo"}
          testId="integration-disparo"
        >
          <div className="space-y-2">
            <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>
              No Disparo, em Integrações, crie a chave e copie a URL do endpoint que recebe listas. Com os dois salvos, cada grupo
              em Contatos ganha o botão "Enviar para o Disparo"; as respostas dos clientes voltam pelo canal de sempre.
            </p>
            <CredenciaisServico
              campos={[
                { service: SERVICOS_DISPARO[0], label: "URL do endpoint do Disparo", placeholder: "https://<projeto>.supabase.co/functions/v1/lists-inbound" },
                { service: SERVICOS_DISPARO[1], label: "Chave do Disparo", secreto: true, placeholder: "dsp_..." },
              ]}
              testIdPrefix="disparo"
              mensagemSalvo="Disparo conectado."
            />
          </div>
        </IntegrationCard>
      )}

      <SaudeDasConexoes abrirPorPadrao={alvo === "saude"} />

      <TituloDaSecao titulo="IA, voz e reunião" />

      <ProvedoresIACard abrirPorPadrao={alvo === "ia"} />

      <IntegrationCard
        icon={AudioLines}
        title="ElevenLabs: voz da agente e ligações"
        marcas={["elevenlabs"]}
        guia="voz"
        purpose="Sua agente ouve áudios, responde com voz natural no WhatsApp e, com um número Twilio, atende e faz ligações."
        recomendacao="recomendado"
        status={voz.status}
        statusLabel={voz.label}
        abrirPorPadrao={alvo === "elevenlabs"}
        testId="integration-elevenlabs"
      >
        <div className="space-y-3">
          <p className="text-sm" style={{ color: "var(--via-text-body)" }}>
            Áudios recebidos são transcritos sempre que houver chave. Para a agente também
            responder falando, salve a chave, escolha a voz em Configurações &gt; IA e ative a
            resposta em áudio. Para ligações por telefone, a mesma chave precisa do Conversational AI liberado.
          </p>
          <CredenciaisServico campos={[{ service: "elevenlabs", label: "Chave de API do ElevenLabs", secreto: true, placeholder: "sk_..." }]} testIdPrefix="integration-elevenlabs" mensagemSalvo="Chave do ElevenLabs guardada no Vault." />
          <div className="flex flex-wrap items-center gap-3">
            {/* O passo a passo existia só dentro de Configurações > IA. Quem
                chegava por Integrações via o card sem nenhuma instrução. */}
            <ApiKeyTutorialDialog service="elevenlabs" />
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5"
              onClick={() => navigate("/settings/ia#voz-da-agente")}
              data-testid="integrations-goto-voice"
            >
              Abrir Voz da agente
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </Button>
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => navigate("/voz")} data-testid="integrations-goto-calls">
              Abrir Ligações
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </Button>
            {voz.status === "ok" && (
              <DesconectarIntegracao
                titulo="Remover a chave do ElevenLabs?"
                consequencia="A agente deixa de transcrever os áudios recebidos e de responder falando. As conversas e as vozes já escolhidas continuam salvas; é só cadastrar a chave de novo para voltar."
                rotulo="Remover chave"
                onConfirmar={removerChaveVoz}
                testId="desconectar-elevenlabs"
              />
            )}
          </div>
        </div>
      </IntegrationCard>

      <IntegrationCard
        icon={PhoneCall}
        title="Ligações por telefone: Twilio"
        marcas={["twilio"]}
        guia="voz"
        purpose="Números de telefone da empresa. A IA atende e liga por eles, com transcrição e resumo na ficha do contato."
        recomendacao="opcional"
        status={twilioPronto ? "ok" : "ausente"}
        statusLabel={twilioPronto ? "Credenciais cadastradas" : "Não configurado"}
        abrirPorPadrao={alvo === "twilio"}
        testId="integration-twilio"
      >
        <div className="space-y-3">
          <p className="text-sm" style={{ color: "var(--via-text-body)" }}>
            No console do Twilio, copie o Account SID e o Auth Token. Depois, em Voz &gt; Números, importe um número
            que você já tem ou compre um novo. Número brasileiro exige bundle regulatório no Twilio; conta de teste só
            liga para números verificados.
          </p>
          <CredenciaisServico
            campos={[
              { service: "twilio_account_sid", label: "Account SID", placeholder: "AC..." },
              { service: "twilio_auth_token", label: "Auth Token", secreto: true },
            ]}
            testIdPrefix="integration-twilio"
            mensagemSalvo="Credenciais do Twilio salvas."
          />
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => navigate("/voz?secao=numeros")} data-testid="integrations-goto-numbers">
            Abrir Voz &gt; Números
            <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
          </Button>
        </div>
      </IntegrationCard>

      {ligado("sala_reuniao") && (
        <IntegrationCard
          icon={Video}
          title="Sala de reunião: LiveKit e Deepgram"
          marcas={["livekit", "deepgram"]}
          guia="sala-reuniao"
          purpose="Reunião por vídeo dentro do CRM, com link para o cliente entrar sem conta e sala de espera. A transcrição (Deepgram) chega na próxima etapa."
          recomendacao="opcional"
          status={salaPronta ? "ok" : "ausente"}
          statusLabel={salaPronta ? "LiveKit configurado" : "Não configurado"}
          abrirPorPadrao={alvo === "sala"}
          testId="integration-sala"
        >
          <div className="space-y-2">
            <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>
              No LiveKit Cloud, crie um projeto e copie a URL (começa com wss://), a API Key e o API Secret em Settings &gt; Keys.
              As chaves ficam no cofre da organização e só o servidor as usa. O LiveKit cobra por minuto de participante; a gravação exige plano pago.
            </p>
            <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>
              Para a gravação chegar à sala e a ata sair sozinha quando a reunião fechar, cadastre no LiveKit (Settings &gt; Webhooks) este endereço:
              {" "}<code className="break-all text-xs">{`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/meeting-livekit-webhook`}</code>. A chave do Deepgram liga a transcrição ao vivo (cobrada por minuto).
            </p>
            <CredenciaisServico
              campos={[
                { service: SERVICOS_SALA[0], label: "URL do LiveKit", placeholder: "wss://<projeto>.livekit.cloud" },
                { service: SERVICOS_SALA[1], label: "API Key do LiveKit", placeholder: "API..." },
                { service: SERVICOS_SALA[2], label: "API Secret do LiveKit", secreto: true },
                { service: SERVICO_TRANSCRICAO, label: "Chave do Deepgram (transcrição, opcional)", secreto: true },
              ]}
              testIdPrefix="sala"
              mensagemSalvo="Sala de reunião configurada."
            />
          </div>
        </IntegrationCard>
      )}

      <TituloDaSecao titulo="E-mail e agenda" />

      <IntegrationCard
        icon={Mail}
        title="E-mail (Resend e Gmail)"
        marcas={["resend", "gmail"]}
        guia="email"
        purpose="Por onde os e-mails da empresa saem: notificações, automações, sequências e respostas do inbox."
        recomendacao="recomendado"
        status={email || temChaveResend ? "ok" : "ausente"}
        statusLabel={emailLabel}
        abrirPorPadrao={alvo === "gmail" || alvo === "resend"}
        testId="integration-gmail"
      >
        <div className="space-y-5">
          <div className="space-y-3" data-testid="integration-resend">
            <p className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Resend: e-mail em nome da empresa</p>
            <p className="text-sm" style={{ color: "var(--via-text-body)" }}>
              Notificações, automações e sequências saem de um domínio seu. Crie a chave em resend.com e verifique o domínio lá.
            </p>
            <CredenciaisServico campos={[{ service: "resend", label: "Chave de API do Resend", secreto: true, placeholder: "re_..." }]} testIdPrefix="integration-resend" mensagemSalvo="Chave do Resend salva." />
            <ApiKeyTutorialDialog service="resend" />
          </div>
          <div className="space-y-3 border-t pt-4" style={{ borderColor: "var(--via-border)" }} data-testid="integration-gmail-setup">
            <p className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Gmail: conta conectada</p>
            <GmailSetup conectado={!!email} />
          </div>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => navigate("/settings/email")} data-testid="integration-gmail-open">
            Remetente, domínio e teste de envio em E-mail
            <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
          </Button>
        </div>
      </IntegrationCard>

      <IntegrationCard
        icon={CalendarCheck2}
        title="Agendamento · Cal.com"
        marcas={["caldotcom"]}
        guia="agenda"
        purpose="A IA oferece seu link de reunião e cada agendamento confirmado vira atividade no CRM."
        recomendacao="recomendado"
        status={temLinkCalcom ? "ok" : "ausente"}
        statusLabel={temLinkCalcom ? "Configurado" : "Não configurado"}
        abrirPorPadrao={alvo === "calcom"}
        testId="integration-calcom"
      >
        <CalcomSettings />
      </IntegrationCard>

      <IntegrationCard
        icon={CalendarDays}
        title="Calendário: Nylas (Google Calendar e Outlook)"
        marcas={["nylas", "googlecalendar", "outlook"]}
        guia="agenda"
        purpose="Cada pessoa conecta o próprio calendário; as reuniões da IA entram nele e horários ocupados ficam indisponíveis."
        recomendacao="recomendado"
        status={nylasPronto ? "ok" : "ausente"}
        statusLabel={nylasPronto ? "Credenciais cadastradas" : "Não configurado"}
        abrirPorPadrao={alvo === "nylas"}
        testId="integration-nylas"
      >
        <div className="space-y-3">
          <p className="text-sm" style={{ color: "var(--via-text-body)" }}>
            No painel do Nylas, crie um aplicativo, cadastre este endereço como Callback URI e copie o Client ID e a API Key:
            {" "}<code className="break-all text-xs">{CALLBACK_NYLAS}</code>
          </p>
          <CredenciaisServico
            campos={[
              { service: "nylas_client_id", label: "Client ID" },
              { service: "nylas_api_key", label: "API Key", secreto: true },
            ]}
            testIdPrefix="integration-nylas"
            mensagemSalvo="Credenciais do Nylas salvas."
          />
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => navigate("/settings/agenda")} data-testid="integrations-goto-agenda">
            Conectar meu calendário em Agenda
            <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
          </Button>
        </div>
      </IntegrationCard>

      <TituloDaSecao titulo="Vendas e outros sistemas" />

      <IntegrationCard
        icon={FileSignature}
        title="Proposta e assinatura: Fecha+ e Assina.ai"
        purpose="A proposta completa, com leitura rastreada, aceite online e contrato assinado, sem sair do negócio. A proposta simples em PDF continua disponível sem isto."
        recomendacao="opcional"
        status={fechaMaisPronto ? "ok" : "ausente"}
        statusLabel={fechaMaisPronto ? "Fecha+ configurado" : "Não configurado"}
        abrirPorPadrao={alvo === "fechamais"}
        testId="integration-fechamais"
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Fecha+: gerar a proposta a partir do negócio</p>
            <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>
              No Fecha+, em Integrações, crie a chave e copie a URL do endpoint de entrada (proposal-inbound). Com os dois salvos,
              o negócio ganha o botão "Gerar proposta no Fecha+" e cada etapa do funil pode gerar a proposta ao entrar.
            </p>
            <CredenciaisServico
              campos={[
                { service: SERVICOS_FECHAMAIS[0], label: "URL do endpoint do Fecha+", placeholder: "https://<projeto>.supabase.co/functions/v1/proposal-inbound" },
                { service: SERVICOS_FECHAMAIS[1], label: "Chave do Fecha+", secreto: true, placeholder: "fch_..." },
              ]}
              testIdPrefix="fechamais"
              mensagemSalvo="Fecha+ conectado."
            />
          </div>
          <div className="space-y-2 border-t pt-3" style={{ borderColor: "var(--via-border)" }}>
            <p className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Volta do aceite e da assinatura</p>
            <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>
              O aceite do cliente volta como <code>proposal.accepted</code> (nota e etapa seguinte) e a assinatura no Assina.ai como{" "}
              <code>envelope.completed</code> (negócio ganho). Nos dois, cadastre a URL de entrada do CRM com uma chave criada em Webhooks:{" "}
              <code>{urlEntrada}?token=fcrm_...</code>
            </p>
          </div>
        </div>
      </IntegrationCard>

      {ligado("api_webhooks") && (
        <IntegrationCard
          icon={Plug}
          title="Conectividade ERP"
          guia="api-webhooks"
          purpose="Mantém contatos, negócios e pedidos em sincronia com seu sistema de gestão, nos dois sentidos."
          recomendacao="opcional"
          status={erp?.is_active ? "ok" : "ausente"}
          statusLabel={erp?.is_active ? "Ativo" : "Desativado"}
          abrirPorPadrao={alvo === "erp"}
          testId="integration-erp"
          headerAction={
            <Switch
              aria-label="Ativar a integração ERP"
              checked={!!erp?.is_active}
              onCheckedChange={alternarErp}
              data-testid="erp-ativo-header"
            />
          }
        >
          <ErpSettings />
        </IntegrationCard>
      )}

      {ligado("api_webhooks") && (
        <IntegrationCard
          icon={Webhook}
          title="Webhooks: outras soluções, n8n e Make"
          marcas={["n8n", "make"]}
          guia="api-webhooks"
          purpose="Conecta o CRM a qualquer sistema: envia os eventos do CRM e recebe leads, contratos, pagamentos e agendamentos."
          recomendacao="opcional"
          status={totalWebhooks > 0 ? "ok" : "ausente"}
          statusLabel={totalWebhooks > 0 ? `${totalWebhooks} conexão(ões) ativa(s)` : "Nenhuma conexão"}
          abrirPorPadrao={alvo === "webhooks"}
          testId="integration-webhooks"
        >
          <WebhooksSettings />
        </IntegrationCard>
      )}

      <SubidoFeedCard abrirPorPadrao={alvo === "subido"} />

      <TituloDaSecao titulo="Migração e histórico" />

      <IntegrationCard
        icon={Database}
        title="Salesforce: app conectado"
        marcas={["salesforce"]}
        guia="importacao"
        purpose="Credenciais do Connected App para trazer contas, contatos e oportunidades do Salesforce na migração."
        recomendacao="opcional"
        status={salesforcePronto ? "ok" : "ausente"}
        statusLabel={salesforcePronto ? "Credenciais cadastradas" : "Não configurado"}
        abrirPorPadrao={alvo === "salesforce"}
        testId="integration-salesforce"
      >
        <div className="space-y-3">
          <p className="text-sm" style={{ color: "var(--via-text-body)" }}>
            No Connected App, use este endereço como Callback URL:
            {" "}<code className="break-all text-xs">{CALLBACK_SALESFORCE}</code>. HubSpot, Pipedrive, RD Station, Agendor e
            Kommo usam token direto na tela de importação.
          </p>
          <CredenciaisServico
            campos={[
              { service: "salesforce_client_id", label: "Consumer Key" },
              { service: "salesforce_client_secret", label: "Consumer Secret", secreto: true },
            ]}
            testIdPrefix="integration-salesforce"
            mensagemSalvo="Credenciais do Salesforce salvas. Agora autorize a conta na importação."
          />
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => navigate("/settings/importacao?secao=crm")} data-testid="integrations-goto-crm">
            Autorizar em Importação &gt; Conectar CRM
            <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
          </Button>
        </div>
      </IntegrationCard>

      <IntegrationCard
        icon={History}
        title="Importar histórico · outras ferramentas"
        marcas={["pipedrive", "hubspot", "rdstation", "kommo"]}
        guia="importacao"
        purpose="Traga conversas de outras plataformas de atendimento via CSV."
        recomendacao="opcional"
        status={totalImportacoes > 0 ? "ok" : "ausente"}
        statusLabel={
          totalImportacoes > 0 ? `${totalImportacoes} importação(ões)` : "Nenhuma importação"
        }
        abrirPorPadrao={alvo === "import-history"}
        testId="integration-import-history"
      >
        <ImportHistorySettings />
      </IntegrationCard>

      <div className="2xl:col-span-2">
        <ApiKeysList />
      </div>
    </div>
  );
}
