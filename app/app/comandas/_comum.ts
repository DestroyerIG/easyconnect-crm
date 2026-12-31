export type Item = {
  id: string;
  description: string;
  quantity: number;
  unit_price_cents: number;
  discount_cents: number;
  total_cents: number;
  commission_percent: number;
  attendant_user_id: string | null;
  event_type_id: string | null;
};

export type SituacaoDaComanda = "open" | "finalized" | "cancelled";

export type Comanda = {
  id: string;
  number: number;
  status: SituacaoDaComanda;
  contact_id: string | null;
  /** O nome do cliente, só na lista (GET /comandas). */
  contact_name?: string | null;
  attendant_user_id?: string | null;
  payment_method_id?: string | null;
  discount_cents: number;
  total_cents: number;
  currency: string;
  notes: string | null;
  created_at?: string | null;
  finalized_at: string | null;
  cancelled_at?: string | null;
  reversed_at: string | null;
  /** O motivo do estorno, só no detalhe. */
  reverse_reason?: string | null;
  sale_items?: Item[];
};

export type Forma = { id: string; name: string; account_id: string | null };

/** O número como a equipe fala dele: 0007. */
export const numeroDaComanda = (n: number) => String(n).padStart(4, "0");
