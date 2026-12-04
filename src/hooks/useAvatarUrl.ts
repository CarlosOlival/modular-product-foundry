import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { origemDoAvatar } from "@/lib/avatar";

/** Validade da URL assinada. O cache renova 5 minutos antes de vencer, mesmo sem foco. */
const VALIDADE_SEGUNDOS = 60 * 60;
const RENOVAR_ANTES_SEGUNDOS = 5 * 60;
const RENOVAR_A_CADA_MS = (VALIDADE_SEGUNDOS - RENOVAR_ANTES_SEGUNDOS) * 1000;

export const CHAVE_AVATAR_ASSINADO = "avatar-assinado";

/**
 * URL para mostrar uma foto de perfil. O bucket `avatars` é privado (P3-2):
 * o caminho guardado em `profiles.avatar_url` vira uma URL assinada, com
 * cache por caminho para não assinar a cada render de lista. URL de fora
 * (foto do WhatsApp de um contato) passa direto.
 *
 * `versao` (o updated_at do perfil) entra na chave: trocar a foto com o mesmo
 * nome de arquivo gera uma entrada nova, nesta aba e nas outras.
 */
export function useAvatarUrl(valor: string | null | undefined, versao?: string | null): string | undefined {
  const origem = origemDoAvatar(valor);
  const caminho = origem?.tipo === "bucket" ? origem.caminho : null;
  const { data } = useQuery({
    queryKey: [CHAVE_AVATAR_ASSINADO, caminho, versao ?? null],
    enabled: !!caminho,
    staleTime: RENOVAR_A_CADA_MS,
    refetchInterval: RENOVAR_A_CADA_MS,
    gcTime: RENOVAR_A_CADA_MS,
    retry: false,
    queryFn: async (): Promise<string | null> => {
      if (!caminho) return null;
      const { data, error } = await supabase.storage.from("avatars").createSignedUrl(caminho, VALIDADE_SEGUNDOS);
      // Objeto que não existe mais (perfil antigo) não é erro a repetir: fica a inicial.
      if (error) return null;
      return data.signedUrl;
    },
  });
  if (!origem) return undefined;
  return origem.tipo === "externa" ? origem.url : data ?? undefined;
}
