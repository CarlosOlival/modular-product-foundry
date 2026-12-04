import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { erroDeFunction } from "@/integrations/supabase/functionError";
import { useCredenciaisProntas } from "@/components/settings/CredenciaisServico";
import { useOrgId } from "@/hooks/useOrgId";
import { type Ata, lerAta, SERVICOS_SALA, type StatusSala } from "@/lib/sala";

/** A sala está configurada nesta organização (URL, API Key e API Secret do LiveKit cadastrados). */
export function useSalaPronta(): boolean {
  return useCredenciaisProntas([...SERVICOS_SALA]);
}

export interface SalaDeReuniao {
  id: string;
  org_id: string;
  appointment_id: string | null;
  deal_id: string | null;
  contact_id: string | null;
  host_user_id: string;
  title: string;
  livekit_room_name: string;
  status: StatusSala;
  guest_token_expires_at: string | null;
  recording_enabled: boolean;
  recording_path: string | null;
  recording_started_at: string | null;
  recording_error: string | null;
  transcribing: boolean;
  transcribing_at: string | null;
  briefing_md: string | null;
  ata: unknown;
  wrapup_at: string | null;
  wrapup_activity_id: string | null;
  playbook_id: string | null;
  coach: unknown;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
  /** Há um convite ativo (o hash fica só no servidor). */
  tem_convite?: boolean;
}

/** O que a function devolve para quem entra: credencial de UMA sessão no LiveKit, nunca a chave da organização. */
export interface ConexaoDaSala {
  token: string;
  livekit_url: string;
  room_name: string;
  identity: string;
  participant_name: string;
  is_host: boolean;
  sala: SalaDeReuniao | InfoDaSalaPublica;
}

/** O pouco que o convidado vê antes de entrar (sem ids). */
export interface InfoDaSalaPublica {
  title: string;
  status: StatusSala;
  starts_at: string | null;
  host_name: string;
}

const COLUNAS = "id, org_id, appointment_id, deal_id, contact_id, host_user_id, title, livekit_room_name, status, guest_token_expires_at, recording_enabled, recording_path, recording_started_at, recording_error, transcribing, transcribing_at, briefing_md, ata, wrapup_at, wrapup_activity_id, playbook_id, coach, started_at, ended_at, created_at";
const BUCKET_GRAVACOES = "meeting-recordings";
const VALIDADE_DA_URL_ASSINADA_S = 10 * 60;

async function chamarFunction<T>(nome: string, body: Record<string, unknown>, padrao: string): Promise<T> {
  const { data, error } = await supabase.functions.invoke(nome, { body });
  if (error) throw await erroDeFunction(error, padrao);
  if (data?.error) throw new Error(data.error);
  return data as T;
}

function chamar<T>(body: Record<string, unknown>, padrao: string): Promise<T> {
  return chamarFunction<T>("meeting-token", body, padrao);
}

/** Uma sala pelo id (RLS: membro da organização). */
export function useSala(roomId: string | null) {
  return useQuery({
    queryKey: ["sala", roomId],
    enabled: !!roomId,
    // A sala muda de status quando alguém entra; a tela do anfitrião acompanha sem recarregar.
    refetchInterval: 15_000,
    queryFn: async (): Promise<SalaDeReuniao | null> => {
      const { data, error } = await supabase.from("meeting_rooms").select(COLUNAS).eq("id", roomId!).maybeSingle();
      if (error) throw error;
      return (data as SalaDeReuniao | null) ?? null;
    },
  });
}

/** Salas abertas ligadas a reuniões da agenda, para a lista da semana mostrar "Abrir sala". */
export function useSalasDasReunioes(appointmentIds: string[]) {
  const orgId = useOrgId();
  const chave = [...appointmentIds].sort().join(",");
  return useQuery({
    queryKey: ["salas-das-reunioes", orgId, chave],
    enabled: !!orgId && appointmentIds.length > 0,
    queryFn: async (): Promise<Map<string, SalaDeReuniao>> => {
      const { data, error } = await supabase.from("meeting_rooms").select(COLUNAS).in("appointment_id", appointmentIds).neq("status", "ended");
      if (error) throw error;
      return new Map(((data ?? []) as SalaDeReuniao[]).filter((s) => s.appointment_id).map((s) => [s.appointment_id!, s]));
    },
  });
}

/** Salas de um negócio (a mais recente primeiro). */
export function useSalasDoNegocio(dealId: string | null) {
  return useQuery({
    queryKey: ["salas-do-negocio", dealId],
    enabled: !!dealId,
    queryFn: async (): Promise<SalaDeReuniao[]> => {
      const { data, error } = await supabase.from("meeting_rooms").select(COLUNAS).eq("deal_id", dealId!).order("created_at", { ascending: false }).limit(5);
      if (error) throw error;
      return (data ?? []) as SalaDeReuniao[];
    },
  });
}

export interface SalaCriada {
  sala: SalaDeReuniao;
  /** Aparece UMA vez: o servidor guarda só o hash. */
  guest_token: string;
}

/**
 * Cria a sala no servidor, que gera o convite e, numa reunião da agenda, grava
 * o link do convidado em meeting_url (o lembrete usa). O navegador só monta o
 * mesmo link para mostrar: a tabela da sala não aceita escrita pelo cliente.
 */
export function useCriarSala() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: { appointmentId?: string | null; dealId?: string | null; contactId?: string | null; title?: string; linkDoConvidado: (token: string) => string }): Promise<SalaCriada & { link: string }> => {
      const r = await chamar<SalaCriada>(
        { acao: "criar", appointment_id: input.appointmentId ?? null, deal_id: input.dealId ?? null, contact_id: input.contactId ?? null, title: input.title ?? "" },
        "Não foi possível criar a sala.",
      );
      return { ...r, link: input.linkDoConvidado(r.guest_token) };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["salas-das-reunioes"] });
      queryClient.invalidateQueries({ queryKey: ["salas-do-negocio"] });
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
    },
  });
}

/** Token do LiveKit para um membro entrar (a function decide anfitrião × membro). */
export function useEntrarNaSala() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (roomId: string) => chamar<ConexaoDaSala>({ acao: "entrar", room_id: roomId }, "Não foi possível entrar na sala."),
    onSuccess: (_r, roomId) => queryClient.invalidateQueries({ queryKey: ["sala", roomId] }),
  });
}

/** Convidado: sem nome, só confere o convite; com nome, recebe o token da sala de espera. */
export function useEntrarComoConvidado() {
  return useMutation({
    mutationFn: (input: { token: string; nome: string }) =>
      chamar<ConexaoDaSala>({ guest_token: input.token, name: input.nome }, "Não foi possível entrar na reunião."),
  });
}

export function useInfoDoConvite(token: string | undefined) {
  return useQuery({
    queryKey: ["convite", token],
    enabled: !!token,
    retry: false,
    queryFn: () => chamar<{ sala: InfoDaSalaPublica }>({ guest_token: token }, "Convite não encontrado."),
  });
}

/** Ações do anfitrião (ou admin): novo convite, revogar, encerrar; admitir e remover são só do anfitrião. */
export function useAcaoNaSala(roomId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { acao: "novo_convite" | "revogar_convite" | "encerrar" | "admitir" | "remover"; identity?: string }) =>
      chamar<{ ok?: true; aviso?: string | null; guest_token?: string; guest_token_expires_at?: string }>({ ...input, room_id: roomId }, "Não foi possível completar a ação."),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sala", roomId] });
      queryClient.invalidateQueries({ queryKey: ["salas-das-reunioes"] });
      queryClient.invalidateQueries({ queryKey: ["salas-do-negocio"] });
    },
  });
}

export interface TrechoDaTranscricao {
  id: string;
  participant_name: string;
  text: string;
  ts: string;
}

/** Transcrição da sala: o que já foi gravado mais o que chega ao vivo (realtime). */
export function useTranscricoes(roomId: string | null) {
  const queryClient = useQueryClient();
  const consulta = useQuery({
    queryKey: ["transcricoes", roomId],
    enabled: !!roomId,
    queryFn: async (): Promise<TrechoDaTranscricao[]> => {
      const { data, error } = await supabase.from("meeting_transcripts").select("id, participant_name, text, ts").eq("meeting_room_id", roomId!).eq("is_final", true).order("ts", { ascending: true }).limit(5000);
      if (error) throw error;
      return (data ?? []) as TrechoDaTranscricao[];
    },
  });
  useEffect(() => {
    if (!roomId) return;
    const canal = supabase
      .channel(`transcricao:${roomId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "meeting_transcripts", filter: `meeting_room_id=eq.${roomId}` }, (payload) => {
        const t = payload.new as TrechoDaTranscricao & { is_final: boolean };
        if (!t.is_final) return;
        queryClient.setQueryData<TrechoDaTranscricao[]>(["transcricoes", roomId], (atual) =>
          atual?.some((x) => x.id === t.id) ? atual : [...(atual ?? []), { id: t.id, participant_name: t.participant_name, text: t.text, ts: t.ts }],
        );
      })
      .subscribe();
    return () => { supabase.removeChannel(canal); };
  }, [roomId, queryClient]);
  return consulta;
}

/** Gravação de áudio da sala (só o anfitrião): iniciar e parar. */
export function useGravacao(roomId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (acao: "iniciar" | "parar") =>
      chamarFunction<{ ok: true; ja_gravando?: boolean; sem_gravacao?: boolean; recording_path?: string | null }>("meeting-recording", { room_id: roomId, acao }, "Não foi possível mudar a gravação."),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["sala", roomId] }),
  });
}

/** Gera (ou refaz) a ata depois de encerrar: anfitrião ou admin. */
export function useGerarAta(roomId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (refazer: boolean) =>
      chamarFunction<{ ok: boolean; ata?: Ata; tarefas?: number; pulado?: string; aviso?: string | null }>("meeting-wrapup", { room_id: roomId, refazer }, "Não foi possível gerar a ata."),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["sala", roomId] });
      queryClient.invalidateQueries({ queryKey: ["activities"] });
    },
  });
}

/** Briefing prévio da reunião, a partir do contato, do negócio e das conversas. */
export function useBriefing(roomId: string | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => chamarFunction<{ ok: true; briefing: string }>("meeting-briefing", { room_id: roomId }, "Não foi possível gerar o briefing."),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["sala", roomId] }),
  });
}

/** URL assinada e curta da gravação no bucket privado (a policy só deixa membro da organização). */
export function useUrlDaGravacao(path: string | null | undefined) {
  return useQuery({
    queryKey: ["gravacao-url", path],
    enabled: !!path,
    staleTime: (VALIDADE_DA_URL_ASSINADA_S - 60) * 1000,
    queryFn: async (): Promise<string> => {
      const { data, error } = await supabase.storage.from(BUCKET_GRAVACOES).createSignedUrl(path!, VALIDADE_DA_URL_ASSINADA_S);
      if (error) throw error;
      return data.signedUrl;
    },
  });
}

export function ataDaSala(sala: SalaDeReuniao | null | undefined): Ata | null {
  return lerAta(sala?.ata);
}
