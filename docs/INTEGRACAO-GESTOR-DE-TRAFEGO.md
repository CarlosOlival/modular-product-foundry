# Contrato: Gestor de Tráfego Subido ⇄ FlowCRM (v1, 28/10/2026)

Copiado íntegro nos dois repositórios como `docs/INTEGRACAO-SUBIDO-FLOWCRM.md` (Subido) e
`docs/INTEGRACAO-GESTOR-DE-TRAFEGO.md` (FlowCRM). Mudou de um lado, muda dos dois.

## Divisão de responsabilidade

- **FlowCRM é o dono** de contato, lead, funil, etapa, negócio e da UTM de primeiro toque do lead.
- **Subido não tem CRM.** Ele lê do FlowCRM o que precisa para medir mídia (leads por campanha,
  negócios por etapa, ganhos com valor) e manda para o FlowCRM os leads que só ele vê (formulário
  de anúncio, DM de anúncio lido pela Zernio), com UTM e ids do anúncio.
- Nada novo de protocolo: o Subido usa a **API pública** (`/functions/v1/api`, chave
  `fcrm_live_…` com escopos), os **webhooks de saída** do FlowCRM (`X-FlowCRM-Signature`) e o
  **webhook-inbound** do FlowCRM. O PR no FlowCRM só fecha as lacunas listadas em "Mudanças no FlowCRM".

## Credenciais (por workspace do Subido, no cofre do Subido)

| O quê | Onde nasce | Escopos |
|---|---|---|
| URL base do FlowCRM: `https://<projeto>.supabase.co/functions/v1` | projeto do FlowCRM | — |
| Chave da API `fcrm_live_…` | FlowCRM › Configurações › API | `pipelines:read`, `contacts:read`, `contacts:write`, `deals:read` |
| Chave do webhook de entrada `fcrm_…` | FlowCRM › Integrações › Webhooks de entrada | — |
| Secret do destino de saída | FlowCRM › Integrações › Webhooks (destino criado com a URL que o Subido mostra) | — |

O Subido mostra em Ajustes a URL do destino: `https://<subido>/api/webhooks/flowcrm/<token-do-workspace>`.
No FlowCRM, o destino assina: `contact.created`, `contact.updated`, `deal.created`,
`deal.stage_changed`, `deal.won`, `deal.lost`.

## FlowCRM → Subido

### Webhook (tempo real)
- Assinatura: `X-FlowCRM-Signature: sha256=HMAC_SHA256(secret, "<X-FlowCRM-Timestamp>.<corpo cru>")`;
  recusar timestamp com mais de 5 min; idempotência por `X-FlowCRM-Event-Id` (= `id` do corpo).
- Responder 2xx em < 10 s; processar depois (fila do Subido).
- `data.contact.custom_fields` traz a UTM do primeiro toque: `utm_source`, `utm_medium`,
  `utm_campaign`, `utm_content`, `utm_term` (+ ids de anúncio, ver abaixo).
- `data.deal` traz `id, title, value, currency, status (open|won|lost), stage{id,name,win_probability},
  pipeline{id,name}` (**novo**), `custom_fields` (UTM copiada do contato quando o negócio nasce do lead),
  `close_date, created_at, updated_at`.

### Backfill e conferência (API)
- `GET /pipelines` → funis e etapas em ordem (o Subido escolhe UM funil por marca; funil não escolhido não conta).
- `GET /deals?updated_since=<ISO>&limit=200&offset=N` (**novo**: `updated_since`, `offset`, `next_offset`,
  `stage` e `pipeline` em cada item).
- `GET /contacts?created_since=<ISO>&limit=200&offset=N` (**novo**) → leads por campanha.

### Como o Subido usa
- Lead = contato criado no período, por `utm_campaign` (ou id de campanha do anúncio).
- Funil = negócios por etapa do funil escolhido, por campanha.
- Ganho = `deal.won` com `value` → receita **com `conciliado = false`** (ganho não é caixa);
  reabrir/perder desfaz. Pipeline não escolhido não conta.

## Subido → FlowCRM

`POST <base>/webhook-inbound` com `Authorization: Bearer fcrm_…` e `Idempotency-Key: subido:<lead_id>`:

```json
{
  "action": "lead.created",
  "data": {
    "name": "Ana Souza",
    "email": "ana@ex.com",
    "phone": "5511999998888",
    "source": "meta_ads",
    "utm": { "source": "facebook", "medium": "paid", "campaign": "[CONV] Implantes", "content": "Vídeo depoimento 2", "term": null },
    "ad": { "platform": "meta", "campaign_id": "1202…", "adset_id": "1202…", "ad_id": "1202…", "form_id": "…" },
    "custom_fields": { "subido_lead_id": "…" }
  }
}
```

- **Novo no FlowCRM:** `data.utm` e `data.ad` (e também `utm_*` soltos no topo de `data`) entram em
  `custom_fields` com as mesmas chaves dos formulários (`utm_source`… e as de anúncio de `_shared/anuncio.ts`).
  **Primeiro toque vale**: se o contato já tem `utm_campaign`, nada de UTM é sobrescrito. O negócio
  criado pelo `lead.created` herda a UTM do contato.
- Sem e-mail, telefone nem Instagram: o Subido não manda (o FlowCRM responderia 422).

## Mudanças no FlowCRM (PR `feat/integracao-gestor-de-trafego`)
1. `webhook_negocio_json` e a API de deals incluem `pipeline {id, name}`.
2. `GET /deals` e `GET /contacts`: `updated_since` / `created_since`, `offset`, `next_offset` (paginação estável por `(updated_at|created_at, id)`).
3. `webhook-inbound` `lead.created`: aceita `utm`/`ad`/`utm_*`, grava em `custom_fields` no primeiro toque, e o negócio aberto herda.
4. `WEBHOOKS.md`: seção "Gestor de Tráfego Subido" e este documento em `docs/`.
5. Testes Deno das funções puras novas.

## Paginação de negócios (adendo de 28/10/2026, igual nos dois repositórios)

Em `GET /deals?updated_since=` a ordem é `(updated_at, id)` crescente e o filtro é inclusivo. Andar
só por `offset` perde item: um negócio alterado durante a varredura vai para o fim e o seguinte
escorrega para uma página já lida. O leitor usa o `updated_at` do último item como próximo
`updated_since`, com `offset=0`, e descarta ids já vistos; `offset` só serve para avançar quando a
página inteira tem o mesmo `updated_at` (atualização em massa). Em `GET /contacts?created_since=`
o `offset` é estável, porque `created_at` não muda.

Chaves de anúncio em `custom_fields`: `anuncio_id`, `anuncio_campanha_id`, `anuncio_conjunto_id`,
`anuncio_formulario_id`, `anuncio_plataforma`. Lead de WhatsApp anterior a esta versão tem o id do
anúncio só em `utm_content`.
