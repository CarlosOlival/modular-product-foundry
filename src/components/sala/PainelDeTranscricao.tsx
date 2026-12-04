import { useEffect, useRef } from "react";
import { FileText } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import type { Parcial } from "@/hooks/useTranscricaoAoVivo";
import type { TrechoDaTranscricao } from "@/hooks/useSala";

/**
 * Transcrição da sala (portada do TranscriptPanel do BriefBot): os trechos
 * finais vêm do banco em tempo real; o parcial é só o que o anfitrião está
 * ouvindo do Deepgram agora, em cinza, até virar final.
 */
export function PainelDeTranscricao({ trechos, parcial, vazio }: { trechos: TrechoDaTranscricao[]; parcial?: Parcial | null; vazio?: string }) {
  const fimRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    fimRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [trechos.length, parcial?.texto]);

  return (
    <aside className="flex h-full w-[320px] flex-col border-l" style={{ borderColor: "var(--via-border)", background: "var(--via-surface)" }} data-testid="sala-transcricao">
      <div className="flex items-center gap-2 border-b p-3" style={{ borderColor: "var(--via-border)" }}>
        <FileText className="h-4 w-4" strokeWidth={1.5} aria-hidden />
        <span className="text-sm font-medium" style={{ color: "var(--via-text-primary)" }}>Transcrição</span>
      </div>
      <ScrollArea className="flex-1 p-3">
        <div className="space-y-3">
          {trechos.length === 0 && !parcial && (
            <p className="py-8 text-center text-sm" style={{ color: "var(--via-text-muted)" }}>
              {vazio ?? "A transcrição aparece aqui quando o anfitrião a ligar e alguém falar."}
            </p>
          )}
          {trechos.map((t) => (
            <div key={t.id} className="space-y-0.5">
              <span className="text-xs font-medium" style={{ color: "var(--via-text-muted)" }}>{t.participant_name}</span>
              <p className="text-sm" style={{ color: "var(--via-text-primary)" }}>{t.text}</p>
            </div>
          ))}
          {parcial && (
            <div className="space-y-0.5 opacity-60">
              <span className="text-xs font-medium" style={{ color: "var(--via-text-muted)" }}>{parcial.falante || "…"}</span>
              <p className="text-sm italic" style={{ color: "var(--via-text-body)" }}>{parcial.texto}</p>
            </div>
          )}
          <div ref={fimRef} />
        </div>
      </ScrollArea>
    </aside>
  );
}
