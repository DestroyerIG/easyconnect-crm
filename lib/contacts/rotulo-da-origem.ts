import { ORIGEM_AGENDA_DO_CELULAR } from "@/lib/leads/origem-do-contato";

/**
 * Os rótulos de `source` que a tela de contatos já conhece (o filtro de origem).
 * Cada ramo chama `t()` com o LITERAL: chave em variável não é achada pelo guarda
 * de espanhol e sairia em português (`i18n-espanhol-cobre-a-tela`).
 */
export function rotuloDaOrigem(source: string, t: (texto: string) => string): string {
  switch (source) {
    case "manual":
      return t("Cadastro manual");
    case "whatsapp":
      return "WhatsApp";
    case "site":
      return t("Site (landing page)");
    case "whatsapp_group":
      return t("Grupo do WhatsApp");
    case "prospecting":
      return t("Prospecção");
    case "voip":
      return t("Ligação");
    case "telegram":
      return "Telegram";
    case "webchat":
      return t("Chat do site");
    case "sms":
      return "SMS";
    case "nuvemshop":
      return "Nuvemshop";
    case "import_csv":
      return t("Importado (CSV)");
    case ORIGEM_AGENDA_DO_CELULAR:
      return t("Agenda do celular");
    case "meta_ads":
      return t("Anúncio da Meta");
    case "google_ads":
      return t("Anúncio do Google");
    default:
      return source;
  }
}
