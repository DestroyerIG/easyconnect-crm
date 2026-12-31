"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

import { mensagemDeErro } from "@/components/crm-b2b/BuscarEEscolher";
import { CampoEmpresa, type EmpresaEscolhida } from "@/components/crm-b2b/CampoEmpresa";
import { CamposDoVinculo, corpoDoVinculo, VINCULO_VAZIO, type Vinculo } from "@/components/crm-b2b/CamposDoVinculo";
import { telefoneOuEmail } from "@/components/crm-b2b/telefone-ou-email";
import { CAMPO, Campo } from "@/components/tela/Campo";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/hooks/i18n/useT";

const enviar = (url: string, method: string, corpo: unknown) =>
  fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });

/**
 * Uma pessoa nova. Com empresa, uma chamada só cria pessoa, contato e vínculo. Sem
 * empresa são dois passos (pessoa, contato dela); se o segundo falhar, tentar de novo
 * repete só ele, sem criar a pessoa outra vez.
 */
export function NovaPessoa({ aoFechar, aoCriar }: { aoFechar: () => void; aoCriar: () => void }) {
  const t = useT();
  const router = useRouter();
  const [nome, setNome] = useState("");
  const [comoFalar, setComoFalar] = useState("");
  const [empresa, setEmpresa] = useState<EmpresaEscolhida | null>(null);
  const [vinculo, setVinculo] = useState<Vinculo>(VINCULO_VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const criada = useRef<string | null>(null);

  async function gravar(): Promise<string | null> {
    const generica = t("Não foi possível salvar.");
    const contato = comoFalar.trim() ? telefoneOuEmail(comoFalar) : null;
    if (comoFalar.trim() && !contato) return t("Digite um telefone com DDD ou um e-mail.");

    if (empresa && !criada.current) {
      const res = await enviar(`/api/v1/companies/${empresa.id}/contatos`, "POST", {
        full_name: nome.trim(),
        ...corpoDoVinculo(vinculo),
        ...contato,
      });
      const falha = await mensagemDeErro(res, generica);
      if (!falha) criada.current = (await res.json().catch(() => null))?.data?.person?.id ?? null;
      return falha;
    }

    if (!criada.current) {
      const res = await enviar("/api/v1/people", "POST", {
        full_name: nome.trim(),
        email: contato && "email" in contato ? contato.email : null,
      });
      const falha = await mensagemDeErro(res, generica);
      if (falha) return falha;
      criada.current = (await res.json().catch(() => null))?.data?.id ?? null;
      if (!criada.current) return generica;
    }
    if (!contato) return null;
    const res = await enviar("/api/v1/contacts", "POST", { name: nome.trim(), ...contato, source: "manual" });
    const falha = await mensagemDeErro(res, generica);
    if (falha) return falha;
    const contatoId = (await res.json().catch(() => null))?.data?.contact?.id as string | undefined;
    if (!contatoId) return generica;
    return mensagemDeErro(await enviar(`/api/v1/contacts/${contatoId}/person`, "PATCH", { person_id: criada.current }), generica);
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (salvando || !nome.trim()) return;
    setSalvando(true);
    setErro(null);
    const falha = await gravar().catch(() => t("Não foi possível salvar."));
    setSalvando(false);
    if (falha) {
      setErro(falha);
      return;
    }
    aoCriar();
    aoFechar();
    if (criada.current) router.push(`/app/people/${criada.current}`);
  }

  function fechar() {
    if (salvando) return;
    // A pessoa pode ter sido criada e só o telefone falhado: a lista precisa mostrar.
    if (criada.current) aoCriar();
    aoFechar();
  }

  return (
    <Dialog open onOpenChange={(aberto) => !aberto && fechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Nova pessoa")}</DialogTitle>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={(e) => void salvar(e)}>
          <Campo nome={t("Nome")} para="nova-pessoa-nome">
            <input
              id="nova-pessoa-nome"
              className={CAMPO}
              value={nome}
              maxLength={300}
              autoFocus
              onChange={(e) => setNome(e.target.value)}
            />
          </Campo>
          <Campo nome={t("Telefone ou e-mail")} para="nova-pessoa-contato" opcional>
            <input
              id="nova-pessoa-contato"
              className={CAMPO}
              value={comoFalar}
              onChange={(e) => setComoFalar(e.target.value)}
            />
          </Campo>
          <CampoEmpresa id="nova-pessoa-empresa" valor={empresa} onChange={setEmpresa} />
          {/* O cargo e o papel são do vínculo: sem empresa não há onde guardar. */}
          {empresa ? <CamposDoVinculo valor={vinculo} onChange={setVinculo} /> : null}
          {erro ? (
            <p className="text-error-fg" role="alert">
              {erro}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={fechar}>
              {t("Cancelar")}
            </Button>
            <Button type="submit" disabled={!nome.trim() || salvando}>
              {salvando ? t("Salvando…") : t("Criar")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
