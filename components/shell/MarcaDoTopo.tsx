"use client";
import { LogotipoDoProduto } from "@/components/branding/MarcaDoProduto";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { marcaEhADoProduto } from "@/lib/branding";
import { useMarcaDaInstalacao } from "@/lib/branding/contexto";
import { cn } from "@/lib/utils";

/**
 * A marca na barra do topo: a da organização, senão a da instalação, senão a do
 * produto. `||` no logo, e não `??`: vazio é ausência de logo, não logo em branco.
 *
 * A barra é escura nos dois temas. Por isso a arte para fundo escuro é a que
 * aparece, e a arte única (sem versão escura) ganha um selo branco. `data-logo` e
 * `data-logo-selo` são os ganchos dos templates de Aparência (`lib/aparencia/css.ts`).
 */
export function MarcaDoTopo({ className }: { className?: string }) {
  const { activeOrg } = useAuth();
  const brand = useMarcaDaInstalacao();
  const nome = activeOrg?.marca?.nome ?? brand.name;
  const logo = activeOrg?.marca?.logoUrl || brand.logoUrl;
  const logoEscuro =
    activeOrg?.marca?.logoDarkUrl !== undefined
      ? activeOrg.marca.logoDarkUrl
      : activeOrg?.marca?.logoUrl
        ? null
        : brand.logoDarkUrl;

  if (logo || logoEscuro) {
    return (
      <span
        data-logo-selo={logoEscuro ? undefined : ""}
        className={cn("block min-w-0", !logoEscuro && "quina-p bg-white px-2 py-1", className)}
      >
        {/* <img>, e não next/image: a URL vem de quem hospeda, e o next/image exige
            lista de domínios fechada na construção da imagem. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={logoEscuro || logo || ""}
          alt={nome}
          data-logo={logoEscuro ? "escuro" : undefined}
          className="h-7 w-auto max-w-[min(10rem,100%)] object-contain"
        />
      </span>
    );
  }
  if (marcaEhADoProduto({ name: nome, logoUrl: null })) {
    return <LogotipoDoProduto nome={nome} sobreEscuro className={cn("h-7 w-auto max-w-[170px]", className)} />;
  }
  return (
    <span className={cn("block max-w-44 min-w-0 truncate font-display text-lg font-semibold", className)} title={nome}>
      {nome}
    </span>
  );
}
