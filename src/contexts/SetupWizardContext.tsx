import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useOrganization } from "@/hooks/useSetup";

export type EtapaUnica = "ia" | "canal" | "voz" | "email";

interface SetupWizardValue {
  aberto: boolean;
  /** Quando preenchido, o assistente mostra só esta etapa (mini-onboarding de um módulo). */
  etapaUnica: EtapaUnica | null;
  abrir: () => void;
  abrirEtapa: (etapa: EtapaUnica) => void;
  fechar: () => void;
}

const SetupWizardContext = createContext<SetupWizardValue | null>(null);

/**
 * Estado de abertura do assistente de configuração.
 *
 * O onboarding virou modal SOBRE a plataforma: o guard não desvia mais o admin
 * para uma tela cheia, o app carrega atrás e o assistente abre por cima. Fechar
 * ("Concluir depois") deixa o usuário no app; o progresso continua em
 * `setup_progress` e reabre por Configurações > Onboarding.
 */
const CHAVE_DISPENSADO = "via:setup-dispensado";

export function SetupWizardProvider({ children }: { children: ReactNode }) {
  const { isAdmin, user } = useAuth();
  const { data: org, isLoading } = useOrganization();
  const [aberto, setAberto] = useState(false);
  const [etapaUnica, setEtapaUnica] = useState<EtapaUnica | null>(null);
  // Fechou? Não reabrir sozinho, nem em navegação, nem em refresh (sessionStorage).
  // Guarda QUEM fechou: outro login na mesma aba, inclusive o primeiro acesso
  // logo depois do cadastro, começa sem a dispensa.
  const [quemDispensou, setQuemDispensou] = useState<string | null>(
    () => (typeof window !== "undefined" ? window.sessionStorage.getItem(CHAVE_DISPENSADO) : null),
  );
  const dispensado = !!user && quemDispensou === user.id;

  useEffect(() => {
    if (dispensado || aberto) return;
    if (isLoading || !org || !isAdmin) return;
    if (org.setup_completed !== true) setAberto(true);
  }, [dispensado, aberto, isLoading, org, isAdmin]);

  const abrir = useCallback(() => {
    // Só admin configura a org: membro que abrir /setup por link salvo cai no
    // app normal, sem ver um assistente que ele não pode concluir (RLS barraria).
    if (!isAdmin) return;
    window.sessionStorage.removeItem(CHAVE_DISPENSADO);
    setQuemDispensou(null);
    setEtapaUnica(null);
    setAberto(true);
  }, [isAdmin]);
  // Mini-onboarding de um módulo recém-ligado (Configurações > Recursos): só a
  // etapa dele, sem passar pelas outras nem dispensar o assistente completo.
  const abrirEtapa = useCallback((etapa: EtapaUnica) => {
    if (!isAdmin) return;
    setEtapaUnica(etapa);
    setAberto(true);
  }, [isAdmin]);
  const fechar = useCallback(() => {
    if (etapaUnica) {
      setEtapaUnica(null);
      setAberto(false);
      return;
    }
    const id = user?.id ?? null;
    if (id) window.sessionStorage.setItem(CHAVE_DISPENSADO, id);
    setQuemDispensou(id);
    setAberto(false);
  }, [user?.id, etapaUnica]);

  const value = useMemo(
    () => ({ aberto, etapaUnica, abrir, abrirEtapa, fechar }),
    [aberto, etapaUnica, abrir, abrirEtapa, fechar],
  );
  return <SetupWizardContext.Provider value={value}>{children}</SetupWizardContext.Provider>;
}

export function useSetupWizard(): SetupWizardValue {
  const ctx = useContext(SetupWizardContext);
  if (!ctx) throw new Error("useSetupWizard precisa estar dentro de SetupWizardProvider.");
  return ctx;
}
