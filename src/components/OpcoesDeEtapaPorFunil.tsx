import { SelectGroup, SelectItem, SelectLabel } from "@/components/ui/select";
import { PontoDaEtapa } from "@/components/PontoDaEtapa";
import type { EtapasDeUmFunil } from "@/hooks/usePipelines";

type Props = {
  grupos: readonly EtapasDeUmFunil[];
};

/**
 * Itens de um Select de etapa, de todos os funis. Com um funil só a lista fica
 * como sempre foi; com mais de um, cada funil vira um grupo com o nome dele,
 * para a pessoa não escolher "Proposta" sem saber de qual funil.
 */
export function OpcoesDeEtapaPorFunil({ grupos }: Props) {
  const mostrarFunil = grupos.length > 1;
  return (
    <>
      {grupos.map(({ funil, etapas }) => (
        <SelectGroup key={funil.id}>
          {mostrarFunil && <SelectLabel>{funil.name}</SelectLabel>}
          {etapas.map((etapa) => (
            <SelectItem key={etapa.id} value={etapa.id}>
              <span className="inline-flex items-center gap-2">
                <PontoDaEtapa color={etapa.color} />
                {etapa.name}
              </span>
            </SelectItem>
          ))}
        </SelectGroup>
      ))}
    </>
  );
}
