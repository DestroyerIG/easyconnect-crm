"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { CamposDaEmpresa, corpoDaEmpresa, formDaEmpresa } from "@/components/crm-b2b/CamposDaEmpresa";
import { FormPessoaComContato } from "@/components/crm-b2b/FormPessoaComContato";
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

/** Cria a empresa e, na mesma janela, pergunta quem fala por ela. Termina na ficha. */
export function NovaEmpresa({ aoFechar }: { aoFechar: () => void }) {
  const t = useT();
  const router = useRouter();
  const [form, setForm] = useState(() => formDaEmpresa());
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [criada, setCriada] = useState<{ id: string; nome: string } | null>(null);
  const [salvandoPessoa, setSalvandoPessoa] = useState(false);

  async function criar() {
    setSalvando(true);
    setErro(null);
    const res = await fetch("/api/v1/companies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...corpoDaEmpresa(form), enrich: true }),
    }).catch(() => null);
    const json = await res?.json().catch(() => null);
    setSalvando(false);
    const id = (json?.data as { id?: string } | undefined)?.id;
    if (!res?.ok || !id) {
      setErro(json?.error?.message ?? t("Não consegui criar a empresa."));
      return;
    }
    // A janela não volta ao formulário: sem CNPJ não há trava de repetida, e um
    // formulário cheio convidaria a criar a mesma empresa duas vezes.
    setCriada({ id, nome: form.trade_name || form.legal_name || form.cnpj });
  }

  /** Toda saída do segundo passo (Salvar, Pular, Esc, X) termina na ficha da empresa. */
  function sair() {
    if (salvandoPessoa) return;
    aoFechar();
    if (criada) router.push(`/app/companies/${criada.id}`);
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && sair()}>
      <DialogContent
        onInteractOutside={(e) => criada && e.preventDefault()}
        onEscapeKeyDown={(e) => salvandoPessoa && e.preventDefault()}
      >
        {criada ? (
          <>
            <DialogHeader>
              <DialogTitle>{t("Quem fala por {nome}?").replace("{nome}", criada.nome)}</DialogTitle>
              <DialogDescription role="status">{t("Empresa criada")}</DialogDescription>
            </DialogHeader>
            <FormPessoaComContato
              empresaId={criada.id}
              rotuloSecundario={t("Pular por agora")}
              onSecundario={sair}
              onSalvandoChange={setSalvandoPessoa}
              onSalvo={() => {
                aoFechar();
                router.push(`/app/companies/${criada.id}`);
              }}
            />
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t("Nova empresa")}</DialogTitle>
            </DialogHeader>
            <CamposDaEmpresa prefixo="nova-empresa" valor={form} onChange={setForm} />
            {erro ? (
              <p className="text-error-fg" role="alert">
                {erro}
              </p>
            ) : null}
            <DialogFooter>
              <Button variant="outline" onClick={aoFechar}>
                {t("Cancelar")}
              </Button>
              <Button
                disabled={salvando || !(form.legal_name.trim() || form.trade_name.trim() || form.cnpj.trim())}
                onClick={() => void criar()}
              >
                {salvando ? t("Salvando…") : t("Criar empresa")}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
