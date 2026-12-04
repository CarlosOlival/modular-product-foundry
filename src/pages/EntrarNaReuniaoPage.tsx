import { mensagemDeErro } from "@/lib/mensagemDeErro";
import { useState } from "react";
import { useParams } from "react-router-dom";
import { Loader2, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PreviaDaCamera, type EscolhaDeMidia } from "@/components/sala/PreviaDaCamera";
import { SalaAoVivo } from "@/components/sala/SalaAoVivo";
import { useEntrarComoConvidado, useInfoDoConvite, type ConexaoDaSala } from "@/hooks/useSala";
import { formatarQuando } from "@/lib/sala";

const NOME_MAXIMO = 80;

function Moldura({ children, testId }: { children: React.ReactNode; testId?: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-4" style={{ background: "var(--via-bg)" }} data-testid={testId}>
      <div className="via-card w-full max-w-md space-y-4 p-6">{children}</div>
    </div>
  );
}

/**
 * /r/:token, a entrada do convidado: sem conta e sem menu. O token do convite
 * vai só para a function; a tela nunca lê a tabela. Depois de entrar, fica na
 * sala de espera até o anfitrião admitir.
 */
export default function EntrarNaReuniaoPage() {
  const { token } = useParams<{ token: string }>();
  const { data, isLoading, error } = useInfoDoConvite(token);
  const entrar = useEntrarComoConvidado();
  const [nome, setNome] = useState("");
  const [midia, setMidia] = useState<EscolhaDeMidia>({ camera: true, microfone: true });
  const [conexao, setConexao] = useState<ConexaoDaSala | null>(null);
  const [saiu, setSaiu] = useState(false);

  const entrarNaSala = async () => {
    if (!token || nome.trim().length < 2) return;
    try {
      setConexao(await entrar.mutateAsync({ token, nome: nome.trim() }));
    } catch {
      // A mensagem fica no entrar.error, mostrada abaixo do botão.
    }
  };

  if (isLoading) {
    return <Moldura><div className="flex justify-center py-6"><Loader2 className="h-6 w-6 animate-spin" strokeWidth={1.5} aria-label="Carregando" /></div></Moldura>;
  }

  if (error || !data?.sala) {
    return (
      <Moldura testId="convite-invalido">
        <h1 className="font-display text-xl font-medium" style={{ color: "var(--via-text-primary)" }}>Não deu para abrir este convite</h1>
        <p className="text-sm" style={{ color: "var(--via-text-body)" }}>{error ? mensagemDeErro(error, "abrir o convite") : "Confira o link que você recebeu."}</p>
      </Moldura>
    );
  }

  const sala = data.sala;

  if (saiu) {
    return (
      <Moldura testId="convidado-saiu">
        <h1 className="font-display text-xl font-medium" style={{ color: "var(--via-text-primary)" }}>Você saiu da reunião</h1>
        <p className="text-sm" style={{ color: "var(--via-text-body)" }}>Se saiu sem querer, use o mesmo link para voltar enquanto a reunião estiver aberta.</p>
        <Button onClick={() => { setSaiu(false); setConexao(null); }}>Voltar para a sala</Button>
      </Moldura>
    );
  }

  if (conexao) {
    return <SalaAoVivo conexao={conexao} titulo={sala.title} midia={midia} aoSair={() => { setConexao(null); setSaiu(true); }} />;
  }

  const quando = formatarQuando(sala.starts_at);
  return (
    <Moldura testId="convidado-entrada">
      <div className="space-y-1">
        <p className="text-xs uppercase" style={{ color: "var(--via-text-muted)", letterSpacing: "var(--via-ls-label)" }}>Reunião por vídeo</p>
        <h1 className="font-display text-xl font-medium" style={{ color: "var(--via-text-primary)" }}>{sala.title}</h1>
        <p className="text-sm" style={{ color: "var(--via-text-body)" }}>
          Com {sala.host_name}{quando ? `, ${quando}` : ""}. Você entra pelo navegador, sem instalar nada.
        </p>
      </div>
      <PreviaDaCamera escolha={midia} onChange={setMidia} />
      <div className="space-y-1">
        <Label htmlFor="convidado-nome">Seu nome</Label>
        <Input id="convidado-nome" value={nome} maxLength={NOME_MAXIMO} onChange={(e) => setNome(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") entrarNaSala(); }} placeholder="Como quer aparecer na reunião" autoComplete="name" data-testid="convidado-nome" />
      </div>
      {entrar.error && <p className="text-sm" style={{ color: "var(--via-danger-text)" }} role="alert">{mensagemDeErro(entrar.error, "entrar na reunião")}</p>}
      <Button className="w-full gap-1.5" onClick={entrarNaSala} disabled={nome.trim().length < 2 || entrar.isPending} data-testid="convidado-entrar">
        {entrar.isPending ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} /> : <Video className="h-4 w-4" strokeWidth={1.5} />}
        {entrar.isPending ? "Entrando…" : "Entrar na reunião"}
      </Button>
      <p className="text-xs" style={{ color: "var(--via-text-muted)" }}>Você fica numa sala de espera até o anfitrião admitir.</p>
    </Moldura>
  );
}
