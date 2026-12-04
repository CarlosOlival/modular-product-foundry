import type { ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  Award,
  Building2,
  CalendarDays,
  CheckSquare,
  HelpCircle,
  LayoutDashboard,
  Mail,
  MessageCircle,
  Mic,
  Package,
  Settings,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import { AppShell as DsAppShell, type NavGroup } from "@/components/layout/AppShell";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { useAuth } from "@/hooks/useAuth";
import { useModulos } from "@/hooks/useModulos";
import { MODULO_DA_ROTA } from "@/lib/modulos";
import { MARCA } from "@/config/marca";

/**
 * Moldura do Flow CRM no Design System SUBIDO: sidebar branca de 264px com
 * grupos em eyebrow e item ativo em pílula navy, sem barra de topo no desktop,
 * canvas cinza-claro e container de 1152px com respiro de 40px. O componente
 * em si é o `AppShell` do kit (src/components/layout/AppShell.tsx); aqui entram
 * só os grupos de navegação do CRM, o e-mail, o Sair e os dois itens globais
 * (tema e notificações) no rodapé.
 *
 * Grupos na ordem de uso (DS 02-moldura §1): dia a dia primeiro, conta por
 * último. Itens de módulos desligados somem (useModulos), como antes.
 */
const GRUPOS: NavGroup[] = [
  {
    label: "Analytics",
    items: [
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/lead-scoring", label: "Lead Scoring", icon: Award },
      { to: "/sales-goals", label: "Metas", icon: Target },
    ],
  },
  {
    label: "CRM",
    items: [
      { to: "/contacts", label: "Contatos", icon: Users },
      { to: "/companies", label: "Empresas", icon: Building2 },
      { to: "/deals", label: "Negócios", icon: TrendingUp },
      { to: "/tasks", label: "Tarefas", icon: CheckSquare },
      { to: "/agenda", label: "Agenda", icon: CalendarDays },
      { to: "/products", label: "Produtos", icon: Package },
    ],
  },
  {
    label: "Atendimento",
    items: [
      { to: "/whatsapp", label: "WhatsApp", icon: MessageCircle },
      { to: "/inbox", label: "E-mail", icon: Mail },
      { to: "/voz", label: "Voz", icon: Mic },
    ],
  },
  {
    label: "Conta",
    items: [
      { to: "/settings", label: "Configurações", icon: Settings },
      { to: "/help", label: "Ajuda", icon: HelpCircle },
    ],
  },
];

/** O kit recebe um componente de link genérico (`to: string`); o NavLink do
 *  react-router aceita `To`, então este adaptador fecha o tipo. */
function LinkDoRouter({
  to,
  className,
  onClick,
  children,
  "data-active": dataActive,
}: {
  to: string;
  className?: string;
  onClick?: () => void;
  children: ReactNode;
  "data-active"?: string;
}) {
  return (
    <NavLink to={to} className={className} onClick={onClick} data-active={dataActive}>
      {children}
    </NavLink>
  );
}

/** Eyebrow de cada rota = rótulo do grupo na sidebar (o PageTitle usa o mesmo texto). */
export function grupoDaRota(pathname: string): string {
  for (const grupo of GRUPOS) {
    if (grupo.items.some((item) => pathname.startsWith(item.to))) return grupo.label;
  }
  return "CRM";
}

/** Na primeira visita só Analytics vem aberto; os outros grupos começam
 *  recolhidos (o da tela atual abre sempre). Pedido da Sabrina, 30/10. */
const GRUPOS_ABERTOS_DE_INICIO = ["Analytics"];

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { signOut, profile } = useAuth();
  const { ligado } = useModulos();

  const groups = GRUPOS.map((grupo) => ({
    ...grupo,
    items: grupo.items.filter((item) => !MODULO_DA_ROTA[item.to] || ligado(MODULO_DA_ROTA[item.to])),
  })).filter((grupo) => grupo.items.length > 0);

  return (
    <DsAppShell
      produto={MARCA.nome}
      groups={groups}
      abertosPorPadrao={GRUPOS_ABERTOS_DE_INICIO}
      currentPath={pathname}
      linkAs={LinkDoRouter}
      email={profile?.email ?? null}
      onSignOut={signOut}
      // Só Notificações no rodapé: com Tema ali também, o grupo Conta saía da
      // tela em 900px de altura. O alternador de tema vai para Configurações.
      rodape={<NotificationBell />}
    >
      {children}
    </DsAppShell>
  );
}
