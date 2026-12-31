import type { Metadata } from "next";
import { ContatosDuplicados } from "@/components/contacts/ContatosDuplicados";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Contatos repetidos" };

/**
 * Contatos repetidos: página própria,
 * aberta por "Há N contatos repetidos. Revisar", em Contatos.
 */
export default function ContatosDuplicadosPage() {
  return <ContatosDuplicados />;
}
