"use client";

import { useState, type FormEvent } from "react";

import { CamposDoVinculo, corpoDoVinculo, VINCULO_VAZIO, type Vinculo } from "@/components/crm-b2b/CamposDoVinculo";
import { CAMPO, Campo } from "@/components/tela/Campo";
import { Button } from "@/components/ui/button";
import { useActiveOrg } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { perfilDoPais } from "@/lib/legal/perfil-do-pais";

interface Props {
  empresaId: string;
  /** Chamado depois de gravar com sucesso. */
  onSalvo: () => void;
  /** Botão da esquerda ("Cancelar" no diálogo da empresa, "Pular por agora" no passo 2 do cadastro). */
  rotuloSecundario: string;
  onSecundario: () => void;
  /** Avisa o diálogo de fora, para ele não fechar (Esc, X) no meio da gravação. */
  onSalvandoChange?: (salvando: boolean) => void;
}

/**
 * Pessoa nova com o contato dela (telefone/e-mail), já ligada à empresa. Uma
 * chamada só (`POST /api/v1/companies/:id/contatos`): o servidor cria pessoa,
 * contato e vínculos, e desfaz tudo se algo falhar. Serve ao diálogo da página
 * da empresa e ao 2º passo do "Nova empresa". O estado nasce e morre com o
 * formulário (quem usa o monta de novo a cada abertura).
 */
export function FormPessoaComContato({
  empresaId,
  onSalvo,
  rotuloSecundario,
  onSecundario,
  onSalvandoChange,
}: Props) {
  const t = useT();
  const perfil = perfilDoPais(useActiveOrg()?.country);
  const [nome, setNome] = useState("");
  const [vinculo, setVinculo] = useState<Vinculo>(VINCULO_VAZIO);
  const [telefone, setTelefone] = useState("");
  const [email, setEmail] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  function mudaSalvando(v: boolean) {
    setSalvando(v);
    onSalvandoChange?.(v);
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (salvando || !nome.trim()) return;
    mudaSalvando(true);
    setErro(null);
    try {
      const res = await fetch(`/api/v1/companies/${empresaId}/contatos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: nome.trim(),
          ...corpoDoVinculo(vinculo),
          phone_number: telefone.trim() || undefined,
          email: email.trim() || undefined,
        }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        // A frase útil ("Telefone deve ter DDD + número…") vem em `issues`; `message` é o genérico.
        const campo = json?.error?.details?.issues?.[0]?.message as string | undefined;
        // O servidor responde em português. As duas frases que este formulário
        // provoca de verdade (e-mail inválido, telefone repetido) saem traduzidas,
        // cada uma com o seu literal — t() não recebe chave montada em runtime.
        const doServidor = campo || json?.error?.message;
        const traduzidas: Record<string, string> = {
          "E-mail inválido.": t("E-mail inválido."),
          "Já existe um contato com este telefone.": t("Já existe um contato com este telefone."),
        };
        setErro(doServidor ? (traduzidas[doServidor] ?? doServidor) : t("Não foi possível salvar."));
        return;
      }
      onSalvo();
    } finally {
      mudaSalvando(false);
    }
  }

  return (
    <form onSubmit={(e) => void salvar(e)} className="grid gap-4">
      <Campo nome={t("Nome")} para="pc-nome">
        <input
          id="pc-nome"
          className={CAMPO}
          autoFocus
          value={nome}
          maxLength={200}
          onChange={(e) => setNome(e.target.value)}
        />
      </Campo>
      <CamposDoVinculo valor={vinculo} onChange={setVinculo} />
      <Campo nome={t("Telefone ou WhatsApp")} para="pc-telefone">
        <input
          id="pc-telefone"
          className={CAMPO}
          inputMode="tel"
          placeholder={perfil.telefoneExemplo}
          value={telefone}
          onChange={(e) => setTelefone(e.target.value)}
        />
      </Campo>
      <Campo
        nome={t("E-mail")}
        para="pc-email"
        ajuda={t("Sem telefone nem e-mail, só a pessoa é cadastrada, ligada à empresa.")}
      >
        <input
          id="pc-email"
          className={CAMPO}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Campo>
      {erro ? (
        <p className="text-error-fg" role="alert">
          {erro}
        </p>
      ) : null}
      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" onClick={onSecundario} disabled={salvando}>
          {rotuloSecundario}
        </Button>
        <Button type="submit" disabled={salvando || !nome.trim()}>
          {salvando ? t("Salvando…") : t("Salvar")}
        </Button>
      </div>
    </form>
  );
}
