"use client";
import { useEffect, useState } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { MagnifyingGlass } from "@/lib/ui/icons";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { CommandPalette } from "@/components/shell/CommandPalette";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";

const PEDIDO = "abrir-a-busca-geral";

/** Abre a busca geral de qualquer lugar (a tela "Mais" do celular usa). */
export function abrirABusca() {
  window.dispatchEvent(new Event(PEDIDO));
}

/**
 * `lugar`: "barra" é a lupa da barra do topo no computador; "oculto" não desenha
 * botão, só atende o Ctrl K e o `abrirABusca()` (é como fica no celular). A casca
 * monta UMA busca só (`useTelaLarga`), então o atalho e a paleta continuam únicos.
 */
export function SearchTrigger({ lugar = "topo" }: { lugar?: "topo" | "barra" | "oculto" }) {
  const t = useT();
  const [open, setOpen] = useState(false);

  // `enableOnFormTags`: o atalho precisa funcionar com o cursor dentro do
  // composer do inbox, que é onde o operador passa o dia.
  useHotkeys("mod+k", () => setOpen(true), { preventDefault: true, enableOnFormTags: true });

  useEffect(() => {
    const abrir = () => setOpen(true);
    window.addEventListener(PEDIDO, abrir);
    return () => window.removeEventListener(PEDIDO, abrir);
  }, []);

  if (lugar === "oculto") return <CommandPalette open={open} onOpenChange={setOpen} />;

  if (lugar === "barra") {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t("Buscar...")}
          title={`${t("Buscar...")} (Ctrl K)`}
          className="relative grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-white transition-colors hover:bg-white/15"
        >
          <IconeDoMenu nome="search" />
        </button>
        <CommandPalette open={open} onOpenChange={setOpen} />
      </>
    );
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="gap-2 text-text lg:w-full lg:max-w-[420px] lg:justify-start lg:border-transparent lg:bg-surface-elevated lg:shadow-none lg:hover:border-border-strong lg:hover:bg-surface-elevated"
        onClick={() => setOpen(true)}
      >
        <MagnifyingGlass size={14} aria-hidden />
        {/* Rótulo visível e atalho só de `lg` para cima. Com eles, o botão mede 139 px e não
            encolhe: entre 768 e ~830 px, com um botão a mais no topo (o do módulo
            conectado), ele passava por cima do seletor de organização. O rótulo segue
            para leitor de tela em toda largura. */}
        <span className="text-muted-foreground max-lg:sr-only">{t("Buscar...")}</span>
        <kbd className="ml-auto hidden lg:inline rounded-sm bg-surface px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-border">⌘K</kbd>
      </Button>
      <CommandPalette open={open} onOpenChange={setOpen} />
    </>
  );
}
