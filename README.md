<picture>
  <source media="(prefers-color-scheme: dark)" srcset="marca-easyconnect/logo-escuro.png">
  <img src="marca-easyconnect/logo.png" alt="EasyConnect CRM" width="420">
</picture>

# EasyConnect CRM

Sistema operacional de vendas com agentes de IA e WhatsApp, operado pela **[EasyConnect](https://easyconnectcg.com.br)**.
Inbox de WhatsApp (WAHA), funil, agentes de IA com RAG por cliente, automações e o CRM inteiro exposto via MCP.
Multi-tenant, LGPD by-design.

- Produção: <https://crm.easyconnectcg.com.br>
- Repositório: <https://github.com/DestroyerIG/easyconnect-crm>
- Suporte: [suporte@easyconnectcg.com.br](mailto:suporte@easyconnectcg.com.br)

## Origem e crédito

O EasyConnect CRM é um fork do **[ArvisX CRM](https://github.com/BarrosPL/arvisx-crm)**, da **Arvisx**, feito com
autorização do dono. O ArvisX CRM, por sua vez, é um fork do
**[DeskcommCRM](https://github.com/melgarafael/DeskcommCRM)**, criado por **Rafael Melgaço** e pela comunidade dele.
Os três são distribuídos sob a [licença MIT](LICENSE), que permite usar, modificar, hospedar, revender e cobrar,
desde que os avisos de copyright e o texto da licença acompanhem toda cópia. Por isso os avisos de Rafael Melgaço
e da Arvisx continuam no [`LICENSE`](LICENSE).

O que este fork mudou, o que manteve com o nome de origem e como trazer atualizações:
[`docs/easyconnect/ATUALIZACOES.md`](docs/easyconnect/ATUALIZACOES.md). O registro do fork anterior está em
[`docs/upstream/arvisx/`](docs/upstream/arvisx/), e o histórico de versões, no [`CHANGELOG.md`](CHANGELOG.md).
O README original do projeto, com instalação self-host, telas, stack e roadmap, está guardado em
[`docs/upstream/README.md`](docs/upstream/README.md) ([English](docs/upstream/README.en.md) · [Español](docs/upstream/README.es.md)).

## Rodar local (desenvolvimento)

```bash
git clone https://github.com/DestroyerIG/easyconnect-crm.git
cd easyconnect-crm
nvm use                     # Node 22
pnpm install
cp .env.example .env.local  # guia completo em docs/SETUP.md
pnpm dev                    # http://localhost:3000
```

O banco sobe a partir de `supabase/baseline.sql` (não pelas migrations). Passo a passo completo, com
extensões e integrações: [`docs/SETUP.md`](docs/SETUP.md). Convenções do código: [`CLAUDE.md`](CLAUDE.md)
e [`ARCHITECTURE.md`](ARCHITECTURE.md). Como contribuir: [`CONTRIBUTING.md`](CONTRIBUTING.md).

### Guias do assistente de IA (vindos do upstream)

O repositório traz os guias `deskcomm-*` do upstream em `.agents/skills/` (instalar, contribuir, métricas,
prompt do agente). Dentro do clone eles já carregam sozinhos no Claude Code, Codex, Cursor, OpenCode e
Antigravity: `/deskcomm-contribuir` no Claude Code, no Cursor e no Antigravity; `$deskcomm-instalar` no
Codex; no OpenCode, peça pelo nome. Para tê-los em qualquer pasta (cópia do upstream):

```bash
curl -fsSL https://raw.githubusercontent.com/melgarafael/DeskcommCRM/main/scripts/instalar-guias.sh | bash
```

Os guias **não** se atualizam sozinhos: rodar o comando de novo traz a versão nova. No Claude Code o guia
instalado vale mais que o do clone. Para desfazer:

```bash
curl -fsSL https://raw.githubusercontent.com/melgarafael/DeskcommCRM/main/scripts/instalar-guias.sh | bash -s -- --remover
```

## Produção (Easypanel)

Os arquivos de produção são para o **Easypanel** e ficam em [`deploy/easyconnect/`](deploy/easyconnect/):

- [`deploy/easyconnect/crm/`](deploy/easyconnect/crm/): compose do app, worker e scheduler, `init.sh` e migrações pós-baseline;
- [`deploy/easyconnect/supabase/`](deploy/easyconnect/supabase/): Supabase self-hosted (compose gerado por `gerar_compose.py`).

Documentação da operação EasyConnect em [`docs/easyconnect/`](docs/easyconnect/) (planos, IA por plano, cifra de
configurações, integrações com a Meta). Arquivos da marca em [`marca-easyconnect/`](marca-easyconnect/LEIA-ME.md).

## Licença

[MIT](LICENSE). Copyright (c) 2026 Rafael Melgaço (DeskcommCRM), Copyright (c) 2026 Arvisx (ArvisX CRM) e
Copyright (c) 2026 EasyConnect (alterações deste fork).
