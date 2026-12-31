"use client";

import { useState } from "react";

import { CAMPO, Campo, Segmento } from "@/components/tela/Campo";
import { DadosEmPares } from "@/components/tela/QuadroDaTela";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { diaSemHora, useDataEscrita } from "@/hooks/i18n/useDataEscrita";
import { useT } from "@/hooks/i18n/useT";

/** A última conferida antes de a proposta sair no WhatsApp. */
export function JanelaEnviar({
  cliente,
  valor,
  pagamento,
  validade,
  numero,
  ocupado,
  aoFechar,
  aoEnviar,
}: {
  cliente: string | null;
  valor: string;
  pagamento: string | null;
  validade: string | null;
  /** O nome do WhatsApp conectado, quando só há um. */
  numero: string | null;
  ocupado: boolean;
  aoFechar: () => void;
  aoEnviar: () => void;
}) {
  const t = useT();
  const dataEscrita = useDataEscrita();
  return (
    <Dialog open onOpenChange={(v) => !v && !ocupado && aoFechar()}>
      <DialogContent data-testid="enviar-proposta">
        <DialogHeader>
          <DialogTitle>
            {cliente ? t("Enviar para {nome}?").replace("{nome}", () => cliente.split(/\s+/)[0]!) : t("Enviar a proposta?")}
          </DialogTitle>
          <DialogDescription>{t("A proposta sai em PDF pela conversa no WhatsApp e ganha um número.")}</DialogDescription>
        </DialogHeader>
        <DadosEmPares
          pares={[
            [t("Valor"), valor],
            [t("Pagamento"), pagamento],
            [t("Validade"), validade ? dataEscrita(diaSemHora(validade)) : null],
            [t("Número"), numero],
          ]}
        />
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar} disabled={ocupado}>
            {t("Cancelar")}
          </Button>
          <Button onClick={aoEnviar} disabled={ocupado}>
            {ocupado ? t("Enviando…") : t("Enviar proposta")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** A resposta que chegou por telefone ou pessoalmente. */
export function JanelaResposta({
  ocupado,
  aoFechar,
  aoRegistrar,
}: {
  ocupado: boolean;
  aoFechar: () => void;
  aoRegistrar: (decisao: "aceita" | "recusada", motivo?: string) => void;
}) {
  const t = useT();
  const [decisao, setDecisao] = useState<"aceita" | "recusada">("aceita");
  const [motivo, setMotivo] = useState("");
  return (
    <Dialog open onOpenChange={(v) => !v && !ocupado && aoFechar()}>
      <DialogContent data-testid="registrar-resposta">
        <DialogHeader>
          <DialogTitle>{t("O que o cliente respondeu?")}</DialogTitle>
          <DialogDescription>{t("Use quando a resposta veio por telefone ou pessoalmente.")}</DialogDescription>
        </DialogHeader>
        <form
          id="resposta-da-proposta"
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            aoRegistrar(decisao, decisao === "recusada" ? motivo.trim() || undefined : undefined);
          }}
        >
          <Segmento
            nome={t("Resposta")}
            valor={decisao}
            aoMudar={setDecisao}
            opcoes={[
              { valor: "aceita", nome: t("Aceitou") },
              { valor: "recusada", nome: t("Recusou") },
            ]}
          />
          {decisao === "recusada" && (
            <Campo nome={t("Motivo")} para="motivo-da-recusa" opcional>
              <input
                id="motivo-da-recusa"
                className={CAMPO}
                value={motivo}
                maxLength={500}
                onChange={(e) => setMotivo(e.target.value)}
              />
            </Campo>
          )}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar} disabled={ocupado}>
            {t("Cancelar")}
          </Button>
          <Button type="submit" form="resposta-da-proposta" disabled={ocupado}>
            {ocupado ? t("Registrando…") : t("Registrar")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function JanelaDescartar({
  ocupado,
  aoFechar,
  aoDescartar,
}: {
  ocupado?: boolean;
  aoFechar: () => void;
  aoDescartar: () => void;
}) {
  const t = useT();
  return (
    <Dialog open onOpenChange={(v) => !v && !ocupado && aoFechar()}>
      <DialogContent data-testid="descartar-rascunho">
        <DialogHeader>
          <DialogTitle>{t("Descartar este rascunho?")}</DialogTitle>
          <DialogDescription>{t("O que você preencheu será perdido.")}</DialogDescription>
        </DialogHeader>
        <p>{t("As propostas já enviadas não mudam.")}</p>
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar} disabled={ocupado}>
            {t("Continuar editando")}
          </Button>
          <Button variant="destructive" data-perigo="" onClick={aoDescartar} disabled={ocupado}>
            {t("Descartar rascunho")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
