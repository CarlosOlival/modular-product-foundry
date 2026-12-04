/**
 * Módulos liga/desliga da organização (revisão de lançamento, P1-6).
 *
 * O núcleo do CRM (contatos, empresas, negócios, tarefas, agenda manual,
 * produtos, equipe, dashboard, metas, importação por planilha, ajuda e
 * assistente) está sempre ligado e não aparece aqui. Cada módulo abaixo some do
 * menu, do assistente e do status da conta quando desligado, e nada é apagado:
 * desligar esconde; ligar mostra de volta.
 *
 * A fonte é `organizations.modulos` (jsonb). Chave que faltar vale o padrão,
 * então uma instalação antiga, sem a coluna preenchida, se comporta como hoje.
 */

export type ModuloKey =
  | "atendimento_whatsapp"
  | "ia_atendimento"
  | "canais_zernio"
  | "email"
  | "agenda_conectada"
  | "voz"
  | "campanhas"
  | "automacoes"
  | "formularios"
  | "importacao_crm"
  | "api_webhooks"
  | "lead_scoring"
  | "biblioteca"
  | "sala_reuniao"
  | "coach_reuniao";

export type Modulos = Record<ModuloKey, boolean>;

export interface Modulo {
  key: ModuloKey;
  nome: string;
  /** Para que serve, em uma frase. */
  paraQue: string;
  /** O que exige de fora (conta de terceiro) ou "nada". */
  exige: string;
  /** Tem custo de terceiros. */
  custoTerceiros: boolean;
  padrao: boolean;
  /** Só faz sentido ligado se este outro estiver ligado. */
  dependeDe?: ModuloKey;
  /** Etapa do assistente que configura o módulo (abre sozinha ao ligar). */
  etapa?: "ia" | "canal" | "voz" | "email";
  /** O que some quando está desligado. */
  desligado: string;
}

export const MODULOS: readonly Modulo[] = [
  {
    key: "atendimento_whatsapp", nome: "Atendimento no WhatsApp",
    paraQue: "Conversas de WhatsApp entram na caixa de atendimento, com histórico por contato.",
    exige: "Servidor Evolution, conta Meta Business ou conta Zernio", custoTerceiros: true, padrao: true, etapa: "canal",
    desligado: "Somem o menu WhatsApp, a etapa Canal e as pendências de canal.",
  },
  {
    key: "ia_atendimento", nome: "IA de atendimento",
    paraQue: "A agente responde, consulta catálogo e base de conhecimento e marca reuniões.",
    exige: "O atendimento no WhatsApp; créditos da Lovable ou chave de IA própria", custoTerceiros: true, padrao: true,
    dependeDe: "atendimento_whatsapp", etapa: "ia",
    desligado: "Conversas só humanas; somem as abas de comportamento da IA.",
  },
  {
    key: "canais_zernio", nome: "Outros canais pelo Zernio",
    paraQue: "Instagram, Messenger e Telegram na mesma caixa de atendimento.",
    exige: "Conta Zernio", custoTerceiros: true, padrao: false, dependeDe: "atendimento_whatsapp",
    desligado: "Some a aba de canais do Zernio.",
  },
  {
    key: "email", nome: "E-mail",
    paraQue: "E-mails da empresa (Resend) e de cada vendedor (Gmail) no histórico do contato.",
    exige: "Chave Resend com domínio verificado e/ou OAuth do Google", custoTerceiros: true, padrao: true, etapa: "email",
    desligado: "Somem o menu Email, a etapa E-mail e as sequências de e-mail.",
  },
  {
    key: "agenda_conectada", nome: "Agenda conectada",
    paraQue: "Reuniões espelhadas no Google Calendar ou Outlook, com link de Meet ou Teams.",
    exige: "Conta Nylas ou Cal.com", custoTerceiros: true, padrao: false,
    desligado: "Reunião fica só na agenda do CRM.",
  },
  {
    key: "voz", nome: "Voz e ligações",
    paraQue: "A agente atende e faz ligações, com transcrição no contato.",
    exige: "Conta Twilio (número) e ElevenLabs; custo por minuto", custoTerceiros: true, padrao: false, etapa: "voz",
    desligado: "Somem o menu Voz e a etapa Voz; o áudio no WhatsApp volta a texto.",
  },
  {
    key: "campanhas", nome: "Campanhas de WhatsApp",
    paraQue: "Disparo para a base por tag, com template aprovado.",
    exige: "API oficial da Meta ou Zernio", custoTerceiros: true, padrao: false, dependeDe: "atendimento_whatsapp",
    desligado: "Some Configurações > Campanhas.",
  },
  {
    key: "automacoes", nome: "Automações e cadências",
    paraQue: "Regras por gatilho, follow-up e sequências que rodam sozinhas.",
    exige: "Nada", custoTerceiros: false, padrao: true,
    desligado: "Some Configurações > Automações; as automações existentes ficam pausadas.",
  },
  {
    key: "formularios", nome: "Formulários de captura",
    paraQue: "Página própria ou embed no site, com origem por UTM e destino no funil.",
    exige: "Nada", custoTerceiros: false, padrao: true,
    desligado: "Some Configurações > Formulários; os links públicos avisam que estão pausados.",
  },
  {
    key: "importacao_crm", nome: "Importação de outro CRM",
    paraQue: "Traz contatos e negócios de HubSpot, Pipedrive, RD Station e outros.",
    exige: "Credencial do CRM de origem", custoTerceiros: false, padrao: true,
    desligado: "A importação por planilha continua.",
  },
  {
    key: "api_webhooks", nome: "API, webhooks e ERP",
    paraQue: "Outras ferramentas e soluções lendo e escrevendo no CRM.",
    exige: "Nada", custoTerceiros: false, padrao: false,
    desligado: "Somem Configurações > API e os cards de webhooks e ERP.",
  },
  {
    key: "lead_scoring", nome: "Lead scoring",
    paraQue: "Pontuação do lead por evento e canal.",
    exige: "Nada", custoTerceiros: false, padrao: true,
    desligado: "Some o menu Lead Scoring.",
  },
  {
    key: "biblioteca", nome: "Biblioteca de modelos",
    paraQue: "Modelos de automação e mensagem prontos para ativar.",
    exige: "Nada", custoTerceiros: false, padrao: true,
    desligado: "Some a Biblioteca.",
  },
  {
    key: "sala_reuniao", nome: "Sala de reunião",
    paraQue: "Reunião por vídeo dentro do CRM, com link para o cliente entrar sem conta.",
    exige: "Conta LiveKit Cloud (vídeo); Deepgram para a transcrição", custoTerceiros: true, padrao: false,
    desligado: "Somem os botões \"Sala do CRM\" na Agenda e no negócio; a página da sala avisa que está desligada.",
  },
  {
    key: "coach_reuniao", nome: "Coach de reunião",
    paraQue: "Durante a reunião na sala do CRM, dicas e checklist do playbook para quem conduz, a partir da transcrição.",
    exige: "A sala de reunião com transcrição ligada; IA pela chave da empresa ou créditos do projeto", custoTerceiros: true, padrao: false,
    dependeDe: "sala_reuniao",
    desligado: "Some o painel do coach na sala e os playbooks em Configurações > Agenda.",
  },
] as const;

export const NUCLEO_SEMPRE_LIGADO = [
  "Contatos", "Empresas", "Negócios e funis", "Tarefas", "Agenda", "Produtos e serviços",
  "Equipe e papéis", "Dashboard e metas", "Importação por planilha", "Central de ajuda",
];

export const MODULOS_PADRAO: Modulos = Object.fromEntries(MODULOS.map((m) => [m.key, m.padrao])) as Modulos;

function ehObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

/** Lê o jsonb com o padrão por baixo: chave ausente ou inválida vale o padrão. */
export function modulosLigados(valor: unknown): Modulos {
  const lidos = ehObjeto(valor) ? valor : {};
  const resultado = { ...MODULOS_PADRAO };
  for (const m of MODULOS) {
    const v = lidos[m.key];
    if (typeof v === "boolean") resultado[m.key] = v;
  }
  // Módulo que depende de outro desligado conta como desligado.
  for (const m of MODULOS) {
    if (m.dependeDe && !resultado[m.dependeDe]) resultado[m.key] = false;
  }
  return resultado;
}

/** Aplica uma troca respeitando as dependências (desligar o pai desliga os filhos). */
export function alternarModulo(atual: Modulos, key: ModuloKey, ligado: boolean): Modulos {
  const novo = { ...atual, [key]: ligado };
  if (!ligado) {
    for (const m of MODULOS) if (m.dependeDe === key) novo[m.key] = false;
  } else {
    const def = MODULOS.find((m) => m.key === key);
    if (def?.dependeDe) novo[def.dependeDe] = true;
  }
  return novo;
}

export type EtapaDoAssistente =
  | "modulos" | "empresa" | "canal" | "publico" | "ia" | "voz" | "pipeline" | "equipe" | "email" | "kit" | "concluido";

/**
 * Etapas do assistente que fazem sentido com os módulos ligados, na ordem do
 * caminho até o primeiro valor: a conversa só chega com o canal conectado, então
 * ele vem logo depois da empresa. Nome e telefone não são etapa: o nome vem do
 * cadastro e o telefone é pedido no teste do canal, onde ele é usado.
 */
export function etapasDoAssistente(mods: Modulos): EtapaDoAssistente[] {
  const etapas: EtapaDoAssistente[] = ["modulos", "empresa"];
  if (mods.atendimento_whatsapp) etapas.push("canal");
  etapas.push("publico");
  if (mods.atendimento_whatsapp && mods.ia_atendimento) etapas.push("ia");
  if (mods.voz) etapas.push("voz");
  etapas.push("pipeline", "equipe");
  if (mods.email) etapas.push("email");
  etapas.push("kit", "concluido");
  return etapas;
}

/** Rotas do menu que pertencem a um módulo. */
export const MODULO_DA_ROTA: Record<string, ModuloKey> = {
  "/whatsapp": "atendimento_whatsapp",
  "/reuniao": "sala_reuniao",
  "/inbox": "email",
  "/voz": "voz",
  "/lead-scoring": "lead_scoring",
};

/** Abas de Configurações que pertencem a um módulo. */
export const MODULO_DA_ABA: Record<string, ModuloKey> = {
  ia: "ia_atendimento",
  email: "email",
  api: "api_webhooks",
  capture: "formularios",
  automations: "automacoes",
  campaigns: "campanhas",
  library: "biblioteca",
};

export function nomeDoModulo(key: ModuloKey): string {
  return MODULOS.find((m) => m.key === key)?.nome ?? key;
}
