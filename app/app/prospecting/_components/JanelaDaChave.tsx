"use client";

import { useState } from "react";

import { CAMPO, Campo } from "@/components/tela/Campo";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useT } from "@/hooks/i18n/useT";

import type { Prospeccao } from "./useProspeccao";

/** A chave do serviço de busca. Só entra: a tela nunca a mostra de volta. */
export function JanelaDaChave({ p, aberta, aoFechar }: { p: Prospeccao; aberta: boolean; aoFechar: () => void }) {
  const t = useT();
  const [chave, setChave] = useState("");
  function fechar() {
    setChave("");
    aoFechar();
  }
  return (
    <Dialog open={aberta} onOpenChange={(v) => !v && fechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Chave da Apify")}</DialogTitle>
          <DialogDescription>{t("É o serviço que consulta o Google Maps.")}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const salvou = await p.perform({ action: "configure", api_key: chave }, t("Chave de busca salva."));
            // O que deu errado aparece na tela de trás; a janela sai da frente nos dois casos.
            if (salvou) setChave("");
            aoFechar();
          }}
        >
          <Campo nome={t("Nova chave")} para="prospecting-key">
            <input
              id="prospecting-key"
              type="password"
              autoComplete="off"
              className={CAMPO}
              value={chave}
              onChange={(e) => setChave(e.target.value)}
              placeholder={t("Cole aqui")}
              required
              minLength={10}
            />
          </Campo>
          <p>
            {t("Ela fica guardada com segurança e não aparece de novo. Cada busca tem seu próprio limite de gasto.")}
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={fechar}>
              {t("Cancelar")}
            </Button>
            <Button type="submit" disabled={p.busy || !chave}>
              {t("Salvar chave")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
