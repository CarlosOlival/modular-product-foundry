import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * O cadastro deixou de ter interruptores (aprovação manual, domínios
 * permitidos): depois do primeiro administrador, só entra quem tem convite.
 * A regra está no servidor (validate-signup e aceitar-convite).
 */
export default function SecuritySettings() {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">Cadastro só por convite</CardTitle>
          <CardDescription className="text-sm">
            O primeiro usuário vira administrador e entra direto. Os demais só conseguem criar conta com um convite,
            feito pelo botão Convidar usuário, acima, e entram depois de confirmar o e-mail.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
