# Webhooks do FlowCRM

Contrato para conectar o FlowCRM às outras soluções do Viver de IA, ao n8n, ao Make ou a qualquer sistema com HTTP.
Configuração pela tela: **Configurações > Integrações > Webhooks**.

## Enviar: FlowCRM chama a sua URL

Cada destino tem nome, URL, lista de eventos e um secret próprio. Uma empresa pode ter quantos destinos quiser.

### Requisição

```
POST <url do destino>
Content-Type: application/json
User-Agent: FlowCRM-Webhooks/1.0
X-FlowCRM-Event: deal.won
X-FlowCRM-Event-Id: 6f1c...   (igual ao "id" do corpo; use para ignorar repetição)
X-FlowCRM-Delivery: 9a2b...   (muda a cada entrega, inclusive no reenvio)
X-FlowCRM-Timestamp: 1789420000
X-FlowCRM-Signature: sha256=<hex>
```

```json
{
  "id": "6f1c...",
  "event": "deal.won",
  "org_id": "46f7...",
  "occurred_at": "2026-09-14T20:40:00.000Z",
  "source": "flowcrm",
  "data": {
    "deal": { "id": "...", "title": "Plano anual", "value": 4500, "status": "won", "stage": { "id": "...", "name": "Fechamento" } },
    "contact": { "id": "...", "name": "Maria Souza", "email": "maria@empresa.com", "whatsapp": "5511999998888", "company": { "name": "Empresa X" } }
  }
}
```

### Como conferir a assinatura

`X-FlowCRM-Signature` é `sha256=` seguido do HMAC-SHA256 em hexadecimal de `"<X-FlowCRM-Timestamp>.<corpo cru>"`, com o secret do destino.
Use o corpo exatamente como chegou (antes de fazer parse). Recuse timestamps com mais de 5 minutos de diferença.

```js
import { createHmac, timingSafeEqual } from "node:crypto";

function assinaturaValida(secret, timestamp, corpoCru, cabecalho) {
  const esperado = "sha256=" + createHmac("sha256", secret).update(`${timestamp}.${corpoCru}`).digest("hex");
  return esperado.length === cabecalho.length && timingSafeEqual(Buffer.from(esperado), Buffer.from(cabecalho));
}
```

### Eventos

| Evento | Quando | `data` |
|---|---|---|
| `contact.created` | contato novo | `contact` |
| `contact.updated` | nome, e-mail, telefone, empresa, status ou campos extras mudaram | `contact` |
| `deal.created` | negócio novo | `deal`, `contact` |
| `deal.stage_changed` | negócio mudou de etapa | `deal`, `contact`, `previous_stage` |
| `deal.won` / `deal.lost` | negócio ganho ou perdido | `deal`, `contact` |
| `activity.created` | tarefa, reunião, ligação, nota ou e-mail registrado | `activity`, `contact` |
| `message.received` | mensagem recebida em qualquer canal | `message`, `conversation`, `contact` |
| `nps.submitted` | cliente respondeu o NPS | `nps` (com `category`: promoter, passive, detractor), `contact` |
| `ping` | botão Testar | `message` |

Assinar `*` recebe todos, inclusive eventos criados no futuro. Dados de demonstração nunca são enviados.

O `deal` leva `stage` (`id`, `name`, `win_probability`), `pipeline` (`id`, `name`, o funil da etapa), `owner` (`id`, `name`, `email`) e `custom_fields`, além dos campos de valor e status.

### Formato do Painel Preditivo de Metas

O destino pode trocar o formato para **Painel Preditivo de Metas**. Aí o corpo sai no formato que o `receive-crm-webhook` do painel já entende, sem n8n no meio:

```json
{
  "event_type": "deal.created",
  "deal": {
    "external_id": "<id do negócio>",
    "user_email": "<e-mail do responsável>",
    "title": "Apto Jardins",
    "stage": "visita",
    "value": 850000,
    "lead_origin": "whatsapp",
    "segment": "alto_padrao",
    "client_gender": "feminino",
    "closed_at": "só em fechamento"
  }
}
```

- Eventos: `deal.created`, `deal.stage_changed` e `deal.won` (vira `deal.closed`). Negócio perdido não vai, porque o painel não tem esse status.
- `stage`: pelo nome da etapa (lead, contato/qualificação, visita/reunião, proposta/negociação, fechamento) e, se o nome não disser nada, pela probabilidade de ganho da etapa. Ganho é sempre `fechamento`.
- `lead_origin` vem da origem do contato; `segment` do campo extra `segment` do negócio; `client_gender` e `client_age_range` dos campos extras `gender` e `age_range` do contato.
- O secret do destino vai em `x-webhook-secret` (os headers X-FlowCRM continuam indo).
- O painel acha o corretor pelo `user_email`: **negócio sem responsável, ou com responsável sem usuário no painel, é recusado lá** (`corretor_not_found`).
- O botão Testar manda um negócio vazio: o painel registra e responde 422 `corretor_not_found`, que o FlowCRM mostra como conexão ok (secret errado seria 401).

### Resposta, novas tentativas e reenvio

- Sucesso é qualquer **2xx em até 10 segundos**. Responda rápido e processe depois, se precisar.
- Qualquer outra coisa agenda nova tentativa em **1 min, 5 min, 30 min, 2 h e 12 h**. Depois da sexta falha a entrega fica como falha, com o status e o começo da resposta do destino.
- Na tela dá para ver as últimas entregas, testar o destino e reenviar uma entrega que falhou.
- A mesma ocorrência pode chegar mais de uma vez (reenvio, rede). Use `X-FlowCRM-Event-Id` para ignorar repetição.

## Receber: a sua solução chama o FlowCRM

### Requisição

```
POST https://<projeto>.supabase.co/functions/v1/webhook-inbound
Authorization: Bearer fcrm_...        (ou x-webhook-token: fcrm_...)
Content-Type: application/json
Idempotency-Key: <id único da ocorrência>   (opcional, recomendado)
```

Solução que não consegue mandar header (InstaReply, AssinaAí e a maioria dos "webhooks de saída" só pedem a URL) manda a chave na própria URL:

```
POST https://<projeto>.supabase.co/functions/v1/webhook-inbound?token=fcrm_...
```

Os dois caminhos valem a mesma coisa. Prefira o header quando puder: URL costuma ficar em log de proxy e em tela de configuração.

A chave é criada na tela, uma por solução, e aparece **uma única vez** (o banco guarda só o hash). A tela mostra, nesse momento, a URL já com `?token=` para copiar. Revogar a chave recusa as chamadas na hora.

O corpo pode vir de quatro jeitos:

1. **Ação do CRM**: `{ "action": "contact.upsert", "data": { ... } }`
2. **Evento**, no mesmo envelope da saída: `{ "event": "contract.signed", "id": "...", "data": { ... } }`. Sem `Idempotency-Key`, o `id` do envelope é usado como chave de idempotência.
3. **Plano**, sem `action` nem `event`: tratado como `lead.created`. Serve para quem só sabe mandar a linha do lead.
4. **Lista** de até 100 objetos em qualquer um dos formatos acima (é como o TypeFlow manda o lote do cron). Cada item é processado e registrado à parte. A chave de idempotência de cada item é o `id` do próprio item; com `Idempotency-Key` no header, vira `<header>:<posição>`. A resposta é sempre 200 com o resumo: `{ "ok": false, "total": 3, "inserted": 2, "failed": 1, "results": [{ "index": 0, "http_status": 200, ... }] }`. `inserted` conta os novos e os repetidos.

### Quem é o contato

O FlowCRM procura o contato pelo **e-mail**, se não achar pelo **telefone** (só dígitos; número brasileiro sem DDI ganha 55) e, por fim, pelo **usuário do Instagram**. Basta um dos três para criar o contato.
Os dados podem vir em `data`, `data.contact`, `data.lead`, `data.customer`, `data.cliente`, `data.patient` ou `data.signers[0]`.
Campos aceitos: `email`, `phone`/`telefone`/`whatsapp`/`celular`, `instagram_user`/`instagram_username` (com ou sem `@`; fica em `custom_fields.instagram`, é um por organização e, uma vez gravado, não é trocado pelo webhook), `name`/`nome` (ou `first_name` e `last_name`), `company`/`empresa`/`nome_empresa`, `tags`, `source`/`origem`, `custom_fields`.

### Ações e eventos

| Nome | Sinônimos aceitos | O que faz |
|---|---|---|
| `lead.created` | `lead.captured`, `lead.qualified`, `dm.sent`, `dm.received`, corpo plano | cria ou completa o contato e garante um negócio aberto; grava a origem de mídia (`data.utm`, `data.ad`, `utm_*`, `gclid`, `fbclid`, `referrer`, `page_url`) no primeiro toque e o negócio herda (ver "Gestor de Tráfego Subido"). Com `pipeline` (ver "Funil de destino"), o negócio nasce naquele funil |
| `contact.upsert` | `contact.created`, `contact.updated` | cria ou atualiza o contato, sobrescrevendo os campos enviados |
| `deal.create` | `deal.created` | cria negócio (`title`, `value`, `stage` pelo nome, `pipeline` pelo nome ou id) |
| `deal.update` | `deal.updated`, `deal.stage_changed`, `deal.move` | atualiza `deal_id` ou o negócio aberto do contato (`stage`, `value`, `status`, `title`) | Aceita também `owner_email` (e-mail de um usuário ativo da organização) para trocar o responsável; o novo dono recebe a notificação de negócio atribuído.
| `deal.won` / `deal.lost` | | marca o negócio como ganho ou perdido |
| `activity.create` | `activity.created`, `task.create` | cria atividade (`type`: task, meeting, call, note, email) |
| `note.create` | `note.created` | registra uma nota |
| `appointment.scheduled` | `appointment.created`, `booking.created`, `meeting.scheduled` | reunião ligada ao negócio aberto (`start_time`) |
| `tag.add` | | aplica `tag` ao contato |
| `proposal.viewed` | `proposal.opened` | nota "Proposta visualizada" no negócio (`data.deal_id` ou o contato) |
| `proposal.accepted` | `proposal.approved` | nota "Proposta aceita" e o negócio avança uma etapa no funil dele |
| `contract.signed` | `envelope.completed`, `document.signed` | nota "Contrato assinado" e negócio aberto vira ganho |
| `payment.confirmed` | `payment.received`, `transaction.confirmed`, `invoice.paid` | nota com o valor e negócio aberto vira ganho (com o valor) |
| `payment.overdue` | `invoice.overdue` | tag Inadimplente e nota |
| `nps.submitted` | `feedback.received`, `review.created` | nota "NPS n" com o comentário; tag Detrator (0 a 6) ou Promotor (9 e 10) |
| `ping` | | responde `{ "pong": true }` |

Nos eventos de solução, o contato só tem os campos **vazios** preenchidos: um pagamento não troca o nome que o vendedor corrigiu à mão. Para sobrescrever, use `contact.upsert`.

### Funil de destino

`lead.created` e `deal.create` aceitam o funil em `pipeline`, pelo nome, ou em `pipeline_id`, pelo id. Pode vir no topo de `data` ou dentro de `data.deal`. Dentro de `data.deal` valem também `funil` e `funil_id`; no topo, `funil` é ignorado, porque ferramentas de página usam esse nome para o funil de marketing.

- **Sem funil no corpo:** vale o funil padrão, e o lead que já tem negócio aberto em qualquer funil reaproveita esse negócio.
- **Com funil no corpo:** o negócio nasce na primeira etapa daquele funil. No `deal.create`, a `stage` informada precisa ser dele. A regra passa a ser um negócio aberto por contato **naquele funil**: quem já tem negócio aberto no funil do SDR e converte na página do funil do Closer ganha um negócio no funil do Closer. Negócio aberto que ficou sem etapa (a etapa foi apagada) é reaproveitado em qualquer funil.
- **Funil que não existe ou sem etapas:** resposta 422 e nada é criado. Nome repetido em dois funis também dá 422: informe `pipeline_id`.
- **Primeiro toque:** o contato que já tem campanha ou rastreio de clique (`utm_campaign`, `gclid`, `fbclid`, `referrer`, página de entrada) guarda o que entrou primeiro; uma conversão nova não mistura a campanha de um clique com o `gclid` de outro.

```json
{ "action": "lead.created", "data": { "name": "Ana Souza", "phone": "5511999998888", "pipeline": "Closer", "utm_source": "google", "gclid": "Cj0K..." } }
```

### Respostas

| HTTP | Quando |
|---|---|
| 200 | `{ "ok": true, "action": "...", "contact_id": "...", ... }`. Repetição da mesma `Idempotency-Key` devolve a resposta original com `"duplicate": true` |
| 400 | corpo que não é objeto JSON nem lista de objetos, lista vazia ou com mais de 100 itens, ou ação desconhecida (a mensagem lista as aceitas) |
| 401 | chave ausente, errada ou revogada |
| 404 | negócio ou contato não encontrado numa atualização |
| 409 | a mesma `Idempotency-Key` ainda está sendo processada |
| 422 | faltou dado obrigatório (ex.: contato sem e-mail, telefone nem Instagram, etapa ou funil que não existe) |

Toda chamada autenticada fica no log da tela, com o que chegou e o que foi respondido.

## Soluções do Viver de IA

| Solução | Como conectar |
|---|---|
| TypeFlow (captação de leads) | destino de lead da solução apontando para `webhook-inbound` com `x-webhook-token`; a linha do lead chega plana (com `nome_empresa`) e vira `lead.created`; o lote do cron chega em lista e cada lead entra à parte |
| InstaReply (Instagram) | webhook de saída da solução apontando para `webhook-inbound?token=fcrm_...`; o `dm.sent` traz `instagram_user` e vira `lead.created`, mesmo sem e-mail nem telefone |
| Fecha+ (proposta completa) | ida: Configurações › Integrações › "Proposta e assinatura" com a URL do `proposal-inbound` e a chave do Fecha+; o CRM manda `deal.proposal_requested` (`data.deal` com `products`, `data.contact`, `data.company`, `data.owner`) e espera `{ proposal_id, public_url }`. Volta: `proposal.viewed` e `proposal.accepted` com `data.deal_id` |
| Disparo WhatsApp (campanhas em massa) | ida: Configurações › Integrações › "Disparo WhatsApp" com a URL do endpoint de listas e a chave do Disparo; o botão "Enviar para o Disparo" nos grupos manda `{ "list_name", "contacts": [{ "name", "phone", "tags" }] }` com `Authorization: Bearer`. Volta: respostas entram pelo `message.received` do canal |
| AssinaAí (contratos) | assinatura de webhook da solução com o evento `envelope.completed` |
| FinanceAI (financeiro) | webhook de saída com `transaction.confirmed` |
| Análise de Satisfação, Pesquisa de Satisfação do Paciente, Avaliação de Restaurantes | `feedback.received` / `nps.submitted` com o e-mail ou telefone do cliente |
| Sistema de Agendamentos, NinaTalks | `appointment.scheduled` |
| n8n, Make, Zapier | nó HTTP com a chave no header |
| Painel Preditivo de Metas | destino com formato "Painel Preditivo de Metas" (ver acima) |
| Gestor de Tráfego Subido (mídia paga) | chave da API com `pipelines:read`, `contacts:read`, `contacts:write`, `deals:read`; destino de saída com a URL que o Subido mostra em Ajustes; chave do webhook de entrada para o `lead.created` com `utm`/`ad`. Ver a seção abaixo e `docs/INTEGRACAO-GESTOR-DE-TRAFEGO.md` |

Eventos de RH (candidato, colaborador) não fazem parte do CRM e são recusados com 400.

### Gestor de Tráfego Subido

O Subido mede mídia paga e não tem CRM: lê do FlowCRM leads, funil e ganhos por campanha e por anúncio, e manda
para cá os leads que só ele vê (formulário de anúncio, DM de anúncio). Contrato completo, igual nos dois repositórios:
[`docs/INTEGRACAO-GESTOR-DE-TRAFEGO.md`](docs/INTEGRACAO-GESTOR-DE-TRAFEGO.md).

- **Chave da API** (Configurações > API) com os escopos `pipelines:read`, `contacts:read`, `contacts:write`, `deals:read`.
- **Destino de saída** com a URL `https://<subido>/api/webhooks/flowcrm/<token>` assinando `contact.created`,
  `contact.updated`, `deal.created`, `deal.stage_changed`, `deal.won`, `deal.lost`. O `deal` traz `stage` e `pipeline`;
  `custom_fields` do contato e do negócio trazem a origem de mídia.
- **Webhook de entrada**: `lead.created` com `Idempotency-Key: subido:<lead_id>` e, além da pessoa:

```json
{
  "action": "lead.created",
  "data": {
    "name": "Ana Souza", "email": "ana@ex.com", "phone": "5511999998888", "source": "meta_ads",
    "utm": { "source": "facebook", "medium": "paid", "campaign": "[CONV] Implantes", "content": "Vídeo depoimento 2" },
    "ad": { "platform": "meta", "campaign_id": "1202…", "adset_id": "1202…", "ad_id": "1202…", "form_id": "…" },
    "custom_fields": { "subido_lead_id": "…" }
  }
}
```

  `utm` vira `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term` (as chaves dos formulários); `ad` vira
  `anuncio_id`, `anuncio_campanha_id`, `anuncio_conjunto_id`, `anuncio_formulario_id`, `anuncio_plataforma`. Também valem
  `utm_*` soltos em `data`, `data.lead`, `data.contact` ou em `custom_fields`. **Primeiro toque**: contato que já tem
  `utm_campaign` não tem nenhuma dessas chaves trocada. Anúncio sem campanha nomeada usa o id da campanha (ou do anúncio)
  como `utm_campaign`. Contato novo de anúncio sem `source` nasce com `meta_ads` (ou `<plataforma>_ads`); contato antigo só
  troca a origem quando ela era a genérica do canal. O negócio aberto herda a origem do contato. A resposta traz
  `first_touch` (`true` quando esta chamada gravou a origem).
- **Mesmas chaves nas outras entradas**: o clique-para-conversar do WhatsApp (Meta, Evolution, Zernio) grava `anuncio_id`
  (e, como antes, o id em `utm_content`; a Meta não manda id de campanha nem de conjunto no `referral`); o formulário de
  captura grava os `utm_*` da página e o negócio nasce com eles.

## Testes

`npm run test:hard` roda o hard smoke contra o backend, incluindo `e2e/hard/webhooks.spec.ts`: assinatura, novas tentativas, reenvio, teste, idempotência e os payloads reais das soluções acima.


## API pública (leitura e escrita com escopos)

Para uma solução operar o CRM (SDR de IA externo, TypeFlow, n8n, Make, sistema próprio) além do webhook de entrada, existe a API em `/functions/v1/api`. A chave nasce em Configurações > API (`fcrm_live_...`), com escopos por recurso e limite de chamadas por minuto; só o hash fica no banco. Cada chamada entra em `api_request_logs`.

| Rota | Escopo | O que faz |
|---|---|---|
| `GET /pipelines` | pipelines:read | funis com etapas em ordem |
| `GET /contacts?email=\|phone=\|q=\|created_since=\|ad_id=\|utm_campaign=` e `GET /contacts/:id` | contacts:read | busca e ficha (empresa, tags, negócios, atividades) |
| `POST /contacts` | contacts:write | cria ou atualiza por e-mail ou telefone (empresa pelo nome, dono por e-mail, campos extras) |
| `GET /deals?contact_id=\|status=\|stage_id=\|updated_since=\|ad_id=\|utm_campaign=` e `GET /deals/:id` | deals:read | negócios (cada um com `stage` e `pipeline`) e ficha (etapa, funil, produtos, histórico) |
| `POST /deals` | deals:write | cria (etapa por id ou nome, dono, produtos) |
| `PATCH /deals/:id` | deals:write | etapa (pelo `mover_negocio`, com motivo no histórico), status, valor, dono, campos |
| `GET /conversations?phone=` e `GET /conversations/:id/messages` | conversations:read | conversas e mensagens |
| `POST /conversations/:id/messages` | conversations:write | registra mensagem já enviada por fora (aparece na inbox) |
| `POST /conversations/:id/send` | conversations:write | envia pelo canal da org (Evolution, Meta ou Zernio) |
| `POST /conversations/:id/handoff`, `/pause-ai`, `/resume-ai` | conversations:write | transfere para humano, pausa ou reativa a IA interna |
| `POST /activities` | activities:write | tarefa, ligação, reunião, nota ou e-mail |
| `GET /products?q=` | products:read | catálogo ativo |
| `POST /products` | products:write | cria ou atualiza (acha pelo `external_id` em custom_fields e, sem ele, pelo nome); aceita `{ products: [...] }` com até 100 por chamada. Usado para espelhar catálogos externos, como a HeroSpark |
| `GET /knowledge` | knowledge:read | perfil do agente, FAQs e objeções |

**Listas e leitura incremental.** `limit` vai até 200 (padrão 50) e toda resposta de `GET /contacts` e `GET /deals` traz
`next_offset`: o `offset` da próxima página, ou `null` quando acabou. Com `created_since` (contatos) ou `updated_since`
(negócios), em ISO 8601, a lista vem do mais antigo ao mais novo por `(created_at|updated_at, id)`, a partir da data
inclusive. Sem eles, mais novos primeiro, como sempre.

Para sincronizar contatos, pagine com `next_offset` até vir `null` (`created_at` não muda, a ordem é estável). Para
negócios, `next_offset` também funciona, mas um negócio alterado no meio da varredura sai do lugar e vai para o fim, e o
item seguinte escorrega para uma página já lida e se perde. O jeito seguro é avançar pelo cursor: na próxima chamada,
`updated_since` = `updated_at` do último item recebido, `offset=0`, descartando ids já vistos (o limite é inclusivo).
Só quando uma página inteira tem o mesmo `updated_at` (atualização em massa numa transação) use `offset` para andar
dentro desse instante. `ad_id` filtra por
`custom_fields.anuncio_id` e `utm_campaign` por `custom_fields.utm_campaign` (valor exato); `custom_fields` vem completo em
cada item. Parâmetro inválido responde 422.

```
GET /functions/v1/api/deals?updated_since=2026-10-01T00:00:00Z&limit=200&offset=0
→ { "deals": [{ "id": "…", "title": "…", "value": 4500, "status": "won", "stage_id": "…",
                "stage": { "id": "…", "name": "Fechamento", "win_probability": 90 },
                "pipeline": { "id": "…", "name": "Vendas" },
                "custom_fields": { "utm_campaign": "[CONV] Implantes", "anuncio_id": "1202…" }, "updated_at": "…" }],
    "next_offset": 200 }
```

Documentação legível por máquina em `GET /api/openapi.json` (sem chave). Eventos de saída novos para quem assina webhooks: `message.sent`, `conversation.started`, `conversation.handoff`, `deal.assigned`.
