# Flow CRM

CRM com atendimento por IA no WhatsApp, Instagram, e-mail e voz, funil de vendas, agenda e automações. Cada cliente recebe uma instalação própria (um remix na Lovable), com banco, login, functions e endereço próprios.

## Para instalar num cliente

Siga o guia [`docs/IMPLANTACAO.md`](docs/IMPLANTACAO.md), na ordem:

1. Remix do projeto original.
2. Publicar.
3. Abrir o endereço publicado e criar o administrador (a primeira conta vira a dona da instalação e entra direto).
4. Onboarding, que abre sozinho para o administrador.
5. Canal de atendimento conectado e testado.
6. Equipe por convite em Configurações > Usuários.

Toda credencial de serviço externo entra pela tela, em Configurações > Integrações, e fica no cofre do banco. Não é preciso cadastrar segredo na Lovable; se ela pedir "Update the value of the secret X" depois do remix, clique em Skip.

## Outros documentos

- [`WEBHOOKS.md`](WEBHOOKS.md): contrato dos webhooks de entrada e saída, para ligar outras soluções ao CRM.
- [`PRONTIDAO_INTEGRACOES.md`](PRONTIDAO_INTEGRACOES.md): estado e teste de cada integração.
- [`TESTE_MANUAL.md`](TESTE_MANUAL.md): roteiro de teste pela tela.

## Stack

Lovable · React 18 · TypeScript · Vite · Tailwind · shadcn/ui · Supabase (Lovable Cloud) · TanStack Query
