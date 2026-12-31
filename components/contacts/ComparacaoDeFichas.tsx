"use client";
/**
 * ComparacaoDeFichas — as duas fichas lado a lado, linha a linha, para quem vai
 * juntar decidir com os dados na frente (spec 31, PR A).
 *
 * Em tela larga é uma grade de três colunas (rótulo + uma por ficha). Em tela
 * estreita a mesma grade vira uma coluna só, e cada valor leva o nome da ficha
 * na frente: nada rola na horizontal.
 *
 * Só leitura: quem escolhe a ficha que fica é `EscolherQuemFica`.
 */
import { format, type Locale } from "date-fns";
import { useT } from "@/hooks/i18n/useT";
import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { telefoneCurto } from "@/lib/channels/phone-variants";
import { rotuloDaOrigem } from "@/lib/contacts/rotulo-da-origem";
import { rotuloDoContato } from "@/lib/contacts/rotulo-do-contato";
import { normalizarLink, TIPOS_DE_LINK } from "@/lib/leads/links-de-contato";
import { useCompararFichas, type FichaParaComparar } from "@/hooks/contacts/useCompararFichas";

interface Props {
  ids: [string, string];
}

/** Um valor da linha: texto, e link quando ele tem endereço seguro. */
interface Item {
  texto: string;
  href?: string | null;
}

interface Linha {
  rotulo: string;
  celulas: [Item[], Item[]];
}

/** Rótulo do tipo de link, com o literal em cada ramo (o guarda de espanhol só acha literal). */
function rotuloDoLink(tipo: string, t: (texto: string) => string): string {
  switch (tipo) {
    case "site":
      return t("Site");
    case "google_meu_negocio":
      return t("Google Meu Negócio");
    case "outro":
      return t("Outro");
    default:
      // Instagram, Facebook, LinkedIn, TikTok, YouTube: nome de marca, igual em todo idioma.
      return TIPOS_DE_LINK.find((x) => x.id === tipo)?.rotulo ?? tipo;
  }
}

/** Sem repetir: a prospecção guarda o mesmo e-mail/telefone mais de uma vez. */
function unicos(valores: (string | null | undefined)[]): string[] {
  const vistos = new Set<string>();
  for (const v of valores) {
    const limpo = (v ?? "").trim();
    if (limpo) vistos.add(limpo);
  }
  return [...vistos];
}

function comLink(valores: string[]): Item[] {
  return valores.map((texto) => ({ texto, href: normalizarLink(texto) }));
}

function linhasDaComparacao(
  [a, b]: [FichaParaComparar, FichaParaComparar],
  t: (texto: string) => string,
  localeDaData: Locale,
): Linha[] {
  const porFicha = (f: FichaParaComparar): Record<string, Item[]> => {
    const telefone = unicos([
      f.phone_number ? telefoneCurto(f.phone_number) : null,
      ...f.prospeccao.telefones,
    ]);
    const email = unicos([f.email, ...f.prospeccao.emails]);
    const maps = unicos([f.maps_url, ...f.prospeccao.maps]);
    return {
      agenda: f.address_book_name ? [{ texto: f.address_book_name }] : [],
      telefone: telefone.map((texto) => ({ texto })),
      email: email.map((texto) => ({ texto })),
      categoria: unicos(f.prospeccao.categorias).map((texto) => ({ texto })),
      endereco: unicos(f.prospeccao.enderecos).map((texto) => ({ texto })),
      site: comLink(unicos(f.prospeccao.sites)),
      redes: comLink(unicos(f.prospeccao.redes)),
      maps: maps.map((texto) => ({ texto, href: normalizarLink(texto) })),
      origem: f.source ? [{ texto: rotuloDaOrigem(f.source, t) }] : [],
      criada: [{ texto: format(new Date(f.created_at), "dd/MM/yyyy", { locale: localeDaData }) }],
      conversas: [{ texto: String(f.conversas) }],
      negocios: [{ texto: String(f.negocios) }],
      links: f.links.map((l) => {
        return { texto: `${rotuloDoLink(l.tipo, t)}: ${l.href}`, href: l.href };
      }),
    };
  };

  const da = porFicha(a);
  const db = porFicha(b);
  const definicoes: { chave: string; rotulo: string }[] = [
    { chave: "agenda", rotulo: t("Nome na agenda do celular") },
    { chave: "telefone", rotulo: t("Telefone") },
    { chave: "email", rotulo: t("E-mail") },
    { chave: "categoria", rotulo: t("Categoria") },
    { chave: "endereco", rotulo: t("Endereço") },
    { chave: "site", rotulo: t("Site") },
    { chave: "redes", rotulo: t("Redes sociais") },
    { chave: "maps", rotulo: t("Link do Maps") },
    { chave: "origem", rotulo: t("Origem da ficha") },
    { chave: "criada", rotulo: t("Criada em") },
    { chave: "conversas", rotulo: t("Conversas") },
    { chave: "negocios", rotulo: t("Negócios") },
    { chave: "links", rotulo: t("Links da ficha") },
  ];

  const linhas: Linha[] = [];
  for (const d of definicoes) {
    const celulaA = da[d.chave]!;
    const celulaB = db[d.chave]!;
    // Vazio nas duas não ajuda a decidir.
    if (celulaA.length === 0 && celulaB.length === 0) continue;
    linhas.push({ rotulo: d.rotulo, celulas: [celulaA, celulaB] });
  }
  return linhas;
}

/** Igual nas duas: os dois têm valor e o texto é o mesmo, item a item. */
function ehIgual(celulaA: Item[], celulaB: Item[]): boolean {
  if (celulaA.length === 0 || celulaB.length === 0) return false;
  const textoA = celulaA.map((i) => i.texto).join("\n");
  const textoB = celulaB.map((i) => i.texto).join("\n");
  return textoA === textoB;
}

function Valores({ itens }: { itens: Item[] }) {
  if (itens.length === 0) return <span className="text-text-muted">—</span>;
  return (
    <>
      {itens.map((item, i) => (
        <span key={`${item.texto}-${i}`} className="block break-words">
          {item.href ? (
            <a
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-cta-forte underline underline-offset-2"
            >
              {item.texto}
            </a>
          ) : (
            item.texto
          )}
        </span>
      ))}
    </>
  );
}

export function ComparacaoDeFichas({ ids }: Props) {
  const t = useT();
  const localeDaData = useLocaleDeData();
  const q = useCompararFichas(ids);

  if (q.isLoading) {
    return (
      <div className="space-y-2" aria-busy="true">
        <Skeleton className="h-6 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (q.isError || !q.data) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-error-fg">
        <span>{t("Não foi possível carregar as fichas.")}</span>
        <Button size="sm" variant="outline" onClick={() => void q.refetch()}>
          {t("Tentar de novo")}
        </Button>
      </div>
    );
  }

  const fichas = q.data.data.contatos;
  if (fichas.length !== 2) return null;
  const [fa, fb] = fichas as [FichaParaComparar, FichaParaComparar];
  const linhas = linhasDaComparacao([fa, fb], t, localeDaData);
  return (
    <div className="grid gap-4" data-testid="comparacao-de-fichas">
      <div className="overflow-x-auto quina-p border border-border bg-surface">
        <table className="w-full table-fixed border-collapse text-sm leading-[1.5]">
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className="px-4 py-2.5 max-lg:w-[30%] max-lg:px-3" />
              {[fa, fb].map((f) => (
                <th
                  key={f.id}
                  scope="col"
                  className="px-4 py-2.5 text-left align-top text-sm font-semibold wrap-anywhere max-lg:px-2.5"
                >
                  {rotuloDoContato(f, t)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {linhas.map((linha) => {
              const igual = ehIgual(linha.celulas[0], linha.celulas[1]);
              return (
                <tr key={linha.rotulo} className="border-b border-border last:border-0">
                  <th
                    scope="row"
                    className="px-4 py-2.5 text-left text-xs font-semibold text-text-subtle max-lg:px-3 max-lg:text-[13px] max-lg:font-normal"
                  >
                    {linha.rotulo}
                  </th>
                  <td className="min-w-0 px-4 py-3 align-middle max-lg:px-2.5 max-lg:align-top max-lg:text-[13.5px] max-lg:wrap-anywhere">
                    <Valores itens={linha.celulas[0]} />
                  </td>
                  <td className="min-w-0 px-4 py-3 align-middle max-lg:px-2.5 max-lg:align-top max-lg:text-[13.5px] max-lg:wrap-anywhere">
                    {igual ? (
                      <span className="text-[13px] text-text-subtle">{t("igual nas duas")}</span>
                    ) : (
                      <Valores itens={linha.celulas[1]} />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
