create table public.oficina_dados (
 usuario uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 dados jsonb not null check (jsonb_typeof(dados)='object'),
 revisao bigint not null default 1
);
alter table public.oficina_dados enable row level security;
revoke all on public.oficina_dados from anon, authenticated;
grant select,insert,update on public.oficina_dados to authenticated;
create policy oficina_propria on public.oficina_dados for all to authenticated using (usuario=(select auth.uid())) with check (usuario=(select auth.uid()));
