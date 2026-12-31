"use client";

import Link from "next/link";
import { useState } from "react";

import { Campo, CAMPO, MaisOpcoes } from "@/components/tela/Campo";
import { SecaoDaTela } from "@/components/tela/SecaoDaTela";
import { TopoDaTela } from "@/components/tela/TopoDaTela";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";

import { ParaCopiar, QuadroDoSegredo } from "./QuadroDoSegredo";
import { SeletorDeFuso } from "./SeletorDeFuso";
import { SeletorDeNumero } from "./SeletorDeNumero";
import { mensagemDoErro, URL_DOS_HOTEIS } from "./tipos";

interface Criado {
  propriedade: { id: string; nome: string };
  segredo: string;
  caminho_da_entrada: string;
  aviso?: string;
}

/** Cadastro do hotel: nome, fuso e número. O segredo aparece uma vez, aqui. */
export function NovoHotel() {
  const t = useT();
  const [nome, setNome] = useState("");
  const [fuso, setFuso] = useState("America/Sao_Paulo");
  const [numero, setNumero] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [criado, setCriado] = useState<Criado | null>(null);
  const voltar = { href: "/app/hotelaria/hoteis", nome: t("Hotéis") };

  async function cadastrar(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setErro(null);
    try {
      const r = await apiClient.post<{ data: Criado }>(URL_DOS_HOTEIS, {
        nome,
        fuso,
        channel_session_id: numero,
      });
      setCriado(r.data);
    } catch (falha) {
      setErro(mensagemDoErro(falha, t("Não foi possível cadastrar o hotel.")));
    } finally {
      setSalvando(false);
    }
  }

  if (criado) {
    return (
      <div className="grid gap-5">
        <TopoDaTela
          voltar={voltar}
          titulo={t("Hotel adicionado")}
          frase={t("Para receber as reservas de {nome}, leve estes dois dados ao sistema dele.").replace(
            "{nome}",
            () => criado.propriedade.nome,
          )}
        >
          <Button asChild>
            <Link href={`/app/hotelaria/hoteis/${criado.propriedade.id}`}>{t("Abrir o hotel")}</Link>
          </Button>
        </TopoDaTela>
        <SecaoDaTela
          titulo={t("Reservas")}
          frase={t("Se o hotel ainda não usa um sistema, guarde o segredo e ligue depois.")}
        >
          <div data-testid="endereco-da-entrada">
            <p className="mb-1 font-semibold">{t("Endereço que o sistema do hotel chama")}</p>
            <ParaCopiar texto={`${window.location.origin}${criado.caminho_da_entrada}`} />
          </div>
          <QuadroDoSegredo segredo={criado.segredo} />
          {criado.aviso && <p className="text-error-fg">{criado.aviso}</p>}
        </SecaoDaTela>
      </div>
    );
  }

  return (
    <form className="grid gap-5" onSubmit={(e) => void cadastrar(e)}>
      <TopoDaTela
        voltar={voltar}
        titulo={t("Novo hotel")}
        frase={t("Só o nome é obrigatório. O resto pode vir depois.")}
      >
        <Button type="submit" disabled={salvando || !nome.trim()}>
          {salvando ? t("Salvando…") : t("Adicionar hotel")}
        </Button>
      </TopoDaTela>
      <SecaoDaTela titulo={t("Dados")} frase={t("Aparecem para a equipe e para a IA.")}>
        <Campo nome={t("Nome")} para="nome-do-hotel">
          <input
            id="nome-do-hotel"
            className={CAMPO}
            value={nome}
            maxLength={120}
            required
            placeholder={t("Como o hóspede conhece")}
            onChange={(e) => setNome(e.target.value)}
          />
        </Campo>
        <Campo
          nome={t("Número de WhatsApp do hotel")}
          para="numero-do-hotel"
          opcional
          ajuda={t("É por ele que saem as mensagens prontas da estadia.")}
        >
          <SeletorDeNumero id="numero-do-hotel" valor={numero} onChange={setNumero} />
        </Campo>
        <MaisOpcoes>
          <SeletorDeFuso id="fuso-do-hotel" valor={fuso} onChange={setFuso} />
        </MaisOpcoes>
        {erro && (
          <p role="alert" className="text-error-fg">
            {erro}
          </p>
        )}
      </SecaoDaTela>
      <SecaoDaTela titulo={t("Reservas")}>
        <p className="text-text-muted">
          {t("Ao adicionar o hotel, você recebe o endereço e o segredo para ligar o sistema de reservas dele.")}
        </p>
      </SecaoDaTela>
    </form>
  );
}
