# Implantação do Flow CRM no cliente

Guia para quem instala o Flow CRM numa empresa. Cada cliente recebe uma instalação própria (um remix), com banco, login, functions e endereço próprios. Não existe conta compartilhada entre clientes.

Tempo total de uma instalação com WhatsApp pelo Evolution: cerca de 1 hora, sem contar a criação das contas de terceiros.

## 1. Antes do remix: o que pedir ao cliente

Separe com o cliente, antes de começar, as contas que ele vai usar. Nenhuma é obrigatória para o CRM abrir; cada uma liga um pedaço.

| Para quê | Conta necessária | Quem paga |
|---|---|---|
| WhatsApp (escolha um) | servidor **Evolution** próprio (URL + chave global), ou **app da Meta** com WhatsApp Business (API oficial), ou conta **Zernio** (também cobre Instagram, Messenger e Telegram) | cliente |
| IA da agente | chave da **Anthropic**, **OpenAI** ou **Google Gemini** (opcional, ver seção 7) | cliente |
| E-mail da empresa | conta **Resend** com domínio verificado | cliente |
| E-mail de cada vendedor | projeto no **Google Cloud** com OAuth do Gmail | cliente |
| Voz da agente e ligações | **ElevenLabs** (voz) e **Twilio** (número de telefone) | cliente |
| Agenda | **Nylas** (Google Calendar e Outlook) ou **Cal.com** | cliente |

## 2. Ordem da instalação

A ordem importa. Os três primeiros passos não podem ser invertidos.

1. **Remix** do projeto original na conta da Lovable onde a instalação vai morar (a sua ou a do cliente; ver seção 8).
   - Logo depois do remix, o agente da Lovable pergunta o que fazer primeiro ("What would you like to do first?"). Clique em **Pular**: a instalação já vem completa, e o administrador é criado pela tela no passo 3, nunca pelo agente nem com e-mail genérico.
2. **Publicar** (botão Publish da Lovable). A Lovable só grava o ambiente na primeira publicação. Antes disso o app mostra a tela "não está ligado ao banco".
3. **Abrir o app publicado e criar o administrador na hora.** A primeira conta criada vira a dona da instalação (a tela abre direto em "Primeiro acesso"). Não compartilhe o link antes de criar essa conta.
   - No primeiro acesso, o app recria sozinho o que o remix não copia: agendamentos, segredo interno, tempo real e biblioteca de modelos.
   - O primeiro login do administrador no endereço publicado também registra esse endereço para os links das notificações e do formulário embutido. Abra pelo endereço final (o `.lovable.app` publicado ou o domínio do cliente), não pela prévia do editor.
4. **Onboarding**: o assistente abre sozinho para o administrador. A segunda etapa, **Recursos**, pergunta o que o cliente quer usar: o núcleo do CRM (contatos, negócios, tarefas, agenda, produtos, equipe, dashboard) funciona sem chave nenhuma, e cada módulo opcional (WhatsApp com IA, outros canais pelo Zernio, e-mail, agenda conectada, voz, campanhas, automações, formulários, importação de outro CRM, API e webhooks, lead scoring, biblioteca) pode ficar desligado. O que estiver desligado some do menu e do status da conta; liga e desliga depois em **Configurações > Recursos**, sem apagar nada. As etapas seguintes (IA, Canal, Voz, E-mail) só aparecem para os módulos ligados. Só a etapa **Canal** é essencial para a IA atender; todas podem ser puladas e refeitas em Configurações > Primeiros passos.
5. **Canal de atendimento** conectado e testado (seção 4).
6. **Equipe**: convide os usuários (seção 5).
7. **Conexões com outras soluções** (seção 6).
8. **Domínio do cliente**, se houver (seção 9).

## 3. Onde cada chave entra

Toda credencial de serviço externo é cadastrada em **Configurações > Integrações**, um card por serviço. As chaves ficam no cofre do banco (Vault) da instalação, nunca no código, e isso vale também para Evolution, Meta e Zernio: a chave entra pela tela, vai para o cofre e não volta ao navegador. Não é preciso cadastrar segredo na Lovable. Se a Lovable pedir "Update the value of the secret X" depois do remix, clique em **Skip**.

| Card em Configurações > Integrações | O que preencher |
|---|---|
| IA: provedor e reserva | chave da Anthropic, OpenAI ou Google Gemini. Só vale chave cadastrada por administrador ativo. |
| Canais de atendimento | Evolution: URL do servidor e chave global (a mesma do `/manager`, variável `AUTHENTICATION_API_KEY`), depois parear o QR. Meta: Phone Number ID, Business Account ID, Access Token e App Secret. Zernio: API Key e Profile ID. |
| ElevenLabs | chave da ElevenLabs (voz da agente e ligações) |
| Ligações por telefone: Twilio | Account SID e Auth Token |
| E-mail (Resend e Gmail) | chave do Resend; para o Gmail, Client ID e Client Secret do Google Cloud. A tela mostra a **URI de redirecionamento** para colar no Google Cloud Console, caractere por caractere. |
| Agendamento: Cal.com | link do Cal.com; a tela mostra a URL e o secret do webhook para colar no Cal.com (Settings > Developer > Webhooks, evento "Booking created") |
| Calendário: Nylas | Client ID e API Key; a URL de retorno aparece no card |
| Conectividade ERP | token e ações do ERP; URL de entrada aparece no card |
| Salesforce | Client ID e Client Secret do app conectado (para importar de outro CRM) |
| Webhooks | destinos de saída e chaves de entrada (seção 6) |
| Disparo WhatsApp (API oficial) | URL do endpoint de listas e chave criada no Disparo; aparece só com o módulo Campanhas ligado |
| Proposta e assinatura: Fecha+ e Assina.ai | URL do endpoint `proposal-inbound` e chave criada no Fecha+. No Fecha+ e no Assina.ai, cadastre a URL de entrada do CRM com `?token=` (chave de Webhooks) para o aceite e a assinatura voltarem |
| Sala de reunião: LiveKit e Deepgram | URL (`wss://…livekit.cloud`), API Key e API Secret do LiveKit Cloud; chave do Deepgram para a transcrição (próxima etapa). Aparece só com o módulo Sala de reunião ligado em Recursos |

## 4. Testar o canal antes de entregar

- **Evolution**: conectar, parear o QR, mandar "oi" do celular (a conversa aparece no inbox em até 10 s) e responder pelo inbox.
- **Meta**: no painel da Meta, colar a URL e o token de verificação que a tela mostra e assinar `messages`. O canal só fica "Conectado" depois da verificação. Mandar mensagem do celular e responder.
- **Zernio**: salvar API Key e Profile ID (a tela só conclui se o Zernio aceitar o webhook), conectar cada canal pelo login do Zernio e testar cada um.
- Com a IA ligada, ela responde dentro do horário de atendimento configurado.

Só o administrador conecta ou troca o canal.

## 5. Equipe e acesso

- O primeiro cadastro vira administrador e entra direto, sem confirmar e-mail.
- Depois dele, **o cadastro é só por convite**. Em **Configurações > Usuários > Convidar usuário**, informe o e-mail, a permissão (Administrador ou Membro) e a função no CRM (Vendedor, Gerente ou Diretor), e mande o link de cadastro para a pessoa.
- A pessoa cria a conta com o e-mail convidado, confirma o e-mail e, no primeiro login, já entra com o acesso do convite. O convite vale 7 dias e pode ser cancelado na mesma tela.
- Quem tenta criar conta sem convite recebe o aviso para pedir o convite ao administrador.

### Carteira de cada vendedor

Quem tem a função **Gerente** vê a própria carteira e a das pessoas que apontam para ele na coluna "Gerente" de Configurações > Usuários (só administrador define), mais os leads ainda sem responsável (conversa ou negócio sem dono só quando o contato também é do time ou sem dono). Vale para as mesmas 23 tabelas da carteira do vendedor, inclusive mensagens, e-mails, ligações e reuniões. **Diretor** e administrador veem tudo; **Vendedor** só o seu.

- Quem tem a função **Vendedor** vê só os leads de que é responsável e o que pende deles: negócios, conversas, tarefas, reuniões, ligações e e-mails. O Dashboard dele conta só a carteira dele. Administrador, Gerente e Diretor veem a empresa inteira.
- O responsável aparece na coluna "Responsável" de Contatos e é escolhido no cadastro do contato. Trocar o responsável do contato leva junto os negócios abertos dele.
- Lead que o vendedor cria fica com ele.
- Lead que chega sozinho (WhatsApp, formulário, outra solução) segue a opção **Configurações > Usuários > Distribuir leads em rodízio**:
  - desligada (padrão): chega sem responsável e nenhum vendedor vê até o administrador ou o gerente atribuir;
  - ligada: vai para o vendedor ativo que recebeu lead há mais tempo.

## 6. Webhooks de entrada (outras soluções mandando para o CRM)

Outras soluções (TypeFlow, AssinaAí, n8n, Make) mandam leads e eventos para o CRM por uma URL única:

```
POST https://<projeto>.supabase.co/functions/v1/webhook-inbound
Authorization: Bearer fcrm_...
```

1. Em **Configurações > Integrações > Webhooks**, clique em **Criar chave**, uma por solução. A chave `fcrm_...` aparece uma vez só: copie na hora.
2. Cole a URL e a chave na tela de integração da outra solução.
3. Mande um teste. Toda chamada aparece no log da mesma tela, com o que chegou e o que o CRM respondeu.

O corpo pode ser uma ação (`{ "action": "contact.upsert", "data": {...} }`), um evento (`{ "event": "contract.signed", "data": {...} }`), a linha plana de um lead (vira `lead.created`) ou uma **lista** desses itens (o TypeFlow manda assim, até 100 por chamada). O contrato completo, com todas as ações e respostas, está em `WEBHOOKS.md`.

Para o CRM mandar eventos para fora (negócio ganho, contato criado), cadastre um **destino** na mesma tela e use o botão Testar.

## 7. Quem paga a IA

Sem chave própria cadastrada no card "IA: provedor e reserva" (Configurações > Integrações), a IA usa a da Lovable (`LOVABLE_API_KEY`) e o custo vai para o **workspace da Lovable onde a instalação mora**. Combine com o cliente antes: se a instalação fica no seu workspace e o cliente não cadastra chave, quem paga a IA é você.

## 8. Onde fica a instalação e quem tem acesso

- **Lovable**: o remix leva banco, login, functions e hospedagem. Ele pode ficar no workspace do cliente (ele paga e é dono) ou no seu (você mantém e repassa o custo).
- **GitHub**: conecte pela tela da Lovable (Configurações > Git). O arquivo `.env` precisa ir para o repositório (o `.gitignore` já está certo). Defina quem tem acesso ao repositório do cliente.
- Remova a pasta `.agents` (regras para IA do time) antes de entregar o repositório ao cliente final.

## 9. Domínio do cliente e endereço dos links

O endereço usado nos links das notificações e no formulário embutido (`app_url`) é gravado uma vez, no primeiro login de administrador no endereço publicado. Ele não muda sozinho depois (antes qualquer visitante conseguia trocar esse endereço; agora não).

Para trocar o endereço, por exemplo ao ligar o domínio do cliente, o administrador abre **Configurações > Geral > Endereço do app** e grava o endereço novo (`https://crm.cliente.com.br`, só `https://`, sem prévia da Lovable).

Alternativa fixa, para quem prefere variável: na Lovable, em Cloud > Secrets, crie o secret `APP_URL` com o endereço e abra o app uma vez. Enquanto o secret existir, ele vence o campo da tela.

## 10. Marca

Nome e logo do produto ficam em `src/config/marca.ts` (sidebar e login). Os arquivos que não leem esse arquivo precisam ser trocados junto:

- `index.html`: `<title>`, `description`, `og:*`, `twitter:*` e `apple-mobile-web-app-title`;
- `public/manifest.webmanifest`: `name`, `short_name` e `description`;
- ícones em `public/`: `favicon.svg`, `favicon.ico`, `apple-touch-icon.png`, `pwa-192.png`, `pwa-512.png`, `pwa-maskable-512.png` e `pwa-icon.svg`;
- depois de trocar ícones, suba a versão do cache em `public/sw.js` (`flowcrm-v3` para `flowcrm-v4`).

Enquanto a logo do produto não chega, aparece um símbolo neutro (funil em navy).

## 11. Manutenção

- **O remix é uma cópia independente.** Correção feita no projeto original não chega à instalação do cliente. Para levar uma correção, refaça pelo chat da Lovable do cliente ou pelo GitHub dele.
- **`git push` não publica as functions**, e o botão Publish também não. Depois de mudar algo em `supabase/functions`, peça ao agente da Lovable para fazer o deploy das functions alteradas e confira se a versão no ar mudou.
- **Mudança de banco** vai como arquivo novo em `supabase/migrations` e precisa ser aplicada pela Lovable (peça ao agente para rodar a migration).
- Refazer o onboarding ou carregar dados de demonstração: Configurações > Primeiros passos.
- Teste mensal rápido: mandar uma mensagem pelo canal, conferir o log de webhooks e abrir o inbox.

### Sala de reunião (módulo opcional, desligado por padrão)

A sala por vídeo dentro do CRM (`/reuniao/:id` para a equipe, `/r/:token` para o cliente) usa o LiveKit Cloud da organização: as chaves entram pelo card de Integrações e nunca chegam ao navegador. O cliente entra por um link de convite de uso próprio (32 bytes aleatórios; o banco guarda só o hash), que vence 1 hora depois do fim previsto da reunião e que o anfitrião pode trocar ou cancelar. Ele fica na sala de espera até o anfitrião admitir.

- **Transcrição ao vivo**: só o anfitrião liga, pela barra da sala; o áudio de todos passa pelo navegador dele até a function `meeting-transcribe`, que fala com o Deepgram (chave do Deepgram no card de Integrações) e grava os trechos. Todo mundo na sala vê "Esta reunião está sendo transcrita".
- **Gravação**: só áudio (OGG), pelo Egress do LiveKit, que exige plano pago no LiveKit Cloud. O arquivo vai para o bucket privado `meeting-recordings` e só membro da organização abre, por link de 10 minutos. Para o arquivo chegar e a ata sair sozinha quando a sala fechar, cadastre no LiveKit (Settings > Webhooks) o endereço `https://<projeto>.supabase.co/functions/v1/meeting-livekit-webhook`, que aparece no card.
- **Ata e tarefas**: ao encerrar, a function `meeting-wrapup` gera a ata com a IA (resumo, decisões, objeções, próximos passos, itens de ação), grava como atividade "Reunião" no negócio, cria uma tarefa por item de ação para o anfitrião e atualiza a memória do lead e o BANT do negócio. Sem transcrição não há ata.
- **Briefing**: no lobby da sala, "Gerar briefing" resume o que o CRM sabe do contato, do negócio e das conversas, sem inventar.
- **Coach de reunião** (módulo próprio, desligado por padrão, só com a sala ligada): com a transcrição ligada, o painel do coach mostra ao anfitrião o checklist do playbook avaliado e dicas do momento, a cada minuto de conversa ou por "Analisar agora". Playbooks por tipo de reunião em Configurações > Agenda > Playbooks de reunião (admin); sem cadastro, vale o padrão de reunião de vendas. O coach lê a base de conhecimento do CRM para não inventar produto ou preço; cada análise consome a IA da empresa.
- Custos: LiveKit por minuto de participante depois da franquia (e plano pago para gravar); Deepgram por minuto transcrito; a IA da ata usa a chave da organização ou os créditos do projeto. Para desligar tudo: Configurações > Recursos > Sala de reunião.

### Simulador de integrações (só para testes)

A function `integration-sandbox` finge o Evolution, o Resend, os CRMs de origem e o destino de webhook para o hard smoke (`npm run test:hard`). Ela só responde onde o segredo `integration_sandbox` existe no Vault com o valor `ligada`; em produção e em todo remix ela responde 404 e não toca no banco. Para rodar os testes num projeto de teste, no SQL dele:

```sql
select public.set_secret('integration_sandbox', 'ligada', 'Simulador do hard smoke');
```

Para desligar: `select public.delete_secret('integration_sandbox');`.

## 12. Checklist da entrega

- [ ] Publicado e aberto pelo endereço final.
- [ ] Administrador criado pelo cliente (ou entregue com troca de senha).
- [ ] Onboarding concluído, com o Canal conectado e testado.
- [ ] Chaves de IA, e-mail e agenda cadastradas, se contratadas.
- [ ] Equipe convidada em Configurações > Usuários.
- [ ] Conexões com as outras soluções testadas no log de webhooks.
- [ ] Decidido quem paga a IA e onde a instalação mora.
- [ ] Pasta `.agents` removida do repositório do cliente.
