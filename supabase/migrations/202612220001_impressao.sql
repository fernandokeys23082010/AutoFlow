alter table public.oficina_dados add column impressao jsonb not null default '{}'::jsonb check (jsonb_typeof(impressao)='object');
