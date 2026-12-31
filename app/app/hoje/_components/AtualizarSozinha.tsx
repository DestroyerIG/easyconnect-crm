"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

const A_CADA_MS = 60_000;

/** Relê a tela a cada minuto, e só com a aba à vista. */
export function AtualizarSozinha() {
  const router = useRouter();
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, A_CADA_MS);
    return () => window.clearInterval(id);
  }, [router]);
  return null;
}
