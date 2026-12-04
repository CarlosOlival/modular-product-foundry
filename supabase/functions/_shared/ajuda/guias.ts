/**
 * Conteúdo da Central de ajuda: guias por área, na mesma ordem de capítulos das
 * Configurações. Cada passo pode levar direto à tela certa. Texto em pt-BR, sem
 * jargão técnico; nomes de telas iguais aos do menu.
 */

export type Capitulo = "Primeiros passos" | "Atendimento" | "Inteligência" | "Vendas" | "Captação" | "Automação" | "Análise" | "Conta e conexões";

export interface Link {
  to: string;
  rotulo: string;
}

export interface Passo {
  texto: string;
  link?: Link;
}

export interface Guia {
  id: string;
  capitulo: Capitulo;
  titulo: string;
  resumo: string;
  paraQue: string;
  passos: Passo[];
  dicas?: string[];
  onde: Link;
  /** Palavras extras para a busca (sinônimos que o usuário digita). */
  palavras?: string;
  admin?: boolean;
  /** Vídeo do guia (link do Panda ou do YouTube). Aparece como "Ver vídeo". */
  video?: string;
  /** Data da última revisão do texto (AAAA-MM-DD), mostrada no guia. */
  atualizadoEm?: string;
}

export const CAPITULOS: Capitulo[] = ["Primeiros passos", "Atendimento", "Inteligência", "Vendas", "Captação", "Automação", "Análise", "Conta e conexões"];

export const GUIAS: Guia[] = [
  // Primeiros passos -------------------------------------------------------
  {
    id: "visao-geral",
    capitulo: "Primeiros passos",
    titulo: "Como a plataforma funciona",
    resumo: "O caminho de um lead: chega por um canal, a IA atende, vira negócio no funil e as automações cuidam do resto.",
    paraQue: "Entender o todo antes de configurar os detalhes.",
    passos: [
      { texto: "O cliente chega por WhatsApp, e-mail, formulário, ligação ou importação, e vira um contato.", link: { to: "/contacts", rotulo: "Contatos" } },
      { texto: "A IA atende no seu nome, com a personalidade e a base de conhecimento que você definiu.", link: { to: "/settings/ia", rotulo: "Configurações > IA" } },
      { texto: "Toda conversa nova abre um negócio na primeira etapa do funil. A IA pode mover o negócio conforme a conversa avança.", link: { to: "/deals", rotulo: "Negócios" } },
      { texto: "Reuniões, tarefas e ligações ficam registradas na ficha do contato, com o que a IA aprendeu sobre ele." },
      { texto: "Automações e cadências fazem o acompanhamento sozinhas.", link: { to: "/settings/automations", rotulo: "Automações" } },
      { texto: "Dashboard e Metas mostram o resultado, em Analytics no menu.", link: { to: "/dashboard", rotulo: "Dashboard" } },
    ],
    onde: { to: "/dashboard", rotulo: "Abrir o Dashboard" },
    palavras: "começar início tour onboarding",
  },
  {
    id: "onboarding",
    capitulo: "Primeiros passos",
    titulo: "Refazer o onboarding e ver dados de exemplo",
    resumo: "O assistente inicial deixa empresa, IA, funil e canal prontos. Dá para refazer quando quiser.",
    paraQue: "Recomeçar a configuração com calma ou mostrar a plataforma funcionando antes de usar com clientes reais.",
    passos: [
      { texto: "Abra Configurações > Primeiros passos.", link: { to: "/settings/inicio", rotulo: "Primeiros passos" } },
      { texto: "Em Refazer o onboarding, o assistente reabre já preenchido com os dados atuais. Nada é apagado." },
      { texto: "Em Dados de demonstração, carregue contatos, negócios, atividades e produtos fictícios. Eles ficam marcados e saem com um clique." },
    ],
    onde: { to: "/settings/inicio", rotulo: "Abrir Primeiros passos" },
    palavras: "demo demonstração exemplo assistente wizard",
    admin: true,
  },

  // Atendimento -----------------------------------------------------------
  {
    id: "whatsapp",
    capitulo: "Atendimento",
    titulo: "Conectar o WhatsApp e atender",
    resumo: "Vários números por empresa, pela API oficial da Meta, pelo Zernio ou pelo Evolution, todos na mesma caixa de atendimento.",
    atualizadoEm: "2026-10-27",
    paraQue: "Sem canal conectado, nenhuma mensagem entra nem sai e a IA não atende.",
    passos: [
      { texto: "Abra WhatsApp no menu. Sem canal conectado, o assistente de conexão aparece.", link: { to: "/whatsapp", rotulo: "WhatsApp" } },
      { texto: "Escolha o provedor: Meta (API oficial, templates aprovados), Zernio ou Evolution (QR code, sem templates)." },
      { texto: "Conectado, as conversas aparecem na caixa de entrada. Clique numa conversa para responder, transferir ou assumir no lugar da IA." },
      { texto: "O Modo foco esconde o que não é conversa para atender mais rápido." },
      { texto: "Passaram 24 horas desde a última mensagem do cliente? Pela API oficial o WhatsApp só entrega template aprovado. A conversa mostra o aviso e o botão Enviar template: escolha o template, confira a prévia com as variáveis e envie. Quando o cliente responder, a conversa volta ao normal." },
    ],
    dicas: [
      "Os templates usados na janela de 24h são os mesmos de Configurações > Campanhas > Templates.",
      "Abordagem ativa (mandar a primeira mensagem) pelo Evolution tem risco alto de bloqueio do número. Para disparo, use a API oficial.",
      "A distribuição de conversas entre a equipe fica em Configurações > Integrações > Canais.",
    ],
    onde: { to: "/whatsapp", rotulo: "Abrir o WhatsApp" },
    palavras: "meta evolution zernio qr code canal número conversa inbox atendimento 24h 24 horas janela template responder fechada",
  },
  {
    id: "respostas-rapidas",
    capitulo: "Atendimento",
    titulo: "Respostas rápidas, SLA e NPS",
    resumo: "Mensagens prontas a um / de distância, prazo de resposta e pesquisa de satisfação.",
    paraQue: "Padronizar o atendimento humano e medir a qualidade.",
    passos: [
      { texto: "Abra Configurações > Respostas rápidas.", link: { to: "/settings/atendimento", rotulo: "Respostas rápidas" } },
      { texto: "Cadastre atalhos. No chat, digite / e escolha a resposta." },
      { texto: "Ative o SLA para ver quem está esperando demais e o NPS para perguntar a nota ao encerrar a conversa." },
    ],
    onde: { to: "/settings/atendimento", rotulo: "Abrir Respostas rápidas" },
    palavras: "atalho modelo mensagem pronta sla nps satisfação",
  },
  {
    id: "email",
    capitulo: "Atendimento",
    titulo: "E-mail: Gmail e Resend",
    resumo: "Gmail traz suas conversas para o CRM. Resend envia em nome da empresa, de um domínio seu.",
    paraQue: "Ter os e-mails no histórico do contato e mandar notificações e sequências com a marca da empresa.",
    passos: [
      { texto: "Em Configurações > Integrações, card E-mail, cadastre as credenciais do Google e clique em Conectar conta do Gmail.", link: { to: "/settings/integrations?integration=gmail", rotulo: "Card E-mail" } },
      { texto: "No mesmo card, salve a chave do Resend para e-mails em nome da empresa." },
      { texto: "Em Configurações > E-mail, escolha por onde sai, defina o remetente, verifique o domínio e mande um teste para você.", link: { to: "/settings/email", rotulo: "Configurações > E-mail" } },
      { texto: "As conversas de e-mail ficam em Email, no menu.", link: { to: "/inbox", rotulo: "Email" } },
    ],
    onde: { to: "/settings/integrations?integration=gmail", rotulo: "Conectar e-mail" },
    palavras: "gmail google resend domínio remetente smtp",
    admin: true,
  },
  {
    id: "voz",
    capitulo: "Atendimento",
    titulo: "Voz: áudio no WhatsApp e ligações por telefone",
    resumo: "A mesma agente responde em áudio e atende ou faz ligações, com transcrição e resumo na ficha.",
    paraQue: "Atender quem prefere falar e fazer ligações de qualificação e lembrete sem ocupar a equipe.",
    passos: [
      { texto: "Cadastre a chave do ElevenLabs em Integrações. Para responder em áudio no WhatsApp, ligue a Voz da agente em Configurações > IA.", link: { to: "/settings/integrations?integration=elevenlabs", rotulo: "Card ElevenLabs" } },
      { texto: "Para ligações, cadastre o Account SID e o Auth Token do Twilio no card Twilio.", link: { to: "/settings/integrations?integration=twilio", rotulo: "Card Twilio" } },
      { texto: "Abra Voz no menu e importe um número que você já tem no Twilio ou compre um novo. O agente de voz é conectado sozinho.", link: { to: "/voz", rotulo: "Voz" } },
      { texto: "Em Voz > Ligações, escolha um contato e clique em Ligar pela IA. A ligação aparece ao vivo e depois vira transcrição, resumo e classificação." },
      { texto: "Em Voz > Campanhas, um administrador liga para uma lista de contatos, com limite de ligações simultâneas." },
    ],
    dicas: ["Número brasileiro no Twilio exige cadastro regulatório. Conta de teste do Twilio só liga para números verificados."],
    onde: { to: "/voz", rotulo: "Abrir Voz" },
    palavras: "elevenlabs twilio telefone ligar ligação chamada áudio campanha discador",
  },

  // Inteligência ------------------------------------------------------------
  {
    id: "ia-perfil",
    capitulo: "Inteligência",
    titulo: "Personalidade e comportamento da IA",
    resumo: "Nome, tom, objetivo e as regras de como a agente conversa.",
    paraQue: "Fazer a IA soar como a sua equipe e saber quando passar para um humano.",
    passos: [
      { texto: "Abra Configurações > IA, aba Personalidade.", link: { to: "/settings/ia", rotulo: "Configurações > IA" } },
      { texto: "Defina nome, tom e objetivo. O prompt é gerado a partir do que você contou sobre a empresa, e pode ser editado." },
      { texto: "Na aba Comportamento, ajuste horário de atendimento, atraso de resposta e mensagem de transferência para humano." },
      { texto: "A aba Versões guarda o histórico do prompt para voltar atrás." },
    ],
    onde: { to: "/settings/ia", rotulo: "Abrir Configurações > IA" },
    palavras: "prompt agente tom horário ligar desligar ia",
    admin: true,
  },
  {
    id: "conhecimento",
    capitulo: "Inteligência",
    titulo: "Base de conhecimento da IA",
    resumo: "Documentos, fatos canônicos, FAQs e objeções. A IA consulta antes de responder e não inventa.",
    paraQue: "Respostas corretas sobre preço, prazo, política e produto, sempre iguais.",
    passos: [
      { texto: "Abra Configurações > IA, aba Conhecimento.", link: { to: "/settings/ia?aba=knowledge", rotulo: "Conhecimento" } },
      { texto: "Em Fatos, cadastre o que nunca pode mudar: preço, prazo, endereço, link. Fatos curtos e exatos, até 2.000 caracteres." },
      { texto: "Em Documentos, suba PDF, Word ou texto. O conteúdo vira trechos pesquisáveis." },
      { texto: "Em Testar busca, pergunte como o cliente perguntaria e veja o que a IA encontra." },
      { texto: "Em Pendências, responda o que a IA não soube. A resposta passa a valer para todos." },
    ],
    dicas: ["Quando a IA promete confirmar com a equipe, a pergunta vira pendência automaticamente."],
    onde: { to: "/settings/ia?aba=knowledge", rotulo: "Abrir Conhecimento" },
    palavras: "rag documento pdf fato faq objeção pendência dúvida treinar ensinar",
    admin: true,
  },
  {
    id: "ia-origens",
    capitulo: "Inteligência",
    titulo: "Perfis da IA por origem do lead",
    resumo: "Um jeito de atender para cada origem: anúncio, site, indicação, formulário.",
    paraQue: "Quem veio de um anúncio de promoção não deve ser atendido igual a quem pediu orçamento no site.",
    passos: [
      { texto: "Abra Configurações > IA, aba Por origem.", link: { to: "/settings/ia?aba=origens", rotulo: "Por origem" } },
      { texto: "Crie um perfil, escolha a origem (UTM ou fonte) e escreva as instruções extras e a etapa inicial do funil." },
    ],
    onde: { to: "/settings/ia?aba=origens", rotulo: "Abrir Por origem" },
    palavras: "utm anúncio campanha origem fonte perfil",
    admin: true,
  },
  {
    id: "memoria",
    capitulo: "Inteligência",
    titulo: "O que a IA sabe sobre cada lead",
    resumo: "Depois das conversas e ligações, a IA anota empresa, cargo, orçamento, prazo, dores e interesses.",
    paraQue: "Ter a qualificação (BANT) pronta na ficha sem ninguém digitar.",
    passos: [
      { texto: "Abra a ficha de um contato. O card O que a IA sabe mostra cada campo e se é inferido ou confirmado.", link: { to: "/contacts", rotulo: "Contatos" } },
      { texto: "Confirme o que estiver certo. Campo confirmado pela equipe a IA não sobrescreve." },
      { texto: "A frequência da análise e os critérios de mudança de etapa ficam em Configurações > IA > Análises.", link: { to: "/settings/ia?aba=analises", rotulo: "Análises" } },
    ],
    onde: { to: "/settings/ia?aba=analises", rotulo: "Abrir Análises" },
    palavras: "bant qualificação memória análise pontuação score inferido confirmado",
  },
  {
    id: "agenda",
    capitulo: "Inteligência",
    titulo: "Agenda: a IA marca reuniões",
    resumo: "Calendário conectado, política de horários, lembrete automático e aviso de não comparecimento.",
    paraQue: "Marcar reuniões pelo WhatsApp ou por telefone sem conflito de horário e sem esquecer ninguém.",
    passos: [
      { texto: "Um administrador cadastra as credenciais do Nylas em Integrações.", link: { to: "/settings/integrations?integration=nylas", rotulo: "Card Nylas" } },
      { texto: "Cada pessoa conecta o próprio Google Calendar ou Outlook em Configurações > Agenda.", link: { to: "/settings/agenda", rotulo: "Configurações > Agenda" } },
      { texto: "Na mesma tela, defina dias, horários, antecedência, dono padrão, e ligue a IA. Ela só marca depois que o cliente confirma por escrito." },
      { texto: "Edite o texto do lembrete e do aviso de não comparecimento." },
      { texto: "As reuniões ficam em Agenda, no menu, por semana.", link: { to: "/agenda", rotulo: "Agenda" } },
    ],
    onde: { to: "/agenda", rotulo: "Abrir a Agenda" },
    palavras: "reunião calendário google outlook nylas lembrete no-show horário cal.com",
  },

  // Vendas ---------------------------------------------------------------
  {
    id: "funil",
    capitulo: "Vendas",
    titulo: "Funis, etapas e negócios",
    resumo: "Um ou mais funis (vendas, pós-venda, parcerias), cada um com as próprias etapas, em kanban ou lista.",
    paraQue: "Ver onde cada oportunidade está e o que precisa acontecer para avançar.",
    passos: [
      { texto: "Abra Negócios. No seletor de funil, escolha qual ver. Arraste o card entre as colunas ou abra o negócio para mudar a etapa.", link: { to: "/deals", rotulo: "Negócios" } },
      { texto: "Na ficha do negócio, adicione Produtos/Serviços, preencha a qualificação e registre atividades. Dá para trocar o negócio de funil escolhendo uma etapa de outro funil." },
      { texto: "Para criar, renomear, excluir ou escolher o funil padrão, abra Configurações > Automações > Funil e use os botões Novo funil, Renomear, Tornar padrão e Excluir funil.", link: { to: "/settings/automations?secao=funil", rotulo: "Funil" } },
      { texto: "Na mesma tela, Nova etapa cria uma etapa. Em cada etapa, as setas mudam a ordem, o lápis edita nome, cor e probabilidade de ganho, e a lixeira exclui. Etapa com negócios (inclusive ganhos e perdidos) só sai depois que eles forem movidos para outra, e o funil precisa de pelo menos uma etapa." },
      { texto: "A mensagem automática de cada etapa e o que a IA pode fazer no funil também ficam nessa tela." },
    ],
    dicas: [
      "Regra da casa: um negócio aberto por contato. Conversa nova de quem já tem negócio aberto continua no mesmo.",
      "Negócio novo que chega pelo WhatsApp entra no funil padrão. Um formulário de captura pode mandar para outro funil e etapa.",
    ],
    onde: { to: "/deals", rotulo: "Abrir Negócios" },
    palavras: "funil pipeline kanban etapa oportunidade deal venda ganho perdido funis vários mais de um padrão criar renomear excluir ordem probabilidade",
  },
  {
    id: "contatos",
    capitulo: "Vendas",
    titulo: "Contatos e empresas",
    resumo: "A pessoa com quem você fala e a empresa dela, com toda a timeline.",
    paraQue: "Ter num lugar só conversas, e-mails, ligações, reuniões, negócios e o que a IA sabe.",
    passos: [
      { texto: "Abra Contatos para buscar, filtrar e criar.", link: { to: "/contacts", rotulo: "Contatos" } },
      { texto: "Clique num contato e em Ver ficha para ver a timeline completa." },
      { texto: "Empresas agrupam os contatos e negócios da mesma organização.", link: { to: "/companies", rotulo: "Empresas" } },
    ],
    onde: { to: "/contacts", rotulo: "Abrir Contatos" },
    palavras: "lead cliente pessoa empresa ficha timeline histórico",
  },
  {
    id: "produtos",
    capitulo: "Vendas",
    titulo: "Produtos/Serviços",
    resumo: "Produtos, serviços e assinaturas com preço, cobrança e estoque.",
    paraQue: "Montar o valor dos negócios e deixar a IA responder sobre preço e disponibilidade.",
    passos: [
      { texto: "Abra Produtos/Serviços e cadastre cada item com tipo, preço e forma de cobrança.", link: { to: "/products", rotulo: "Produtos/Serviços" } },
      { texto: "Na ficha do negócio, adicione os itens com quantidade e desconto." },
      { texto: "Com controle de estoque ligado, a IA não promete item esgotado e avisa quando está baixo." },
    ],
    onde: { to: "/products", rotulo: "Abrir Produtos/Serviços" },
    palavras: "produto serviço preço catálogo assinatura estoque",
  },
  {
    id: "tarefas",
    capitulo: "Vendas",
    titulo: "Tarefas e atividades",
    resumo: "Ligações, reuniões, e-mails, notas e tarefas numa lista só, com responsável e prazo.",
    paraQue: "Não deixar nenhum retorno para trás.",
    passos: [
      { texto: "Abra Tarefas. Filtre por tipo, responsável e prazo.", link: { to: "/tasks", rotulo: "Tarefas" } },
      { texto: "Crie uma tarefa ligada a um contato ou negócio. Quem recebe é avisado." },
    ],
    onde: { to: "/tasks", rotulo: "Abrir Tarefas" },
    palavras: "tarefa atividade follow-up retorno prazo lembrete",
  },

  // Captação --------------------------------------------------------------
  {
    id: "formularios",
    capitulo: "Captação",
    titulo: "Formulários de captura",
    resumo: "Página própria ou embed no site, com origem por UTM e campos condicionais.",
    paraQue: "Transformar visitante do site ou do anúncio em contato e negócio sem digitação.",
    passos: [
      { texto: "Abra Configurações > Formulários e crie um formulário.", link: { to: "/settings/capture", rotulo: "Formulários" } },
      { texto: "Monte os campos. Um campo pode aparecer só quando outro tem certo valor." },
      { texto: "Escolha o funil e a etapa de destino e, se quiser, uma automação." },
      { texto: "Compartilhe o link público ou copie o código de embed para o site." },
    ],
    onde: { to: "/settings/capture", rotulo: "Abrir Formulários" },
    palavras: "form landing page site embed utm captura lead",
    admin: true,
  },
  {
    id: "importacao",
    capitulo: "Captação",
    titulo: "Importar de planilha ou de outro CRM",
    resumo: "CSV de qualquer CRM com de/para de colunas, ou conexão direta com HubSpot, Pipedrive, RD Station, Agendor, Kommo e Salesforce.",
    paraQue: "Trazer a base inteira sem retrabalho, com contatos, empresas, negócios e atividades ligados.",
    passos: [
      { texto: "Abra Configurações > Importação.", link: { to: "/settings/importacao", rotulo: "Importação" } },
      { texto: "Por arquivo: suba o CSV, confira o de/para das colunas e das etapas e importe. Cada linha com problema mostra o motivo." },
      { texto: "Por conexão: escolha o CRM, cole o token (Salesforce autoriza pelo card em Integrações), leia a estrutura e sincronize." },
      { texto: "Em Histórico, veja cada importação e desfaça se precisar." },
    ],
    dicas: ["Importar não dispara aviso de novo lead nem automações para cada registro. No fim chega um aviso com o resumo."],
    onde: { to: "/settings/importacao", rotulo: "Abrir Importação" },
    palavras: "csv planilha excel migração hubspot pipedrive rd station agendor kommo salesforce",
    admin: true,
  },

  // Automação -------------------------------------------------------------
  {
    id: "automacoes",
    capitulo: "Automação",
    titulo: "Automações e cadências",
    resumo: "Regras de gatilho e ação, ações por etapa do funil e sequências de mensagens.",
    paraQue: "Fazer o acompanhamento acontecer sozinho, no tempo certo.",
    passos: [
      { texto: "Abra Configurações > Automações.", link: { to: "/settings/automations", rotulo: "Automações" } },
      { texto: "Em Regras, escolha o gatilho (contato criado, etapa mudou, reunião marcada, não compareceu) e as ações." },
      { texto: "Em Funil, defina a mensagem automática de cada etapa e o que a IA pode fazer no funil." },
      { texto: "Em Cadências, monte sequências de e-mail ou WhatsApp com intervalos." },
    ],
    onde: { to: "/settings/automations", rotulo: "Abrir Automações" },
    palavras: "automação gatilho regra sequência cadência follow-up workflow",
  },
  {
    id: "campanhas",
    capitulo: "Automação",
    titulo: "Campanhas e templates do WhatsApp",
    resumo: "Disparos em massa pela API oficial, com templates aprovados pela Meta.",
    paraQue: "Falar com muitos contatos de uma vez sem risco de bloqueio.",
    passos: [
      { texto: "Abra Configurações > Campanhas, aba Templates, e crie ou sincronize os templates.", link: { to: "/settings/campaigns", rotulo: "Campanhas" } },
      { texto: "Na aba Campanhas, escolha o template, o público e o horário." },
      { texto: "Para cada variável do template, escolha o dado do contato que entra ali (nome, empresa, e-mail) ou escreva um texto fixo. A tela mostra como a mensagem vai sair." },
      { texto: "Depois do envio, a mensagem aparece na conversa do contato, no Atendimento. Quem ainda não tem conversa ganha a mensagem no histórico quando responder." },
    ],
    dicas: [
      "Templates só existem na API oficial e no Zernio. Com Evolution a tela avisa e não oferece templates.",
      "Quem cobra o disparo de template é a Meta, por mensagem entregue, no cartão cadastrado na conta do WhatsApp Business (Gerenciador de Negócios). Isso vale também quando o envio passa pelo Zernio: o saldo do Zernio não paga os templates.",
      "O WhatsApp não aceita variável vazia. Defina um texto reserva para o contato que não tem o dado escolhido; sem ele, o envio para esse contato aparece como falha.",
    ],
    onde: { to: "/settings/campaigns", rotulo: "Abrir Campanhas" },
    palavras: "disparo massa broadcast template meta aprovado variável variáveis cobrança cartão saldo zernio histórico",
  },
  {
    id: "biblioteca",
    capitulo: "Automação",
    titulo: "Biblioteca de modelos",
    resumo: "Automações, cadências e mensagens validadas em mercado, prontas para ativar.",
    paraQue: "Começar com o que já funciona e personalizar.",
    passos: [{ texto: "Abra Configurações > Biblioteca, filtre por categoria e ative um modelo.", link: { to: "/settings/library", rotulo: "Biblioteca" } }],
    onde: { to: "/settings/library", rotulo: "Abrir a Biblioteca" },
    palavras: "modelo template pronto kit",
  },

  // Análise ---------------------------------------------------------------
  {
    id: "relatorios",
    capitulo: "Análise",
    titulo: "Dashboard e lead scoring",
    resumo: "Negócios por etapa, conversão por canal, leads por origem, IA x humano, SLA e NPS, num painel só.",
    paraQue: "Saber o que está funcionando e onde agir.",
    passos: [
      { texto: "O Dashboard reúne tudo: negócios por etapa, atendimento, leads, conversão por canal, NPS e SLA, com filtro de período, responsável e canal e exportação em CSV e PDF.", link: { to: "/dashboard", rotulo: "Dashboard" } },
      { texto: "Relatórios entraram no Dashboard: quem procura Relatórios chega ao mesmo painel." },
      { texto: "Lead Scoring pontua os contatos por comportamento, e a IA soma pontos quando qualifica.", link: { to: "/lead-scoring", rotulo: "Lead Scoring" } },
    ],
    onde: { to: "/dashboard", rotulo: "Abrir Dashboard" },
    palavras: "relatório relatórios métrica kpi painel score pontuação nps sla exportar csv pdf",
  },
  {
    id: "metas",
    capitulo: "Análise",
    titulo: "Metas",
    resumo: "Metas por pessoa ou do time, com o período que você quiser e o progresso calculado sozinho a partir dos dados reais.",
    paraQue: "Combinar o que cada um precisa entregar e acompanhar sem planilha.",
    passos: [
      { texto: "Abra Metas, em Analytics no menu. No topo, escolha o período (mês, trimestre, semestre, ano ou datas livres), ande com as setas e filtre por responsável.", link: { to: "/sales-goals", rotulo: "Metas" } },
      { texto: "Clique em Nova meta. Dê um nome (opcional), escolha o que medir e o responsável: uma pessoa ou o time inteiro." },
      { texto: "O que dá para medir: receita ganha, negócios ganhos, negócios criados, ticket médio, ganhos acima de um valor, novos leads, atividades (você escolhe os tipos), taxa de ganho, conversão de lead em negócio e tempo médio de primeira resposta." },
      { texto: "Escolha o período da meta (inclusive semana) e, se quiser, filtre por funil e por origem do lead. Informe o valor da meta e salve." },
      { texto: "Cada cartão mostra realizado, alvo e progresso. O lápis edita e a lixeira exclui (pede confirmação)." },
    ],
    dicas: [
      "Receita e negócios ganhos contam pelo dia em que o negócio foi ganho, não pelo dia em que foi criado.",
      "Tempo de resposta é meta de máximo: ficar abaixo do valor é bater a meta. Sem nenhuma conversa no período, o cartão mostra Sem dados.",
      "Uma meta trimestral aparece no mês, mas mede o trimestre inteiro.",
    ],
    onde: { to: "/sales-goals", rotulo: "Abrir Metas" },
    palavras: "meta metas objetivo cota alvo vendedor responsável time período trimestre conversão ticket receita atingir bater",
  },

  // Conta e conexões -------------------------------------------------------
  {
    id: "usuarios",
    capitulo: "Conta e conexões",
    titulo: "Usuários, papéis e segurança",
    resumo: "Quem entra, o que cada um pode fazer e as regras de acesso.",
    paraQue: "Manter cada pessoa com o acesso certo.",
    passos: [
      { texto: "Abra Configurações > Usuários e clique em Convidar usuário: informe o e-mail, a permissão e a função no CRM.", link: { to: "/settings/team", rotulo: "Usuários" } },
      { texto: "Mande o link de cadastro para a pessoa. Ela cria a conta com o e-mail convidado, confirma o e-mail e entra com o acesso do convite." },
      { texto: "Na mesma página você muda papel e canais de cada pessoa, cancela convites abertos e desativa quem saiu." },
    ],
    dicas: ["Administrador configura a empresa (IA, integrações, formulários, importação). Membro atende e vende."],
    onde: { to: "/settings/team", rotulo: "Abrir Usuários" },
    palavras: "equipe usuário permissão papel admin membro convite aprovação domínio",
  },
  {
    id: "integracoes",
    capitulo: "Conta e conexões",
    titulo: "Integrações e credenciais",
    resumo: "Toda chave e conexão com serviço externo fica num card em Configurações > Integrações.",
    paraQue: "Saber num lugar só o que está conectado e o que falta.",
    passos: [
      { texto: "Abra Configurações > Integrações. Cada card mostra se está pronto.", link: { to: "/settings/integrations", rotulo: "Integrações" } },
      { texto: "Abra o card, siga o passo a passo e salve. A chave fica guardada no servidor, no cofre do banco, e não aparece de novo na tela." },
      { texto: "As telas que usam a integração (Voz, Agenda, E-mail, Importação) mostram o estado e levam ao card certo." },
    ],
    onde: { to: "/settings/integrations", rotulo: "Abrir Integrações" },
    palavras: "chave api token credencial conectar integração cofre",
    admin: true,
    atualizadoEm: "2026-10-27",
  },
  {
    id: "ia-provedor",
    capitulo: "Conta e conexões",
    titulo: "IA com chave própria (OpenAI, Anthropic ou Gemini)",
    resumo: "A IA funciona sem configurar nada. Com chave própria, ela passa a responder primeiro e a IA da plataforma fica de reserva.",
    paraQue: "Escolher o modelo, usar a conta da empresa no provedor e não parar o atendimento se o provedor falhar.",
    passos: [
      { texto: "Abra Configurações > Integrações, card IA: provedor e reserva.", link: { to: "/settings/integrations?integration=ia", rotulo: "Card IA" } },
      { texto: "Cole a chave da Anthropic (Claude), da OpenAI (GPT) ou do Google (Gemini) e salve. O link Como obter a chave mostra o passo a passo de cada provedor." },
      { texto: "O card mostra a Ordem de uso hoje. Se o primeiro provedor falhar, ficar sem crédito ou atingir o limite, a resposta sai pelo próximo da lista." },
    ],
    dicas: [
      "Só vale chave cadastrada por um administrador ativo.",
      "O uso da chave própria é cobrado pelo provedor, na conta da empresa. Para remover, use a lista de chaves no fim da página de Integrações.",
    ],
    onde: { to: "/settings/integrations?integration=ia", rotulo: "Abrir o card IA" },
    palavras: "chave própria openai gpt anthropic claude gemini google modelo provedor reserva fallback llm",
    admin: true,
  },
  {
    id: "api-webhooks",
    capitulo: "Conta e conexões",
    titulo: "API, webhooks, n8n e Make",
    resumo: "Outras ferramentas leem e escrevem no CRM, e o CRM avisa outras ferramentas.",
    paraQue: "Ligar o CRM ao ERP, ao site, ao n8n ou a qualquer sistema.",
    passos: [
      { texto: "Em Configurações > API, crie uma chave com os escopos necessários e veja a documentação e as chamadas recentes.", link: { to: "/settings/api", rotulo: "API" } },
      { texto: "Em Integrações > Webhooks, cadastre destinos para receber eventos do CRM e chaves para mandar dados para ele.", link: { to: "/settings/integrations?integration=webhooks", rotulo: "Webhooks" } },
    ],
    onde: { to: "/settings/api", rotulo: "Abrir API" },
    palavras: "api rest webhook n8n make zapier erp escopo",
    admin: true,
  },
  {
    id: "notificacoes",
    capitulo: "Conta e conexões",
    titulo: "Notificações",
    resumo: "O que cada pessoa recebe e por onde: no app, por e-mail ou pelo WhatsApp.",
    paraQue: "Ser avisado do que importa sem excesso.",
    passos: [
      { texto: "Abra Configurações > Notificações, escolha os canais de cada aviso e edite os textos.", link: { to: "/settings/notifications", rotulo: "Notificações" } },
      { texto: "O sino no topo mostra os avisos. Clique num aviso para ir ao registro." },
    ],
    onde: { to: "/settings/notifications", rotulo: "Abrir Notificações" },
    palavras: "aviso alerta sino notificação e-mail whatsapp",
  },
  // Guias da revisão de lançamento (27/10/2026) ----------------------------
  {
    id: "coach-reuniao",
    capitulo: "Vendas",
    titulo: "Coach de reunião",
    resumo: "Durante a reunião na sala do CRM, o coach acompanha a transcrição e mostra ao vendedor o checklist do playbook e dicas do momento.",
    paraQue: "Conduzir a reunião de venda sem esquecer o que importa, com uma segunda opinião em tempo real.",
    passos: [
      { texto: "Ligue a Sala de reunião e o Coach de reunião em Configurações > Recursos (os dois vêm desligados).", link: { to: "/settings/recursos", rotulo: "Recursos" } },
      { texto: "Em Configurações > Agenda > Playbooks de reunião, escreva o roteiro e o checklist por tipo de reunião e marque o padrão. Sem cadastro, vale o playbook de reunião de vendas.", link: { to: "/settings/agenda", rotulo: "Agenda" } },
      { texto: "Na sala, ligue a transcrição (chave do Deepgram em Integrações) e abra o coach pela barra. A análise roda sozinha a cada minuto de conversa; \"Analisar agora\" força uma." },
      { texto: "Só quem conduz a reunião vê o coach; o cliente e a equipe não. As dicas atendidas vão para \"Já atendidas\"." },
    ],
    dicas: [
      "O coach usa a base de conhecimento do CRM para não inventar produto ou preço.",
      "Cada análise consome a IA da empresa; o intervalo mínimo entre análises é de 20 segundos no servidor.",
    ],
    onde: { to: "/settings/agenda", rotulo: "Abrir Playbooks" },
    palavras: "coach playbook checklist dica reunião venda tempo real livecoach",
    atualizadoEm: "2026-10-28",
  },
  {
    id: "sala-reuniao",
    capitulo: "Vendas",
    titulo: "Sala de reunião por vídeo",
    resumo: "Reunião por vídeo dentro do CRM: o cliente entra por um link, sem conta, e espera você admitir.",
    paraQue: "Fazer a reunião de venda sem sair do CRM e sem Meet ou Teams.",
    passos: [
      { texto: "Ligue a Sala de reunião em Configurações > Recursos (ela vem desligada; tem custo de terceiros).", link: { to: "/settings/recursos", rotulo: "Recursos" } },
      { texto: "Em Integrações > Sala de reunião, cadastre a URL, a API Key e o API Secret do LiveKit Cloud. A chave do Deepgram é para a transcrição, que chega na próxima etapa.", link: { to: "/settings/integrations?integration=sala", rotulo: "Integrações" } },
      { texto: "Na Agenda, em qualquer reunião marcada, clique em \"Criar sala do CRM\". No negócio, o mesmo botão cria uma sala avulsa.", link: { to: "/agenda", rotulo: "Agenda" } },
      { texto: "Copie o link do convidado e mande ao cliente. Ele é mostrado uma vez; se perder, use \"Novo convite\" na sala." },
      { texto: "Na hora, abra a sala, clique em Iniciar reunião e admita o convidado no painel de participantes." },
      { texto: "Na barra da sala, ligue a transcrição (precisa da chave do Deepgram) e, se quiser, a gravação de áudio. Todos veem o aviso." },
      { texto: "Ao encerrar, a ata e as tarefas aparecem no negócio; na página da sala ficam a ata, a gravação e a transcrição completa." },
    ],
    dicas: [
      "O convite vence 1 hora depois do fim previsto da reunião (ou 3 horas depois de criado, numa sala avulsa).",
      "Encerrar a reunião cancela o convite; ninguém entra depois.",
    ],
    onde: { to: "/agenda", rotulo: "Abrir Agenda" },
    palavras: "vídeo videochamada livekit deepgram reunião online link convidado sala de espera",
    atualizadoEm: "2026-10-28",
  },
  {
    id: "primeiro-acesso",
    capitulo: "Primeiros passos",
    titulo: "Primeiro acesso depois do remix",
    resumo: "Publicar, criar o administrador e deixar o CRM pronto para a equipe.",
    paraQue: "Cada remix é uma instalação nova, com banco e login próprios. Esta é a ordem que não pode ser invertida.",
    passos: [
      { texto: "Publique o projeto na Lovable (botão Publish). A Lovable só grava o ambiente na primeira publicação." },
      { texto: "Abra o endereço publicado (não a prévia do editor) e crie a conta do administrador. O primeiro cadastro vira o dono da instalação e entra direto, sem confirmar e-mail." },
      { texto: "Siga o assistente: ele pergunta o que você quer usar e configura empresa, IA, funil e canal. Tudo pode ser pulado e refeito depois.", link: { to: "/settings/inicio", rotulo: "Primeiros passos" } },
      { texto: "Conecte um canal de atendimento e mande uma mensagem de teste.", link: { to: "/settings/integrations?integration=channels", rotulo: "Canais" } },
      { texto: "Convide a equipe em Configurações > Usuários.", link: { to: "/settings/team", rotulo: "Usuários" } },
    ],
    dicas: [
      "Se o agente da Lovable pedir o valor de um secret depois do remix, clique em Skip: toda chave entra pelas telas do CRM.",
      "Não compartilhe o link publicado antes de criar a conta do administrador.",
    ],
    onde: { to: "/settings/inicio", rotulo: "Abrir Primeiros passos" },
    palavras: "remix publicar publish instalação administrador primeiro acesso lovable",
    admin: true,
    atualizadoEm: "2026-10-27",
  },
  {
    id: "custos",
    capitulo: "Primeiros passos",
    titulo: "Custos e créditos: o que é cobrado e por quem",
    resumo: "O CRM não cobra por usuário. A IA e os provedores de canal têm cobrança própria.",
    paraQue: "Saber antes de ligar o atendimento quem paga cada parte.",
    passos: [
      { texto: "Sem chave de IA própria, a IA usa o gateway da Lovable e consome os créditos do workspace onde a instalação mora." },
      { texto: "Com chave da Anthropic, da OpenAI ou do Google Gemini cadastrada, o custo vai direto para o provedor, na sua conta.", link: { to: "/settings/integrations?integration=ia", rotulo: "IA: provedor e reserva" } },
      { texto: "Zernio, Meta (WhatsApp Business), Twilio, ElevenLabs, Resend e Nylas cobram à parte, cada um no próprio painel." },
      { texto: "Template do WhatsApp é cobrado pela Meta, no cartão da conta do WhatsApp Business, mesmo quando o envio passa pelo Zernio. Recarregar o saldo do Zernio não paga os disparos." },
      { texto: "Evolution precisa de um servidor próprio; o custo é o da hospedagem." },
      { texto: "O que você não usa pode ficar desligado em Configurações > Recursos: não gera custo nem pendência.", link: { to: "/settings/recursos", rotulo: "Recursos" } },
    ],
    onde: { to: "/settings/integrations", rotulo: "Abrir Integrações" },
    palavras: "custo crédito créditos cobrança preço quanto custa lovable gateway chave própria",
    atualizadoEm: "2026-10-27",
  },
  {
    id: "zernio",
    capitulo: "Atendimento",
    titulo: "Zernio passo a passo (WhatsApp, Instagram, Telegram)",
    resumo: "Uma conta Zernio liga vários canais na mesma caixa de atendimento.",
    paraQue: "Atender WhatsApp, Instagram, Messenger e Telegram sem servidor próprio.",
    passos: [
      { texto: "Crie a conta em zernio.com e entre no painel." },
      { texto: "Copie a API Key (Dashboard > API Keys) e o Profile ID (Dashboard > Profiles)." },
      { texto: "No CRM, abra Configurações > Integrações > Canais > Adicionar canal > Zernio e cole os dois. O CRM cadastra o webhook sozinho; a chave fica no cofre.", link: { to: "/settings/integrations?integration=channels", rotulo: "Canais" } },
      { texto: "Na aba Canais do Zernio, clique em Conectar no WhatsApp ou no Instagram e faça o login na janela do Zernio." },
      { texto: "Mande uma mensagem de teste do seu celular: ela aparece no Atendimento em alguns segundos.", link: { to: "/whatsapp", rotulo: "Atendimento" } },
      { texto: "Se o canal cair, o CRM avisa os administradores e mostra Reconectar: é o mesmo login de novo." },
    ],
    dicas: ["Os canais do Zernio além do WhatsApp são um recurso opcional: ligue em Configurações > Recursos."],
    onde: { to: "/settings/integrations?integration=channels", rotulo: "Abrir Canais" },
    palavras: "zernio api key profile id instagram telegram messenger conectar reconectar",
    admin: true,
    atualizadoEm: "2026-10-27",
  },
  {
    id: "meta",
    capitulo: "Atendimento",
    titulo: "API oficial da Meta passo a passo",
    resumo: "WhatsApp Business pela Meta: número verificado, templates aprovados e campanhas.",
    paraQue: "Disparar campanhas e atender pelo número oficial da empresa.",
    passos: [
      { texto: "Entre no Business Manager com o perfil que administra a empresa. Perfil errado é a causa mais comum de travar aqui." },
      { texto: "Em developers.facebook.com, crie o app (tipo Empresa), adicione o produto WhatsApp e anote o Phone Number ID e o WhatsApp Business Account ID." },
      { texto: "Gere um token permanente por um usuário de sistema e copie o App Secret do app." },
      { texto: "No CRM, abra Canais > Adicionar canal > Meta, cole os dados e verifique. A tela mostra a URL e o token de verificação do webhook.", link: { to: "/settings/integrations?integration=channels", rotulo: "Canais" } },
      { texto: "No painel da Meta, cole a URL e o token de verificação e assine o evento messages. O canal só fica Conectado depois dessa verificação." },
      { texto: "Cadastre e aprove os templates: fora da janela de 24 horas o WhatsApp só entrega template aprovado.", link: { to: "/settings/campaigns", rotulo: "Campanhas > Templates" } },
    ],
    onde: { to: "/settings/integrations?integration=channels", rotulo: "Abrir Canais" },
    palavras: "meta facebook business manager phone number id token app secret webhook template api oficial",
    admin: true,
    atualizadoEm: "2026-10-27",
  },
  {
    id: "evolution",
    capitulo: "Atendimento",
    titulo: "Evolution passo a passo (QR code)",
    resumo: "Servidor Evolution próprio, pareado pelo QR code do celular.",
    paraQue: "Começar rápido com um número existente, sem templates.",
    passos: [
      { texto: "Tenha o servidor Evolution no ar e a chave global (a mesma que abre o Manager, variável AUTHENTICATION_API_KEY)." },
      { texto: "No CRM, abra Canais > Adicionar canal > Evolution, informe o endereço do servidor e a chave e liste as instâncias. Use o mesmo nome de instância do servidor.", link: { to: "/settings/integrations?integration=channels", rotulo: "Canais" } },
      { texto: "Leia o QR code com o WhatsApp do celular. A tela muda para Conectada sozinha." },
      { texto: "Clique em Testar conexão e mande um oi do celular: a conversa aparece no Atendimento.", link: { to: "/whatsapp", rotulo: "Atendimento" } },
    ],
    dicas: ["Disparo em massa pelo Evolution tem risco alto de bloqueio do número. Para campanha, use a API oficial da Meta ou o Zernio."],
    onde: { to: "/settings/integrations?integration=channels", rotulo: "Abrir Canais" },
    palavras: "evolution qr code instância servidor chave global pareamento",
    admin: true,
    atualizadoEm: "2026-10-27",
  },
  {
    id: "canal-caiu",
    capitulo: "Atendimento",
    titulo: "O canal caiu: como saber e o que fazer",
    resumo: "Onde ver o estado de cada número e como reconectar em cada provedor.",
    paraQue: "Voltar a atender rápido quando as mensagens param de chegar.",
    passos: [
      { texto: "Sintomas: a IA parou de responder, as conversas pararam de entrar, o número aparece como Desconectada ou Precisa reconectar." },
      { texto: "Veja o estado real em Configurações > Integrações > Saúde das conexões: última mensagem recebida e enviada por número e o botão Testar agora.", link: { to: "/settings/integrations?integration=saude", rotulo: "Saúde das conexões" } },
      { texto: "Evolution: o celular saiu da sessão ou ficou sem internet. Abra Canais e leia o QR code de novo." },
      { texto: "Meta: o token venceu ou o webhook foi desligado. Refaça a verificação em Canais > Meta." },
      { texto: "Zernio: a sessão caiu do lado do Zernio. Clique em Reconectar na aba Canais do Zernio. O CRM avisa os administradores quando isso acontece." },
      { texto: "Mensagens que chegaram durante a queda entram quando o provedor reenviar; o que não foi reenviado não volta." },
    ],
    onde: { to: "/settings/integrations?integration=channels", rotulo: "Abrir Canais" },
    palavras: "caiu desconectou desconectado parou de responder reconectar sessão qr code",
    atualizadoEm: "2026-10-27",
  },
  {
    id: "convidar-equipe",
    capitulo: "Conta e conexões",
    titulo: "Convidar e organizar a equipe",
    resumo: "Entrada só por convite, com permissão e função definidas antes.",
    paraQue: "Dar acesso certo a cada pessoa sem cadastro aberto.",
    passos: [
      { texto: "Em Configurações > Usuários, clique em Convidar usuário: informe o e-mail, a permissão (Administrador ou Membro) e a função no CRM (Vendedor, Gerente ou Diretor).", link: { to: "/settings/team", rotulo: "Usuários" } },
      { texto: "Mande o link de cadastro pelo WhatsApp. O convite não depende de e-mail automático e vale 7 dias." },
      { texto: "A pessoa cria a conta com o e-mail convidado, confirma o e-mail e entra já com o acesso do convite." },
      { texto: "Marque os canais que cada pessoa atende e, se quiser, ligue Distribuir leads em rodízio." },
      { texto: "Quem tem a função Vendedor vê só os leads de que é responsável. Gerente, Diretor e Administrador veem a empresa inteira." },
    ],
    dicas: ["Quem tenta criar conta sem convite recebe o aviso para pedir o convite ao administrador."],
    onde: { to: "/settings/team", rotulo: "Abrir Usuários" },
    palavras: "convite convidar equipe usuário vendedor gerente diretor permissão papel carteira",
    admin: true,
    atualizadoEm: "2026-10-27",
  },
];
