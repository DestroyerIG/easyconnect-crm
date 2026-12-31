# Marca EasyConnect CRM (deste fork)

Esta pasta guarda a marca **do fork**: logo, logo para o tema escuro, ícone da aba, nome e cores.
Neste fork a marca já vem no código: `public/marca/` e `lib/branding/` usam a mesma arte, e uma instalação
nova abre como EasyConnect sem rodar nada. O script abaixo é opcional: grava estes arquivos também no banco
(`platform_branding`), que vale mais que o código, e serve para uma instalação que já tinha outra marca lá.

```bash
pnpm marca:easyconnect
```

Pré-requisitos: o `.env.local` com `NEXT_PUBLIC_SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`
(o que o instalador local gera) e a stack no ar. É idempotente: rodar de novo troca o que mudou.
Reabra a página (a marca tem cache de ~30 s no servidor).

- `logo.png` — logo principal (fundo transparente, texto azul-marinho)
- `logo-escuro.png` — mesma logo, com texto branco, para o tema escuro
- `icone.png` — ícone da aba (quadrado, 512×512)
- `marca.json` — nome do sistema, nome da organização e cores

Para mudar a marca: troque os arquivos / o JSON e rode o script de novo.
**Não** proponha esta pasta em PR para o repositório original: marca de fork lá é vazamento.

## Licença

O EasyConnect CRM é um fork do [ArvisX CRM](https://github.com/BarrosPL/arvisx-crm), da Arvisx, que é um fork do
[DeskcommCRM](https://github.com/melgarafael/DeskcommCRM), de Rafael Melgaço, todos sob licença MIT. Ela permite à
EasyConnect usar, modificar, hospedar, revender e cobrar.
A condição é manter, em toda cópia distribuída, os avisos de copyright e o texto do
[`LICENSE`](../LICENSE): trocar a marca não autoriza remover os avisos dos autores originais.
