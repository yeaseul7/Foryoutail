create table public.coupang_pet_best (
  category_id integer primary key check (category_id = 1029),
  products jsonb not null check (jsonb_typeof(products) = 'array'),
  synced_at timestamptz not null default now()
);

create table public.toss_adoption_products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and length(name) between 1 and 120),
  url text not null check (
    length(url) <= 2048 and url ~ '^https://(toss\.im|toss\.shopping|shopping\.toss\.im)/[^[:space:]]+$'
  ),
  animal_kind text not null check (animal_kind in ('all', '417000', '422400', '429900')),
  created_at timestamptz not null default now(),
  unique (url)
);

alter table public.coupang_pet_best enable row level security;
alter table public.toss_adoption_products enable row level security;
revoke all on public.coupang_pet_best, public.toss_adoption_products from public, anon, authenticated;
grant select on public.coupang_pet_best, public.toss_adoption_products to anon, authenticated;
grant select, insert, update on public.coupang_pet_best to service_role;
grant insert (name, url, animal_kind), delete on public.toss_adoption_products to authenticated;

create policy coupang_read on public.coupang_pet_best for select using (true);
create policy toss_read on public.toss_adoption_products for select using (true);
create policy toss_admin_insert on public.toss_adoption_products for insert to authenticated
with check (exists (select 1 from public.users where id = (select auth.uid()) and fulladmin));
create policy toss_admin_delete on public.toss_adoption_products for delete to authenticated
using (exists (select 1 from public.users where id = (select auth.uid()) and fulladmin));
