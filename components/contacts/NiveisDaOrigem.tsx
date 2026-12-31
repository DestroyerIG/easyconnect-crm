import { useT } from "@/hooks/i18n/useT";
import type { OrigemDoContato } from "@/lib/leads/origem-do-contato";

const ROTULO_PADRAO = "text-xs uppercase text-muted-foreground";

function NivelDaOrigem({
  rotulo,
  valor,
  classe,
}: {
  rotulo: string;
  valor: string | null;
  classe: { div?: string; dt: string; dd: string };
}) {
  if (!valor) return null;
  return (
    <div className={classe.div}>
      <dt className={classe.dt}>{rotulo}</dt>
      <dd className={classe.dd}>{valor}</dd>
    </div>
  );
}

/** `doKit`: nome à esquerda e valor à direita, como na ficha do contato. */
export function NiveisDaOrigem({ origem, doKit = false }: { origem: OrigemDoContato; doKit?: boolean }) {
  const t = useT();
  const classe = doKit
    ? {
        div: "flex items-baseline justify-between gap-3.5",
        dt: "flex-none text-text-muted",
        dd: "m-0 min-w-0 text-right font-semibold wrap-anywhere",
      }
    : { div: undefined, dt: ROTULO_PADRAO, dd: "mt-1 break-words" };
  return (
    <>
      <NivelDaOrigem rotulo={t("Campanha")} valor={origem.campanha} classe={classe} />
      <NivelDaOrigem
        rotulo={origem.googleAds ? t("Grupo de anúncios") : t("Conjunto")}
        valor={origem.conjunto}
        classe={classe}
      />
      <NivelDaOrigem rotulo={t("Anúncio")} valor={origem.anuncio} classe={classe} />
      <NivelDaOrigem rotulo={t("Palavra-chave")} valor={origem.palavraChave} classe={classe} />
      <NivelDaOrigem rotulo={t("Conta do Google Ads")} valor={origem.contaGoogle} classe={classe} />
      <NivelDaOrigem rotulo={t("Posicionamento")} valor={origem.posicionamento} classe={classe} />
      {origem.semPosicionamentoDeAnuncio && (
        <div className={classe.div}>
          <dt className={classe.dt}>{t("Posicionamento")}</dt>
          <dd className={doKit ? "m-0 min-w-0 text-right text-text-muted" : "mt-1 text-sm text-muted-foreground"}>
            {t("A plataforma não informa o posicionamento de cada clique em anúncio.")}
          </dd>
        </div>
      )}
    </>
  );
}
