"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { MAXIMO_DE_FOTOS } from "@/lib/catalogo/fotos";
import type { Produto } from "@/lib/schemas/produtos";
import { CaretLeft, CaretRight, X } from "@/lib/ui/icons";

const BOTAO_DA_FOTO =
  "grid h-11 min-w-0 flex-1 place-items-center rounded-sm text-cta-forte hover:bg-accent-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden disabled:text-text-subtle disabled:opacity-50 disabled:hover:bg-transparent md:h-9";

/**
 * As fotos de UM produto: pôr, tirar e trocar a ordem. A primeira é a capa, e é
 * na ordem daqui que a IA as manda ao cliente.
 *
 * Toda mudança vai ao servidor e volta pelo `router.refresh()`: as URLs são
 * assinadas pela página, e a lista que vale é a do banco.
 */
export function FotosDoProduto({
  produto,
  urls,
  podeEditar,
}: {
  produto: Produto;
  urls: Record<string, string>;
  podeEditar: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const entradaRef = useRef<HTMLInputElement>(null);
  const fotos = produto.fotos ?? [];

  async function subir(arquivo: File) {
    setOcupado(true);
    try {
      const form = new FormData();
      form.append("file", arquivo);
      const res = await fetch(`/api/v1/products/${produto.id}/fotos`, { method: "POST", body: form });
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
        toast.error(json?.error?.message ?? t("Não consegui enviar a foto."));
        return;
      }
      toast.success(t("Foto adicionada"));
      router.refresh();
    } catch {
      toast.error(t("Não consegui enviar a foto."));
    } finally {
      setOcupado(false);
      if (entradaRef.current) entradaRef.current.value = "";
    }
  }

  async function gravarOrdem(nova: string[], aviso: string) {
    setOcupado(true);
    try {
      await apiClient.put(`/api/v1/products/${produto.id}/fotos`, { fotos: nova });
      toast.success(aviso);
      router.refresh();
    } catch (e) {
      showApiError(e);
    } finally {
      setOcupado(false);
    }
  }

  function mover(i: number, delta: -1 | 1) {
    const nova = [...fotos];
    [nova[i], nova[i + delta]] = [nova[i + delta]!, nova[i]!];
    void gravarOrdem(nova, t("Ordem das fotos salva"));
  }

  return (
    <div data-testid={`fotos-${produto.codigo}`} aria-busy={ocupado}>
      <ul className="flex flex-wrap gap-3">
        {fotos.map((caminho, i) => (
          <li key={caminho} className="w-[132px]" data-testid="foto-do-produto">
            <div className="quina relative size-[132px] overflow-hidden bg-accent-100 dark:bg-accent-soft">
              {urls[caminho] ? (
                // URL assinada e curta, de outro host: `next/image` exigiria allowlist no build.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={urls[caminho]}
                  alt={t("{nome}, foto {n}")
                    .replace("{nome}", () => produto.nome)
                    .replace("{n}", String(i + 1))}
                  className="size-full object-cover"
                />
              ) : (
                <span className="grid size-full place-items-center text-sm text-text-muted">{t("Sem prévia")}</span>
              )}
              {i === 0 ? (
                <span className="absolute bottom-2 left-2 rounded-[3px_10px_3px_10px] bg-surface px-2 py-0.5 text-sm font-semibold">
                  {t("Capa")}
                </span>
              ) : null}
            </div>
            {podeEditar ? (
              <div className="mt-1 flex">
                <button
                  type="button"
                  className={BOTAO_DA_FOTO}
                  disabled={ocupado || i === 0}
                  onClick={() => mover(i, -1)}
                  aria-label={t("Mover a foto para a esquerda")}
                >
                  <CaretLeft size={16} aria-hidden />
                </button>
                <button
                  type="button"
                  className={BOTAO_DA_FOTO}
                  disabled={ocupado}
                  onClick={() => void gravarOrdem(fotos.filter((c) => c !== caminho), t("Foto removida"))}
                  aria-label={t("Remover a foto")}
                  data-testid="remover-foto"
                >
                  <X size={16} aria-hidden />
                </button>
                <button
                  type="button"
                  className={BOTAO_DA_FOTO}
                  disabled={ocupado || i === fotos.length - 1}
                  onClick={() => mover(i, 1)}
                  aria-label={t("Mover a foto para a direita")}
                >
                  <CaretRight size={16} aria-hidden />
                </button>
              </div>
            ) : null}
          </li>
        ))}
        {podeEditar && fotos.length < MAXIMO_DE_FOTOS ? (
          <li>
            <button
              type="button"
              disabled={ocupado}
              onClick={() => entradaRef.current?.click()}
              data-testid="adicionar-foto"
              className="quina grid size-[132px] place-items-center border-2 border-dashed border-accent-300 bg-accent-50 px-3 text-center font-semibold text-cta-forte hover:bg-cta-leve focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden disabled:cursor-wait disabled:opacity-60 dark:border-border-control dark:bg-accent-soft"
            >
              {ocupado ? t("Salvando…") : t("Adicionar foto")}
            </button>
          </li>
        ) : null}
      </ul>
      {fotos.length === 0 && !podeEditar ? <p className="text-text-muted">{t("Nenhuma foto ainda.")}</p> : null}
      {podeEditar ? (
        <>
          <input
            ref={entradaRef}
            type="file"
            accept="image/jpeg,image/png"
            className="hidden"
            data-testid="arquivo-foto"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void subir(f);
            }}
          />
          <p className="mt-3 text-sm text-text-muted">{t("JPG ou PNG, até 5 MB cada.")}</p>
        </>
      ) : null}
    </div>
  );
}
