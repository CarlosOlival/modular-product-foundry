import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { mensagemDeErro } from "@/lib/mensagemDeErro";

/**
 * Leva ao Atendimento, na conversa mais recente do contato. A busca só acontece
 * no clique: um card do kanban por negócio não pode custar uma consulta cada.
 */
export function useAbrirConversa() {
  const navigate = useNavigate();
  const [buscando, setBuscando] = useState(false);

  const abrirConversa = async (contactId: string) => {
    setBuscando(true);
    try {
      const { data, error } = await supabase
        .from("conversations").select("id").eq("contact_id", contactId)
        .order("last_message_at", { ascending: false, nullsFirst: false }).limit(1).maybeSingle();
      if (error) throw error;
      if (!data) {
        toast.info("Este contato ainda não tem conversa no Atendimento.");
        return;
      }
      navigate(`/whatsapp?conversa=${data.id}`);
    } catch (e) {
      toast.error(mensagemDeErro(e, "abrir a conversa"));
    } finally {
      setBuscando(false);
    }
  };

  return { abrirConversa, buscando };
}
