"use client";

import { useState } from "react";
import { toast } from "sonner";

import { Campo, CAMPO } from "@/components/tela/Campo";
import { SecaoDaTela } from "@/components/tela/SecaoDaTela";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";

import { SeletorDeFuso } from "./SeletorDeFuso";
import { SeletorDeNumero } from "./SeletorDeNumero";
import { mensagemDoErro, URL_DOS_HOTEIS, type HotelDetalhado } from "./tipos";

/** O `id` do formulário: quem salva é o botão do topo da tela. */
export const FORMULARIO_DOS_DADOS = "dados-do-hotel";

const hora = (h: string | null) => (h ? h.slice(0, 5) : "");

/** Nome, fuso, horários, link de avaliação e o número de WhatsApp. */
export function AbaDados({
  hotel,
  aoSalvar,
  aoOcupar,
}: {
  hotel: HotelDetalhado;
  aoSalvar: () => Promise<void>;
  aoOcupar: (ocupado: boolean) => void;
}) {
  const t = useT();
  const [nome, setNome] = useState(hotel.nome);
  const [fuso, setFuso] = useState(hotel.fuso);
  const [checkin, setCheckin] = useState(hora(hotel.horario_checkin));
  const [checkout, setCheckout] = useState(hora(hotel.horario_checkout));
  const [link, setLink] = useState(hotel.link_de_avaliacao ?? "");
  const [numero, setNumero] = useState(hotel.channel_session_id);
  const [erro, setErro] = useState<string | null>(null);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    aoOcupar(true);
    setErro(null);
    try {
      await apiClient.patch(`${URL_DOS_HOTEIS}/${hotel.id}`, {
        nome,
        fuso,
        horario_checkin: checkin || null,
        horario_checkout: checkout || null,
        link_de_avaliacao: link.trim() || null,
        channel_session_id: numero,
      });
      toast.success(t("Dados do hotel salvos."));
      await aoSalvar();
    } catch (falha) {
      setErro(mensagemDoErro(falha, t("Não foi possível salvar os dados do hotel.")));
    } finally {
      aoOcupar(false);
    }
  }

  return (
    <form id={FORMULARIO_DOS_DADOS} className="grid gap-5" onSubmit={(e) => void salvar(e)}>
      <SecaoDaTela titulo={t("Dados")} frase={t("O que a IA informa ao hóspede.")}>
        <Campo nome={t("Nome")} para="dados-nome">
          <input
            id="dados-nome"
            className={CAMPO}
            value={nome}
            maxLength={120}
            required
            onChange={(e) => setNome(e.target.value)}
          />
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo nome={t("Entrada a partir das")} para="dados-checkin">
            <input
              id="dados-checkin"
              type="time"
              className={CAMPO}
              value={checkin}
              onChange={(e) => setCheckin(e.target.value)}
            />
          </Campo>
          <Campo nome={t("Saída até")} para="dados-checkout">
            <input
              id="dados-checkout"
              type="time"
              className={CAMPO}
              value={checkout}
              onChange={(e) => setCheckout(e.target.value)}
            />
          </Campo>
        </div>
        <Campo
          nome={t("Link de avaliação")}
          para="dados-link"
          opcional
          ajuda={t("Onde o hóspede satisfeito deixa a avaliação pública (Google, TripAdvisor, Booking).")}
        >
          <input
            id="dados-link"
            type="url"
            className={CAMPO}
            placeholder="https://"
            value={link}
            onChange={(e) => setLink(e.target.value)}
          />
        </Campo>
        {erro && (
          <p role="alert" className="text-error-fg">
            {erro}
          </p>
        )}
      </SecaoDaTela>
      <SecaoDaTela titulo={t("Mensagens")} frase={t("Por onde e em que horário o CRM fala com o hóspede.")}>
        <Campo nome={t("Número de WhatsApp do hotel")} para="dados-numero">
          <SeletorDeNumero id="dados-numero" valor={numero} onChange={setNumero} />
        </Campo>
        <SeletorDeFuso id="dados-fuso" valor={fuso} onChange={setFuso} />
      </SecaoDaTela>
    </form>
  );
}
