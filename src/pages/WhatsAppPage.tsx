import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { MessageCircle } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PageTitle } from "@/components/layout/PageTitle";
import { EmptyState } from "@/components/EmptyState";
import { useAuth } from "@/hooks/useAuth";
import { PageSkeleton } from "@/components/PageSkeleton";
import { ProviderWizard } from "@/components/whatsapp/ProviderWizard";
import { Inbox } from "@/components/whatsapp/Inbox";
import { ModoFocoToggle } from "@/components/whatsapp/ModoFocoToggle";
import { useModoFoco } from "@/hooks/useModoFoco";
import { useWhatsAppSetup } from "@/hooks/useWhatsAppConfig";

export default function WhatsAppPage() {
  const { data: setup, isLoading, error, refetch } = useWhatsAppSetup();
  const [modoFoco, setModoFoco] = useModoFoco();
  const { isAdmin } = useAuth();

  if (isLoading) {
    return (
      <AppShell>
        <PageSkeleton />
      </AppShell>
    );
  }

  if (error) {
    return (
      <AppShell>
        <div className="via-card p-6">
          <p className="text-sm font-medium text-via-coral">Não foi possível carregar a configuração do WhatsApp</p>
          <p className="text-sm" style={{ color: "var(--via-text-body)" }}>
            {mensagemDeErro(error, "carregar a configuração do WhatsApp")}
          </p>
        </div>
      </AppShell>
    );
  }

  // Sem nenhuma conta de canal ativa: o admin vê o assistente; o vendedor não
  // pode conectar canal, então recebe o recado de quem resolve. Com conta, a
  // inbox. Cada conversa sabe por qual número e provedor entrou, então a Inbox
  // não precisa de um provedor "da org".
  if (!setup?.configured && !isAdmin) {
    return (
      <AppShell>
        <PageTitle
          eyebrow="Atendimento"
          title="Atendimento"
          description="Conversas atendidas pela IA e pela equipe, num lugar só."
        />
        <div data-testid="atendimento-sem-canal">
          <EmptyState
            icon={MessageCircle}
            title="Nenhum canal de atendimento conectado"
            description="Peça ao administrador para conectar o WhatsApp ou outro canal em Configurações > Integrações. Assim que estiver conectado, as conversas aparecem aqui."
          />
        </div>
      </AppShell>
    );
  }

  if (!setup?.configured) {
    return (
      <AppShell>
        <PageTitle
          eyebrow="Atendimento"
          title="Atendimento"
          description="Conversas atendidas pela IA e pela equipe, num lugar só."
        />
        <div data-testid="atendimento-conectar-canal">
          <ProviderWizard onDone={() => refetch()} />
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-4">
        <PageTitle
          eyebrow="Atendimento"
          title="Atendimento"
          description="Conversas atendidas pela IA e pela equipe, num lugar só."
          actions={<ModoFocoToggle ativo={modoFoco} onChange={setModoFoco} />}
        />
        <Inbox contas={setup.contas} modoFoco={modoFoco} />
      </div>
    </AppShell>
  );
}
