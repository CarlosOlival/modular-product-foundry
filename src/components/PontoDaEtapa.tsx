import { cn } from "@/lib/utils";
import { useCorNoTema } from "@/lib/corNoTema";

/** Bolinha com a cor da etapa do funil, legível nos dois temas. */
export function PontoDaEtapa({ color, className }: { color: string | null | undefined; className?: string }) {
  const cor = useCorNoTema();
  return <span className={cn("h-2 w-2 shrink-0 rounded-full", className)} style={{ background: cor(color) }} aria-hidden />;
}
