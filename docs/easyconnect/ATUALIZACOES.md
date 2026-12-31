# Origem e atualizações do EasyConnect CRM

## De onde vem

| Projeto | Autor | Licença |
|---|---|---|
| [DeskcommCRM](https://github.com/melgarafael/DeskcommCRM) | Rafael Melgaço e comunidade | MIT |
| [ArvisX CRM](https://github.com/BarrosPL/arvisx-crm) (fork do DeskcommCRM) | Arvisx | MIT |
| EasyConnect CRM (fork do ArvisX CRM, com autorização do dono) | EasyConnect | MIT |

Ponto de partida: commit `b76791b451` da `main` do ArvisX CRM, em 29/12/2026.

## O que este fork mudou

- Nome, logo, ícone, cores das páginas públicas, imagem de compartilhamento, domínio e e-mail de suporte.
- A página inicial perdeu os resultados medidos na operação da Arvisx e os logos das empresas do grupo dela.
- `/agendar` oferece o e-mail de suporte: a agenda anterior era da Arvisx. Para publicar a da EasyConnect,
  preencha `AGENDA_EMBED` em `lib/landing/links.ts`.
- Imagens Docker em `ghcr.io/destroyerig` e cabeçalhos de webhook `X-EasyConnect-*`.
- As capturas da ajuda e da página inicial tiveram a logo trocada na própria imagem; as cores dentro delas
  continuam as da captura original.

## O que continua com o nome de origem, e por quê

- **`LICENSE`**: a MIT exige manter os avisos de Rafael Melgaço e da Arvisx.
- **Banco**: `inclui_agentes_arvisx`, `arvisx_migracoes_aplicadas`, `arvisx.proposta_revisao_subida`, as migrations e
  o `baseline.sql`. Migration aplicada não se edita, e renomear só traria conflito a cada atualização. Nada disso aparece na tela.
- **Histórico**: `CHANGELOG.md`, `docs/upstream/` e `evidence/` registram o que aconteceu com o nome da época.

## Como trazer atualizações do ArvisX CRM

```bash
git remote add upstream https://github.com/BarrosPL/arvisx-crm.git   # uma vez por clone
git remote set-url --push upstream DISABLED                          # nunca publicar lá
git fetch upstream
git switch -c atualiza-arvisx-AAAA-MM main
git merge upstream/main
```

Espere conflito nos arquivos em que a marca mudou. Depois do merge, procure marca que voltou:

```bash
git grep -nIi arvisx -- ':!supabase' ':!evidence' ':!docs/upstream' ':!CHANGELOG.md'
```

Sobram só os nomes de banco acima, os links para `docs/upstream/arvisx/`, o crédito no README e no LICENSE, e esta página.
