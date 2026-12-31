/**
 * O DESENHO da marca do produto — símbolo e logotipo — como geometria pura.
 *
 * Mora aqui, e não num `.svg` em `public/`, por duas razões que a doutrina de
 * marca própria já paga:
 *
 *  1. `public/` é servido a todo mundo, sempre. Um arquivo fixo ali seria a
 *     marca do PRODUTO na instalação de um revendedor que configurou a dele —
 *     é exatamente o vazamento que `tests/unit/branding.test.ts` vigia. Como
 *     geometria, o desenho só aparece onde um componente decide que a marca em
 *     vigor é a padrão (`marcaEhADoProduto`, em `lib/branding.ts`).
 *  2. O favicon (`app/icon.tsx`) é gerado em runtime pelo `ImageResponse`, que
 *     aceita SVG inline mas não lê arquivo do disco. Um único desenho alimenta
 *     a tela e o ícone — dois arquivos divergiriam na primeira revisão da marca.
 *
 * As cores NÃO estão aqui de propósito: quem desenha escolhe (a tela lê os
 * tokens do tema; o favicon lê a régua do produto). A fonte deste arquivo são
 * os SVGs em `docs/brand/`; ao trocar a arte, regenere os dois lados a partir
 * deles.
 */

/** Glifo com a transformação que o posiciona no `viewBox` do logotipo. */
export type Glifo = { readonly transform: string; readonly d: string };

/**
 * O símbolo da EasyConnect simplificado: a esfera em fitas, como faixas curvas
 * dentro de um círculo. É só a reserva em vetor dos ícones gerados no servidor,
 * usada se o PNG oficial (public/marca/easyconnect-simbolo.png) não puder ser
 * lido; a arte oficial fica em marca-easyconnect/.
 */
const D_FITAS_ESCURAS =
  "M14 142C54 128 112 116 146 92C172 74 190 56 194 44C204 62 210 84 210 104C176 150 110 146 40 184C28 172 18 158 14 142Z";

/** As fitas claras, acima e abaixo da principal (fill-rule: evenodd). */
const D_FITAS_CLARAS =
  "M10 122C8 60 52 8 112 6C142 6 168 18 184 34C168 70 72 82 10 122Z" +
  "M56 196C104 164 168 164 206 128C196 176 156 210 108 210C88 210 70 205 56 196Z";

export const SIMBOLO = {
  viewBox: "0 0 216 216",
  transform: "translate(0 0)",
  d: D_FITAS_ESCURAS,
  aneis: D_FITAS_CLARAS,
} as const;

/**
 * Símbolo + nome. O nome é texto (Archivo, a fonte dos títulos, via
 * `--font-archivo`) e não glifo convertido em caminho: assim ele acompanha a
 * fonte carregada pelo layout e o tema, sem arquivo em `public/`.
 */
export const LOGOTIPO = {
  viewBox: "0 0 1230 216",
  proporcao: 1230 / 216,
  simbolo: { transform: "translate(0 0)", d: D_FITAS_ESCURAS, aneis: D_FITAS_CLARAS },
  nome: { texto: "EASYCONNECT", x: 240, y: 152, tamanho: 118, espacamento: 8 },
  sufixo: { texto: "CRM", x: 240, y: 152, tamanho: 118, espacamento: 8 },
} as const;

export const CORES_DA_MARCA = {
  claro: { simbolo: "#3d8bf0", nome: "#0a1f55", sufixo: "#0354cc" },
  escuro: { simbolo: "#3d8bf0", nome: "#eef0f3", sufixo: "#3d8bf0" },
} as const;
