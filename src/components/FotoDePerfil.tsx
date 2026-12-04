import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAvatarUrl } from "@/hooks/useAvatarUrl";

interface FotoDePerfilProps {
  /** O que está em `profiles.avatar_url`: caminho no bucket `avatars` ou URL de fora. */
  valor: string | null | undefined;
  nome: string;
  iniciais: string;
  /** updated_at do perfil: troca de foto com o mesmo nome gera URL nova. */
  versao?: string | null;
  className?: string;
  fallbackClassName?: string;
  title?: string;
}

/** Foto de perfil de um usuário do CRM, assinada sob demanda (o bucket é privado). */
export function FotoDePerfil({ valor, nome, iniciais, versao, className, fallbackClassName, title }: FotoDePerfilProps) {
  const url = useAvatarUrl(valor, versao);
  return (
    <Avatar className={className} title={title}>
      {url && <AvatarImage src={url} alt={nome} />}
      <AvatarFallback className={fallbackClassName}>{iniciais}</AvatarFallback>
    </Avatar>
  );
}
