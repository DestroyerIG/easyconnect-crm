-- manifest: **Empresa com setor, número de pessoas e responsável; pessoa com o papel na compra** (novo visual da EasyConnect, 30/12/2026). Três colunas em `companies` (`industry`, `employees`, `owner_user_id`) e uma em `company_people` (`buying_role`: influencia ou usa). Quem decide segue em `is_decision_maker`, sem duplicar: o papel novo só diz o que a chave não dizia, e fica nulo quando ninguém informou. ADITIVA: nenhuma linha existente muda. Espelho no apêndice do `supabase/baseline.sql`.
--
-- Por que `industry` e não `main_cnae_description`: a atividade da Receita é o
-- registro oficial, longo e preso ao CNPJ; o setor é a palavra que a equipe usa.
-- Por que `employees` e não `company_size`: o porte da Receita é faixa de
-- faturamento (ME, EPP), não quantidade de pessoas.

alter table public.companies add column if not exists industry text;
alter table public.companies add column if not exists employees integer;
alter table public.companies add column if not exists owner_user_id uuid references auth.users(id) on delete set null;

alter table public.companies drop constraint if exists companies_employees_check;
alter table public.companies add constraint companies_employees_check check (employees is null or employees > 0);

create index if not exists idx_companies_org_owner
  on public.companies (organization_id, owner_user_id) where owner_user_id is not null;

alter table public.company_people add column if not exists buying_role text;

alter table public.company_people drop constraint if exists company_people_buying_role_check;
alter table public.company_people add constraint company_people_buying_role_check
  check (buying_role is null or buying_role in ('influencia', 'usa'));

comment on column public.companies.owner_user_id is 'Quem da equipe cuida desta empresa. Migration 9903.';
comment on column public.company_people.buying_role is 'O papel de quem não decide: influencia ou usa. Nulo = ninguém informou; quem decide é is_decision_maker. Migration 9903.';
