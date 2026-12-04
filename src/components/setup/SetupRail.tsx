import { Bot, Building2, Check, Flag, Kanban, LayoutGrid, Mail, MessageCircle, Mic, Package, UserPlus, Users, type LucideIcon } from "lucide-react";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { SubidoLogo } from "@/components/brand/subido-logo";
import { cn } from "@/lib/utils";
import type { SETUP_STEPS, SetupStepKey } from "@/hooks/useSetup";

type Etapa = (typeof SETUP_STEPS)[number];

const ICONE: Record<SetupStepKey, LucideIcon> = {
  modulos: LayoutGrid,
  empresa: Building2,
  canal: MessageCircle,
  publico: Users,
  ia: Bot,
  voz: Mic,
  pipeline: Kanban,
  equipe: UserPlus,
  email: Mail,
  kit: Package,
  concluido: Flag,
};

const FUNDO_NAVY = "linear-gradient(165deg, var(--via-navy-deep) 0%, var(--via-navy) 55%, var(--via-blue) 130%)";
/** Barra nunca some de todo: com 0% ela ainda mostra onde vai crescer. */
const LARGURA_MINIMA_PCT = 4;

interface SetupRailProps {
  etapas: readonly Etapa[];
  atual: SetupStepKey;
  feitas: ReadonlySet<string>;
  puladas: ReadonlySet<string>;
  /** Percentual com a conta criada já contada (nunca começa do zero). */
  pct: number;
  onIr: (key: SetupStepKey) => void;
}

/**
 * Painel narrativo do assistente (DS SUBIDO): navy, marca, o que a pessoa vai
 * conseguir e os passos em trilho vertical. No celular vira um stepper
 * horizontal compacto, com o nome do passo atual.
 */
export function SetupRail({ etapas, atual, feitas, puladas, pct, onIr }: SetupRailProps) {
  const indiceAtual = Math.max(0, etapas.findIndex((e) => e.key === atual));
  const etapaAtual = etapas[indiceAtual];

  return (
    <aside
      className="relative flex min-h-0 flex-col gap-4 overflow-hidden p-4 pr-12 text-white md:gap-5 md:p-6"
      style={{ background: FUNDO_NAVY }}
      data-testid="setup-rail"
    >
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-white/5 blur-2xl" />
      <div className="relative">
        <SubidoLogo height={22} animate="intro" loopEvery={12000} tone="inverse" title="subido AI" />
        <p className="mt-4 text-[0.6875rem] font-medium uppercase tracking-[0.12em] text-white/55">Configuração inicial</p>
        <DialogTitle className="mt-1 text-lg font-medium leading-snug tracking-[-0.01em] text-white">
          Seu CRM atendendo pelo WhatsApp
        </DialogTitle>
        {/* Tela baixa: a frase sai para os 11 passos caberem sem rolagem. */}
        <DialogDescription className="mt-1 hidden text-sm text-white/70 md:block [@media(max-height:820px)]:md:hidden">
          Conecte o canal, conte do seu negócio e a IA começa a atender. Toda etapa pode ser pulada e retomada depois.
        </DialogDescription>
      </div>

      {/* Celular: os passos viram uma linha de segmentos */}
      <div className="relative space-y-2 md:hidden">
        <ol className="flex gap-1" aria-label="Passos da configuração">
          {etapas.map((e, i) => (
            <li key={e.key} className="flex-1">
              <button
                type="button"
                onClick={() => onIr(e.key)}
                aria-label={`Passo ${i + 1}: ${e.label}`}
                aria-current={e.key === atual ? "step" : undefined}
                className={cn(
                  "block h-1.5 w-full rounded-full transition-colors duration-300",
                  feitas.has(e.key) || e.key === atual ? "bg-white" : "bg-white/25",
                )}
              />
            </li>
          ))}
        </ol>
        <p className="text-[0.8125rem] text-white/80">
          Passo {indiceAtual + 1} de {etapas.length} · {etapaAtual?.label} · {pct}% pronta
        </p>
      </div>

      {/* Sem barra de rolagem (pedido de 30/10/2026): passos compactos para os 11
          caberem; se a tela for baixa demais, ainda rola, mas sem barra visível. */}
      <ol
        className="relative hidden min-h-0 flex-1 flex-col overflow-y-auto [scrollbar-width:none] md:flex [&::-webkit-scrollbar]:hidden"
        aria-label="Passos da configuração"
      >
        {etapas.map((e, i) => {
          const feita = feitas.has(e.key);
          const pulada = puladas.has(e.key);
          const ehAtual = e.key === atual;
          const ultima = i === etapas.length - 1;
          const Icone = ICONE[e.key];
          const apoio = feita ? "Concluído" : pulada ? "Pulado, dá para voltar" : e.subtitulo;
          return (
            <li key={e.key} className="relative">
              {!ultima && (
                <span className="absolute left-[15px] top-[30px] h-[calc(100%-28px)] w-0.5 overflow-hidden rounded-full bg-white/15">
                  <span
                    className="block w-full bg-white transition-[height] duration-700 ease-out"
                    style={{ height: feita ? "100%" : "0%" }}
                  />
                </span>
              )}
              <button
                type="button"
                onClick={() => onIr(e.key)}
                aria-current={ehAtual ? "step" : undefined}
                data-testid={`setup-rail-${e.key}`}
                className={cn(
                  "flex w-full items-center gap-3 rounded-[var(--via-radius-md)] p-0.5 pr-2 text-left transition-colors",
                  ehAtual ? "bg-white/10" : "hover:bg-white/5",
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-all duration-300",
                    feita || ehAtual ? "bg-white text-[var(--via-navy)]" : "bg-white/10 text-white/70 ring-1 ring-white/20",
                    ehAtual && !feita && "ring-4 ring-white/20",
                  )}
                >
                  {feita ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden /> : <Icone className="h-3.5 w-3.5" aria-hidden />}
                </span>
                <span className="min-w-0">
                  <span className={cn("block truncate text-sm font-medium", ehAtual ? "text-white" : "text-white/80")}>{e.label}</span>
                  {/* Linha de apoio só no passo atual: com 11 passos, todas juntas não
                      cabiam no painel a 800px de altura. */}
                  {(ehAtual || pulada) && <span className="block truncate text-[0.8125rem] text-white/55">{apoio}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="relative hidden md:block">
        <div className="mb-1.5 flex items-center justify-between text-[0.8125rem] text-white/70">
          <span>Sua conta</span>
          <span className="font-medium text-white" data-testid="setup-pct">{pct}% pronta</span>
        </div>
        <div
          className="h-2 overflow-hidden rounded-full bg-white/15"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-label="Progresso da configuração"
        >
          <div
            className="h-full rounded-full bg-white transition-[width] duration-700 ease-out"
            style={{ width: `${Math.max(pct, LARGURA_MINIMA_PCT)}%` }}
          />
        </div>
      </div>
    </aside>
  );
}
