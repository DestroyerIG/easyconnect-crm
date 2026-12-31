"use client";

import { format } from "date-fns";
import type { ReactNode } from "react";

import { AvatarDoContato } from "@/components/contacts/AvatarDoContato";
import { DocumentoDaFicha } from "@/components/contacts/DocumentoDaFicha";
import { NiveisDaOrigem } from "@/components/contacts/NiveisDaOrigem";
import { TelefonesDaFicha } from "@/components/contacts/TelefonesDaFicha";
import { DadosEmPares, QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { diaSemHora, useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { linhasDosCamposEmLeitura } from "@/lib/contacts/campos-do-contato-em-leitura";
import { rotuloDaOrigem } from "@/lib/contacts/rotulo-da-origem";
import { rotuloParaAEquipe } from "@/lib/contacts/rotulo-do-contato";
import type { OrigemDoContato } from "@/lib/leads/origem-do-contato";
import { PAIS_PADRAO, type perfilDoPais } from "@/lib/legal/perfil-do-pais";
import type { CustomFieldDef } from "@/lib/schemas/settings";
import type { Contact } from "@/lib/types/contacts";

/** Tudo que se sabe da pessoa: telefones, endereço, links, etiquetas, campos e de onde veio. */
export function DadosDaFicha({
  contato,
  campos,
  moeda,
  perfil,
  origem,
  podeEditar,
  podeVerDocumento,
  links,
  etiquetas,
  aoMudarFoto,
  children,
}: {
  contato: Contact;
  campos: readonly CustomFieldDef[];
  moeda: string;
  perfil: ReturnType<typeof perfilDoPais>;
  origem: OrigemDoContato;
  podeEditar: boolean;
  podeVerDocumento: boolean;
  links: ReactNode;
  etiquetas: ReactNode;
  aoMudarFoto: () => void;
  children?: ReactNode;
}) {
  const t = useT();
  const escrever = useDataEscrita();
  const linhas = linhasDosCamposEmLeitura(campos, contato.custom_fields, moeda);
  const endereco = [
    contato.street,
    contato.number,
    contato.complement,
    contato.district,
    contato.city,
    contato.state,
    contato.zip_code,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-3.5 md:gap-5 lg:grid-cols-2">
      <TelefonesDaFicha contato={contato} podeEditar={podeEditar} />
      <QuadroDaTela titulo={t("Dados")} data-testid="visao-geral">
        <DadosEmPares
          pares={[
            [t("E-mail"), contato.email ?? t("Não informado")],
            [t("Aniversário"), contato.birthdate ? format(diaSemHora(contato.birthdate), "dd/MM/yyyy") : t("Não informado")],
            [t("Endereço"), endereco || t("Não informado")],
          ]}
        />
        <dl className="m-0 mt-[9px]">
          <DocumentoDaFicha
            contatoId={contato.id}
            temDocumento={contato.cpf_available}
            rotulo={perfil.documento.rotulo}
            podeVer={podeVerDocumento}
            mascararComoCpf={perfil.codigo === PAIS_PADRAO}
          />
        </dl>
        <DadosEmPares
          className="mt-[9px]"
          pares={[
            [t("Tipo"), contato.contact_type === "fornecedor" ? t("Fornecedor") : t("Cliente")],
            [
              t("Nome no WhatsApp"),
              contato.display_name && contato.display_name !== contato.name ? contato.display_name : null,
            ],
            [
              t("Nome na agenda do celular"),
              contato.address_book_name ? (
                <>
                  {contato.address_book_name}
                  <span className="block text-sm font-normal text-text-muted">{t("Só a equipe vê.")}</span>
                </>
              ) : null,
            ],
          ]}
        />
        {linhas.length > 0 && (
          <div data-testid="campos-personalizados" className="mt-[9px]">
            <DadosEmPares pares={linhas.map((l) => [l.rotulo, l.valor] as const)} />
          </div>
        )}
      </QuadroDaTela>
      {links}
      <QuadroDaTela titulo={t("Etiquetas")}>{etiquetas}</QuadroDaTela>
      <QuadroDaTela titulo={t("De onde veio")} data-testid="origem-do-contato">
        <dl className="m-0 grid gap-[9px]">
          <div className="flex items-baseline justify-between gap-3.5">
            <dt className="flex-none text-text-muted">{t("Veio por")}</dt>
            <dd className="m-0 min-w-0 text-right font-semibold wrap-anywhere">
              {rotuloDaOrigem(origem.origem, t)}
            </dd>
          </div>
          <NiveisDaOrigem origem={origem} doKit />
        </dl>
        <DadosEmPares
          className="mt-[9px]"
          pares={[
            [t("Entrou em"), escrever(contato.created_at)],
            [t("Última atividade"), contato.last_activity_at ? escrever(contato.last_activity_at, { hora: true }) : null],
          ]}
        />
        {origem.inferidaPorHorario && (
          <p className="mt-2 text-sm text-text-muted">
            {t("Provável: deduzida pelo horário do clique. A mensagem chegou sem o código do link.")}
          </p>
        )}
      </QuadroDaTela>
      <QuadroDaTela titulo={t("Foto")}>
        <AvatarDoContato
          contactId={contato.id}
          nome={rotuloParaAEquipe(contato, t)}
          origem={contato.avatar_source}
          versao={contato.avatar_updated_at}
          podeEditar={podeEditar}
          onMudou={aoMudarFoto}
        />
      </QuadroDaTela>
      {children}
    </div>
  );
}
