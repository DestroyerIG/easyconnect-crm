"use client";

import { useState, type FormEvent } from "react";

import { mensagemDeErro } from "@/components/crm-b2b/BuscarEEscolher";
import { CampoEmpresa, type EmpresaEscolhida } from "@/components/crm-b2b/CampoEmpresa";
import { CamposDoVinculo, corpoDoVinculo, type Vinculo } from "@/components/crm-b2b/CamposDoVinculo";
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

/** Nome e e-mail da pessoa e, no mesmo lugar, o cargo e o papel na empresa principal dela. */
export function EditarPessoa({
  pessoa,
  principal,
  aoFechar,
  aoSalvar,
}: {
  pessoa: { id: string; full_name: string; email: string | null };
  principal: { id: string; empresa: string; vinculo: Vinculo } | null;
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  const t = useT();
  const [nome, setNome] = useState(pessoa.full_name);
  const [email, setEmail] = useState(pessoa.email ?? "");
  const [empresa, setEmpresa] = useState<EmpresaEscolhida | null>(null);
  const [vinculo, setVinculo] = useState<Vinculo>(principal?.vinculo ?? { job_title: "", papel: null });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (salvando || !nome.trim()) return;
    setSalvando(true);
    setErro(null);
    const generica = t("Não foi possível salvar.");
    const enviar = async (url: string, method: string, corpo: unknown) =>
      mensagemDeErro(
        await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) }),
        generica,
      );
    try {
      let falha = await enviar(`/api/v1/people/${pessoa.id}`, "PATCH", { full_name: nome.trim(), email: email.trim() || null });
      if (!falha && principal) falha = await enviar(`/api/v1/company-people/${principal.id}`, "PATCH", corpoDoVinculo(vinculo));
      if (!falha && !principal && empresa) {
        falha = await enviar("/api/v1/company-people", "POST", {
          company_id: empresa.id,
          person_id: pessoa.id,
          ...corpoDoVinculo(vinculo),
        });
      }
      if (falha) {
        setErro(falha);
        return;
      }
      aoSalvar();
      aoFechar();
    } catch {
      setErro(generica);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && !salvando && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Editar pessoa")}</DialogTitle>
          {principal ? (
            <DialogDescription>
              {t("O cargo e o papel são na {empresa}.").replace("{empresa}", principal.empresa)}
            </DialogDescription>
          ) : null}
        </DialogHeader>
        <form className="grid gap-4" onSubmit={(e) => void salvar(e)}>
          <Campo nome={t("Nome")} para="editar-pessoa-nome">
            <input id="editar-pessoa-nome" className={CAMPO} value={nome} maxLength={300} onChange={(e) => setNome(e.target.value)} />
          </Campo>
          <Campo nome={t("E-mail")} para="editar-pessoa-email" opcional>
            <input id="editar-pessoa-email" type="email" className={CAMPO} value={email} onChange={(e) => setEmail(e.target.value)} />
          </Campo>
          {principal ? null : <CampoEmpresa id="editar-pessoa-empresa" valor={empresa} onChange={setEmpresa} />}
          {principal || empresa ? <CamposDoVinculo valor={vinculo} onChange={setVinculo} /> : null}
          {erro ? (
            <p className="text-error-fg" role="alert">
              {erro}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={aoFechar}>
              {t("Cancelar")}
            </Button>
            <Button type="submit" disabled={!nome.trim() || salvando}>
              {salvando ? t("Salvando…") : t("Salvar")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
