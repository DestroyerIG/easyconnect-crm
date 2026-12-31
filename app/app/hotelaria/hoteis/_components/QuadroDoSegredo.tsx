"use client";

import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { copyToClipboard } from "@/lib/clipboard";
import { comOCabecalho } from "@/lib/hotelaria/cabecalho";

/** Um texto que se copia inteiro: endereço, segredo. */
export function ParaCopiar({ texto }: { texto: string }) {
  const t = useT();
  async function copiar() {
    if (await copyToClipboard(texto)) toast.success(t("Copiado."));
    else toast.error(t("Não consegui copiar. Selecione o texto e copie à mão."));
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <code className="quina-p min-w-0 bg-accent-50 px-3 py-2 font-sans text-[15px] break-all dark:bg-accent-soft">
        {texto}
      </code>
      <Button type="button" variant="outline" size="sm" onClick={() => void copiar()}>
        {t("Copiar")}
      </Button>
    </div>
  );
}

/** O segredo do webhook, exibido UMA vez (criação e giro). Não é guardado em lugar nenhum da tela. */
export function QuadroDoSegredo({ segredo }: { segredo: string }) {
  const t = useT();
  return (
    <div className="quina grid gap-2 border border-espera p-4" role="alert">
      <p className="font-semibold">{t("Guarde este segredo agora. Ele não aparece de novo.")}</p>
      <ParaCopiar texto={segredo} />
      <p className="text-text-muted">
        {comOCabecalho(
          t("Cole no sistema do hotel (ou no n8n ou Make) no cabeçalho {cabecalho}. Se perder, gere outro em Reservas."),
        )}
      </p>
    </div>
  );
}
