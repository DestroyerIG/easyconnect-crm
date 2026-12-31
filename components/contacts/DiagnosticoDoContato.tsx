"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Campo, CAMPO } from "@/components/tela/Campo";
import { DadosEmPares, QuadroDaTela } from "@/components/tela/QuadroDaTela";
import { Selo } from "@/components/tela/Selo";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useUpdateContact } from "@/hooks/contacts/useUpdateContact";
import { useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";
import { showApiError } from "@/components/feedback/ApiErrorToast";
import { apiClient } from "@/lib/api/client";
import {
  autoriaDoUsuario,
  cnpjInvalido,
  escritoPelaIA,
  gravacaoDaAba,
  lerDiagnostico,
  TETO_DO_DIAGNOSTICO,
  textosDoDiagnostico,
  type CampoDeTexto,
  type TextosDoDiagnostico,
} from "@/lib/contacts/diagnostico-do-contato";
import { lerLinks, type LinksDoContato } from "@/lib/leads/links-de-contato";
import type { Contact } from "@/lib/types/contacts";

interface Props {
  contato: Contact;
  /** `agent` ou acima, fora do suporte só-leitura e com o contato não anonimizado. */
  podeEditar: boolean;
  /** Quem está logado: vira `usuario:<id>` em `diag_por` quando o diagnóstico muda. */
  usuarioId: string;
}

/**
 * A aba "Sobre a empresa" da ficha: os dados da EMPRESA que a prospecção usa.
 *
 * Nada aqui lê `custom_fields` pelo nome da chave: a leitura e a escrita são
 * do esquema central (`lib/contacts/diagnostico-do-contato.ts`). O PATCH SUBSTITUI o `custom_fields`
 * inteiro e não confere versão, então salvar RELÊ a ficha antes e manda o
 * objeto relido com só as chaves que a pessoa mudou (`gravacaoDaAba`): o que
 * outro caminho gravou enquanto ela escrevia, e os campos da organização que
 * esta aba não mostra, voltam como estão no servidor.
 *
 * A `key` no pai remonta o formulário quando a TELA relê o contato (depois de
 * salvar, por exemplo). Ela não protege contra gravação concorrente: quem
 * protege é a releitura no `salvar`.
 */
export function DiagnosticoDoContato({ contato, podeEditar, usuarioId }: Props) {
  const t = useT();
  const escrever = useDataEscrita();
  const [editando, setEditando] = useState(false);
  const diagnostico = lerDiagnostico(contato.custom_fields);
  const daIA = escritoPelaIA(diagnostico);

  const textos = textosDoDiagnostico(diagnostico);
  return (
    <QuadroDaTela
      titulo={daIA ? t("O que a IA entendeu") : t("Sobre a empresa")}
      frase={
        daIA
          ? t("Revise antes de usar.")
          : diagnostico.em
            ? t("Atualizado em {data}.").replace("{data}", escrever(diagnostico.em))
            : t("Para quem vende a empresas.")
      }
      aoLado={daIA ? <Selo tom="ia">{t("Escrito pela IA")}</Selo> : null}
      data-testid="diagnostico-do-contato"
    >
      <DadosEmPares
        className="mt-3"
        pares={[
          [t("Setor"), diagnostico.segmento || t("Não informado")],
          [t("CNPJ"), textos.cnpj || t("Não informado")],
        ]}
      />
      <Texto titulo={t("Onde podemos ajudar")} texto={diagnostico.resumo} />
      <Texto titulo={t("O que oferecer")} texto={diagnostico.oferta} />
      <Texto titulo={t("Observações da equipe")} texto={diagnostico.observacoes} />
      {podeEditar && (
        <Button type="button" variant="outline" size="sm" className="mt-4" onClick={() => setEditando(true)}>
          {t("Editar")}
        </Button>
      )}
      {podeEditar && (
        <Dialog open={editando} onOpenChange={setEditando}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{daIA ? t("Editar o que a IA entendeu") : t("Sobre a empresa")}</DialogTitle>
              {daIA && (
                <DialogDescription>
                  {t("Ao salvar uma mudança no que podemos ajudar ou oferecer, o aviso “Escrito pela IA” some.")}
                </DialogDescription>
              )}
            </DialogHeader>
            <FormularioDoDiagnostico contato={contato} usuarioId={usuarioId} aoFechar={() => setEditando(false)} />
          </DialogContent>
        </Dialog>
      )}
    </QuadroDaTela>
  );
}

function Texto({ titulo, texto }: { titulo: string; texto?: string }) {
  if (!texto) return null;
  return (
    <>
      <h3 className="mt-4 font-display text-lg leading-tight font-semibold">{titulo}</h3>
      <p className="mt-0.5 whitespace-pre-wrap text-text-muted wrap-anywhere">{texto}</p>
    </>
  );
}

function FormularioDoDiagnostico({
  contato,
  usuarioId,
  aoFechar,
}: {
  contato: Contact;
  usuarioId: string;
  aoFechar: () => void;
}) {
  const t = useT();
  const atualizar = useUpdateContact(contato.id);
  const [inicial] = useState<TextosDoDiagnostico>(() =>
    textosDoDiagnostico(lerDiagnostico(contato.custom_fields)),
  );
  const [textos, setTextos] = useState<TextosDoDiagnostico>(inicial);
  const [links] = useState<LinksDoContato>(() => lerLinks(contato.custom_fields));
  // O erro só aparece DEPOIS da primeira tentativa de salvar, como no
  // formulário de links do funil: CNPJ pela metade não é erro de quem digita.
  const [tentouSalvar, setTentouSalvar] = useState(false);
  const [relendo, setRelendo] = useState(false);
  const ocupado = relendo || atualizar.isPending;
  const cnpjRecusado = cnpjInvalido(textos.cnpj);

  function definir(campo: CampoDeTexto, valor: string) {
    setTextos((atual) => ({ ...atual, [campo]: valor }));
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setTentouSalvar(true);
    if (cnpjRecusado) {
      toast.error(t("O CNPJ digitado não é válido. Confira e salve de novo."));
      return;
    }
    setRelendo(true);
    try {
      // A ficha RELIDA agora, não a cópia de quando a aba abriu: o PATCH troca
      // o objeto inteiro, e o que outra pessoa (ou a campanha) gravou nesse
      // meio-tempo não pode sumir. Só as chaves que esta pessoa mudou são tocadas.
      let relido: Contact;
      try {
        relido = (await apiClient.get<{ data: Contact }>(`/api/v1/contacts/${contato.id}`)).data;
      } catch (err) {
        showApiError(err);
        return;
      }
      await atualizar.mutateAsync({
        custom_fields: gravacaoDaAba(relido.custom_fields, {
          inicial,
          editado: textos,
          linksIniciais: links,
          linksEditados: links,
          autor: autoriaDoUsuario(usuarioId),
        }),
      });
      toast.success(t("Alterações salvas."));
      aoFechar();
    } catch {
      // `useUpdateContact` já mostra o erro da API.
    } finally {
      setRelendo(false);
    }
  }

  return (
    <form onSubmit={salvar} className="grid gap-4" data-testid="formulario-do-diagnostico">
      <Campo nome={t("Setor")} para="diag-segmento">
        <input
          id="diag-segmento"
          className={CAMPO}
          value={textos.segmento}
          onChange={(e) => definir("segmento", e.target.value)}
          maxLength={TETO_DO_DIAGNOSTICO.segmento}
          placeholder={t("Ex.: clínica odontológica")}
        />
      </Campo>
      <Campo nome={t("CNPJ")} para="diag-cnpj">
        <input
          id="diag-cnpj"
          className={CAMPO}
          value={textos.cnpj}
          onChange={(e) => definir("cnpj", e.target.value)}
          maxLength={TETO_DO_DIAGNOSTICO.cnpj}
          autoComplete="off"
          aria-invalid={(tentouSalvar && cnpjRecusado) || undefined}
        />
        {tentouSalvar && cnpjRecusado && <p className="mt-1 text-sm text-error-fg">{t("CNPJ inválido.")}</p>}
      </Campo>
      {(
        [
          ["resumo", t("Onde podemos ajudar")],
          ["oferta", t("O que oferecer")],
          ["observacoes", t("Observações da equipe")],
        ] as const
      ).map(([campo, nome]) => (
        <Campo key={campo} nome={nome} para={`diag-${campo}`}>
          <textarea
            id={`diag-${campo}`}
            rows={3}
            className={CAMPO}
            value={textos[campo]}
            onChange={(e) => definir(campo, e.target.value)}
            maxLength={TETO_DO_DIAGNOSTICO[campo]}
          />
        </Campo>
      ))}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={ocupado} onClick={aoFechar}>
          {t("Cancelar")}
        </Button>
        <Button type="submit" disabled={ocupado}>
          {ocupado ? t("Salvando…") : t("Salvar")}
        </Button>
      </DialogFooter>
    </form>
  );
}
