import { toast } from "sonner";

/** URL pública do webhook que o usuário cola no painel da Meta. */
export function webhookUrl(): string {
  const base = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, "") ?? "";
  return base ? `${base}/functions/v1/meta-webhook` : "/functions/v1/meta-webhook";
}

export async function copiar(texto: string, sucesso: string): Promise<void> {
  // Clipboard pode ser negado (permissão, iframe): sem o catch o clique vira
  // exceção não tratada.
  try {
    await navigator.clipboard.writeText(texto);
    toast.success(sucesso);
  } catch {
    toast.error("Não foi possível copiar automaticamente. Selecione o texto e copie à mão.");
  }
}
