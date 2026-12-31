"use client";

import Link from "next/link";
import { useTransition } from "react";

import { useVixPresente } from "@/components/assistente/presenca";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { abrirABusca } from "@/components/shell/SearchTrigger";
import { useAreasDoMenu } from "@/components/shell/useAreasDoMenu";
import { TITULO_DA_TELA } from "@/components/tela/TopoDaTela";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { rotuloDoPapel } from "@/lib/auth/types";
import { useMarcaDaInstalacao } from "@/lib/branding/contexto";
import { useTheme } from "@/lib/theme";
import { ContadorDaFila } from "@/components/shell/ContadorDaFila";
import { ContadorDeAlertas } from "@/components/shell/ContadorDeAlertas";
import { ContadorDeComentarios } from "@/components/shell/ContadorDeComentarios";
import { ContadorDeTarefas } from "@/components/shell/ContadorDeTarefas";
import { ConnectionHealthDot } from "@/components/connections/ConnectionHealthDot";
import { SeletorDeIdioma } from "@/components/shell/SeletorDeIdioma";
import { useAtalhosDoMenu } from "@/lib/branding/atalhos-contexto";
import { hostDoAtalho } from "@/lib/branding/atalhos-do-menu";
import { TenantSwitcher } from "@/components/shell/TenantSwitcher";

function iniciais(nome: string | null, email: string): string {
  if (nome && nome.trim())
    return nome
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0])
      .join("")
      .toUpperCase();
  return email.slice(0, 2).toUpperCase();
}

const TEM_ABA: ReadonlySet<string> = new Set(["hoje", "conversas", "vendas", "agenda"]);
const LINHA =
  "flex min-h-[46px] w-full items-center gap-3 border-b border-border py-2 text-left font-semibold text-text no-underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden";
const CARTAO = "quina border border-border bg-surface px-4 pt-5 pb-4 shadow-sm";
const TITULO_DO_GRUPO = "border-b-2 border-text pb-[5px] font-display text-[22px] leading-tight font-semibold";
const SINAL = "ml-auto [&>span]:ml-0";

function Linha({ href, titulo, children }: { href: string; titulo: string; children?: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className={LINHA}>
        <span className="min-w-0 flex-1">{titulo}</span>
        {children ? <span className={SINAL}>{children}</span> : null}
      </Link>
    </li>
  );
}

/**
 * A tela "Mais" do celular: todas as telas, por área, na ordem do menu do topo, e
 * no fim a conta. As áreas são as de `useAreasDoMenu`, com a mesma régua de papel,
 * plano e módulo: nada aparece aqui que o menu do computador não mostraria.
 */
export function TelaMais() {
  const t = useT();
  const { user, activeOrg, signOut } = useAuth();
  const instalacao = useMarcaDaInstalacao();
  const vix = useVixPresente();
  const { theme, setTheme } = useTheme();
  const [saindo, startTransition] = useTransition();
  const { areas } = useAreasDoMenu();
  const marca = activeOrg?.marca?.nome ?? instalacao.name;
  const atalhos = useAtalhosDoMenu();
  const conta = [activeOrg?.role ? t(rotuloDoPapel(activeOrg.role)) : null, activeOrg?.name].filter(Boolean).join(", ");

  // Primeiro o que não tem aba na barra de baixo.
  const naOrdem = [...areas].sort((a, b) => Number(TEM_ABA.has(a.id)) - Number(TEM_ABA.has(b.id)));
  const titulo = t("Tudo no {marca}").replace("{marca}", marca);

  return (
    <div className="grid gap-4">
      <h1 className={TITULO_DA_TELA}>{titulo}</h1>
      <button
        type="button"
        onClick={abrirABusca}
        className="quina-p flex min-h-[46px] w-full items-center gap-2.5 border border-border-control bg-surface px-3.5 text-left text-text-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
      >
        <IconeDoMenu nome="search" />
        {t("Buscar tela, cliente ou conversa")}
      </button>

      <div className={`${CARTAO} grid gap-7 md:grid-cols-2`}>
        {naOrdem.map((area) => (
          <section key={area.id} className="grid content-start">
            <h2 className={TITULO_DO_GRUPO}>{t(area.label)}</h2>
            <ul className="[&>li:last-child>*]:border-b-0">
              {area.items.map((i) =>
                i.ferramenta === "link" ? (
                  // Ferramenta de fora: o nome é dado da empresa e abre em nova aba.
                  <li key={i.href}>
                    <a
                      href={i.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${i.label} ${t("(abre em nova aba)")}`}
                      className={LINHA}
                    >
                      <span className="min-w-0 flex-1">{i.label}</span>
                      <IconeDoMenu nome="link" pequeno className="text-text-muted" />
                    </a>
                  </li>
                ) : (
                  <Linha key={`${i.href}-${i.label}`} href={i.href} titulo={i.ferramenta ? i.label : t(i.label)}>
                    {i.contador === "fila" && <ContadorDaFila compacto={false} />}
                    {i.contador === "alertas" && <ContadorDeAlertas compacto={false} />}
                    {i.contador === "comentarios" && <ContadorDeComentarios compacto={false} />}
                    {i.contador === "tarefas" && <ContadorDeTarefas compacto={false} />}
                    {i.saude && <ConnectionHealthDot className="ml-auto" />}
                  </Linha>
                ),
              )}
              {area.id === "ia" && vix ? <Linha href="/app/ai/vix" titulo={t("Página do Vix")} /> : null}
            </ul>
          </section>
        ))}
      </div>

      {atalhos.length > 0 ? (
        // Os atalhos externos da empresa (os mesmos do menu lateral). O protótipo
        // não os mostra; no celular moram aqui, logo depois das áreas.
        <section className={CARTAO}>
          <h2 className={TITULO_DO_GRUPO}>{t("Atalhos")}</h2>
          <ul className="[&>li:last-child>*]:border-b-0">
            {atalhos.map((atalho) => (
              <li key={atalho.nome}>
                <a
                  href={atalho.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-atalho-externo=""
                  title={hostDoAtalho(atalho.url)}
                  aria-label={`${atalho.nome} ${t("(abre em nova aba)")}`}
                  className={LINHA}
                >
                  <span className="min-w-0 flex-1 truncate">{atalho.nome}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className={CARTAO}>
        <h2 className={TITULO_DO_GRUPO}>{t("Sua conta")}</h2>
        <div className="flex items-center gap-3 border-b border-border py-3">
          <Avatar className="size-[38px]">
            {user.avatar_url && <AvatarImage src={user.avatar_url} alt="" />}
            <AvatarFallback className="font-display text-[14px]">{iniciais(user.full_name, user.email)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <b className="block truncate font-semibold">{user.full_name ?? user.email}</b>
            {conta ? <span className="text-sm text-text-muted">{conta}</span> : null}
          </div>
        </div>
        <ul>
          <li>
            <TenantSwitcher lugar="linha" />
          </li>
          <li>
            {/* `label.opt` com o interruptor (`.fsw--inline`) no fim da linha. */}
            <label className={`${LINHA} cursor-pointer`} suppressHydrationWarning>
              <span className="min-w-0 flex-1">{t("Tema escuro")}</span>
              <Switch
                checked={theme === "dark"}
                onCheckedChange={(ligado) => setTheme(ligado ? "dark" : "light")}
                aria-label={t("Tema escuro")}
              />
            </label>
          </li>
          <li className="flex min-h-[46px] items-center gap-3 border-b border-border py-1.5 font-semibold">
            {/* Idioma: o protótipo não desenha esta linha, mas o menu do computador
                troca o idioma — o celular não perde a função. */}
            <span className="min-w-0 flex-1">{t("Idioma")}</span>
            <SeletorDeIdioma />
          </li>
          {user.is_platform_admin ? (
            <Linha href="/admin/dashboard" titulo={t("Admin da plataforma")} />
          ) : null}
          <li>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <button
                  type="button"
                  className={`${LINHA} border-b-0 text-error-fg`}
                  disabled={saindo}
                >
                  <span className="min-w-0 flex-1">{t("Sair")}</span>
                </button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t("Sair da conta?")}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {t(
                      "Você volta para a tela de entrada. As conversas continuam com a equipe e com a IA.",
                    )}
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
                  <AlertDialogAction
                    onClick={() =>
                      startTransition(async () => {
                        await signOut();
                      })
                    }
                  >
                    {t("Sair")}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </li>
        </ul>
      </section>
    </div>
  );
}
