# SUBIDO AI feed (kit 1.1) - passo 2: proposta de conjuntos

Modo: **INSTALAR** (não existe `supabase/functions/subido-feed`). Kit 1.1.
`solution.id`: **`flow-crm`**, nome **"Flow CRM"** (não está na lista conhecida; confirmar).
Várias empresas: `MULTI_TENANT = true`, `tenantColumn: "org_id"` em todo conjunto.

## Conferido no banco (diferente do levantamento)

- **deals e conversations NÃO têm trigger de `updated_at`** (só triggers de negócio/notificação). Precisam de trigger, assim como contacts e companies.
- appointments e calls: o `updated_at` é renovado dentro de `tg_appointment_activity` e `tg_call_activity` (BEFORE UPDATE). Não crio trigger novo.
- **profiles não tem `user_id`**: a chave é `id` (= auth.users.id). Lookup de pessoas: `{ table: "profiles", key: "id", label: "full_name" }`.
- `public.org_admin(_org uuid)` existe e será usada nas policies.
- Todas as colunas de cursor abaixo são NOT NULL.

## Lookups

| id | tabela | chave | nome |
|---|---|---|---|
| pessoas | profiles | id | full_name |
| etapas | pipeline_stages | id | name |
| motivos_perda | loss_reasons | id | label |
| empresas | companies | id | name (maskPhones) |
| contas_canal | channel_accounts | id | label |

## Conjuntos (todos revision 1)

**1. `negocios` (deals)** cursor `atualizado_em` <- updated_at (NOT NULL)
titulo text (maskPhones), valor currency, moeda text, etapa text (lookup etapas), status text, probabilidade number, probabilidade_ia number, motivo_perda text (lookup), responsavel text (lookup pessoas), empresa text (lookup empresas), data_prevista date, fechado_em date, demo boolean, criado_em date, atualizado_em date.
Fora: qualification, custom_fields, ai_close_factors, contact_id.

**2. `contatos` (contacts)** cursor `atualizado_em` (NOT NULL)
status text, pontuacao number, origem text, cargo text, responsavel text (lookup), empresa text (lookup), ativo boolean, demo boolean, criado_em date, atualizado_em date.
Fora: nome/sobrenome, email, phone, whatsapp_phone, avatar, custom_fields, client_memory.

**3. `empresas` (companies)** cursor `atualizado_em` (NOT NULL)
nome text (maskPhones), setor text, porte text, responsavel text (lookup), demo boolean, criado_em date, atualizado_em date.
Fora: domain, website, custom_fields.

**4. `atividades` (activities)** cursor `criado_em` <- created_at (NOT NULL)
tipo text, responsavel text (lookup), prazo date, concluida_em date, demo boolean, criado_em date.
Fora: title, body (texto livre).

**5. `conversas` (conversations)** cursor `atualizado_em` (NOT NULL)
status text, canal text, provedor text, conta_canal text (lookup contas_canal), atendente text (lookup pessoas), nao_lidas number, ultima_mensagem_em date, primeira_resposta_em date, minutos_primeira_resposta number, sla_estourado boolean, resolvida_em date, demo boolean, criado_em date, atualizado_em date.
Fora: phone_number, last_message_preview, channel_contact_id/name, tags, provider_conversation_id.

**6. `agendamentos` (appointments)** cursor `atualizado_em` (NOT NULL)
status text, origem text, inicio date, fim date, responsavel text (lookup), confirmado_em date, nao_compareceu_em date, criado_em date, atualizado_em date.
Fora: title, description, location, meeting_url, cancel_reason, metadata, external_event_id.

**7. `ligacoes` (calls)** cursor `atualizado_em` (NOT NULL)
direcao text, status text, finalidade text, inicio date, fim date, duracao_segundos number, criado_por text (lookup), criado_em date, atualizado_em date.
Fora: números, recording_path, transcript, summary, classification, metadata, ids de provedor.

## SQL do passo 3 (uma migration, aditiva)

1. Função `public.subido_touch_updated_at()` e trigger `subido_touch_updated_at` BEFORE UPDATE em **deals, contacts, companies, conversations**.
2. Tabela `public.subido_feed_settings` (modelo várias empresas, `org_id` -> `public.organizations`), índice único parcial no hash, RLS ligada, policies select/insert/update com `public.org_admin(org_id)`. Sem policy de delete. Grants: select/insert/update para authenticated, all para service_role, nada para anon.
3. Nenhuma view (todas as tabelas têm `id`).

Passos seguintes (após OK e os três arquivos): edge function, tela em Configurações > Integrações, deploy e conferências.
