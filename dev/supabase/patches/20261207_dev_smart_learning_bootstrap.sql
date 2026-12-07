-- GEMIN FINANCE DEV ONLY
-- Hosted migration applied: dev_smart_learning_bootstrap
-- Supabase migration version: 20261207114011
-- This is a focused Smart Learning bootstrap, not a full Production schema clone.
-- No Production data is copied. Do not run against Production.

create table public.categories (
  category_id text primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  category_name text not null,
  flow_type text not null check (flow_type in ('INCOME','EXPENSE')),
  status text not null default 'ACTIVE' check (status in ('ACTIVE','INACTIVE')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  is_system integer not null default 0,
  is_active integer not null default 1
);

alter table public.categories enable row level security;
create policy categories_owner_all
  on public.categories for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
grant select, insert, update, delete on public.categories to authenticated;

create table public.gemin_merchant_memory (
  memory_id uuid primary key default gen_random_uuid(),
  owner_id uuid not null,
  merchant_key text not null,
  merchant_name text not null,
  flow_type text not null check (flow_type in ('INCOME','EXPENSE')),
  category_id text not null,
  confirmation_count integer not null default 1 check (confirmation_count > 0),
  first_confirmed_at timestamptz not null default now(),
  last_confirmed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint gemin_merchant_memory_owner_merchant_flow_category_key
    unique (owner_id, merchant_key, flow_type, category_id)
);

alter table public.gemin_merchant_memory enable row level security;
create policy gemin_merchant_memory_owner_select
  on public.gemin_merchant_memory for select to authenticated
  using (owner_id = (select auth.uid()));
grant select on public.gemin_merchant_memory to authenticated;

create or replace function public.gemin_learn_merchant_category(
  p_owner_id uuid,
  p_raw_notification text,
  p_category_id text,
  p_direction text
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_match text[];
  v_merchant text;
  v_key text;
  v_flow text;
  v_category public.categories%rowtype;
begin
  if p_owner_id is null or p_category_id is null then
    return jsonb_build_object('learned', false, 'reason', 'missing_owner_or_category');
  end if;

  if auth.uid() is not null and auth.uid() <> p_owner_id then
    raise exception 'Not authorized to learn for another owner';
  end if;

  v_flow := case
    when upper(coalesce(p_direction, '')) in ('IN', 'INCOME') then 'INCOME'
    when upper(coalesce(p_direction, '')) in ('OUT', 'EXPENSE') then 'EXPENSE'
    else null
  end;

  if v_flow is null then
    return jsonb_build_object('learned', false, 'reason', 'invalid_direction');
  end if;

  select * into v_category
  from public.categories
  where owner_id = p_owner_id
    and category_id = p_category_id
    and status = 'ACTIVE'
    and coalesce(is_active, 1) = 1
    and flow_type = v_flow;

  if not found then
    return jsonb_build_object('learned', false, 'reason', 'category_not_active_or_flow_mismatch');
  end if;

  v_match := regexp_match(
    coalesce(p_raw_notification, ''),
    'Merchant( reference)?[[:space:]]*:[[:space:]]*([^' || chr(10) || chr(13) || ']+)',
    'i'
  );

  v_merchant := nullif(btrim(v_match[2]), '');
  if v_merchant is null then
    return jsonb_build_object('learned', false, 'reason', 'merchant_not_found');
  end if;

  v_merchant := left(regexp_replace(v_merchant, '[[:space:]]+', ' ', 'g'), 120);
  v_key := lower(regexp_replace(v_merchant, '[^[:alnum:]]+', '', 'g'));

  if length(v_key) < 2 then
    return jsonb_build_object('learned', false, 'reason', 'merchant_key_too_short');
  end if;

  insert into public.gemin_merchant_memory (
    owner_id, merchant_key, merchant_name, flow_type, category_id,
    confirmation_count, first_confirmed_at, last_confirmed_at, updated_at
  ) values (
    p_owner_id, v_key, v_merchant, v_flow, p_category_id, 1, now(), now(), now()
  )
  on conflict (owner_id, merchant_key, flow_type, category_id)
  do update set
    merchant_name = excluded.merchant_name,
    confirmation_count = public.gemin_merchant_memory.confirmation_count + 1,
    last_confirmed_at = now(),
    updated_at = now();

  return jsonb_build_object(
    'learned', true,
    'merchant', v_merchant,
    'merchant_key', v_key,
    'flow_type', v_flow,
    'category_id', p_category_id
  );
end;
$function$;

revoke all on function public.gemin_learn_merchant_category(uuid,text,text,text) from public;
revoke all on function public.gemin_learn_merchant_category(uuid,text,text,text) from anon;
grant execute on function public.gemin_learn_merchant_category(uuid,text,text,text) to authenticated, service_role;
