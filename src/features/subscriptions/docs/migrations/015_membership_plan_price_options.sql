-- Named price options for membership plans.
-- Applied. Existing one-price rows keep price_option_id null.
-- One-price plans still cannot have two rows for the same schedule.

create table public.membership_plan_price_options (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.membership_plans (id) on delete cascade,
  business_id uuid not null references public.business_profiles (id) on delete cascade,
  name text not null,
  visit_duration_minutes integer not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint membership_plan_price_options_name_not_blank
    check (char_length(btrim(name)) > 0),
  constraint membership_plan_price_options_visit_duration_check
    check (
      visit_duration_minutes >= 30
      and visit_duration_minutes <= 630
      and (visit_duration_minutes % 30) = 0
    ),
  constraint membership_plan_price_options_id_plan_business_key
    unique (id, plan_id, business_id)
);

comment on table public.membership_plan_price_options is
  'Named price options on a membership plan. One-price plans have no rows here.';

create index membership_plan_price_options_plan_id_idx
  on public.membership_plan_price_options (plan_id);

create index membership_plan_price_options_business_id_idx
  on public.membership_plan_price_options (business_id);

create unique index membership_plan_price_options_plan_name_unique
  on public.membership_plan_price_options (plan_id, lower(btrim(name)));

create trigger trg_membership_plan_price_options_set_updated_at
  before update on public.membership_plan_price_options
  for each row
  execute function public.set_updated_at();

alter table public.membership_plan_price_options enable row level security;

create policy "Owners select membership_plan_price_options"
  on public.membership_plan_price_options
  for select
  to authenticated
  using (
    business_id in (
      select bp.id
      from public.business_profiles bp
      where bp.profile_id = (select auth.uid())
    )
  );

create policy "Owners insert membership_plan_price_options"
  on public.membership_plan_price_options
  for insert
  to authenticated
  with check (
    business_id in (
      select bp.id
      from public.business_profiles bp
      where bp.profile_id = (select auth.uid())
    )
  );

create policy "Owners update membership_plan_price_options"
  on public.membership_plan_price_options
  for update
  to authenticated
  using (
    business_id in (
      select bp.id
      from public.business_profiles bp
      where bp.profile_id = (select auth.uid())
    )
  )
  with check (
    business_id in (
      select bp.id
      from public.business_profiles bp
      where bp.profile_id = (select auth.uid())
    )
  );

create policy "Owners delete membership_plan_price_options"
  on public.membership_plan_price_options
  for delete
  to authenticated
  using (
    business_id in (
      select bp.id
      from public.business_profiles bp
      where bp.profile_id = (select auth.uid())
    )
  );

grant all on table public.membership_plan_price_options to anon, authenticated, service_role;

alter table public.membership_plan_prices
  add column price_option_id uuid;

comment on column public.membership_plan_prices.price_option_id is
  'Null for a one-price plan. Set when this cadence price belongs to a named option.';

alter table public.membership_plan_prices
  add constraint membership_plan_prices_option_same_plan_fkey
  foreign key (price_option_id, plan_id, business_id)
  references public.membership_plan_price_options (id, plan_id, business_id)
  on delete restrict;

create index membership_plan_prices_price_option_id_idx
  on public.membership_plan_prices (price_option_id)
  where price_option_id is not null;

alter table public.membership_plan_prices
  drop constraint membership_plan_prices_unique_cadence;

create unique index membership_plan_prices_unique_cadence
  on public.membership_plan_prices (plan_id, interval_unit, interval_count)
  where price_option_id is null;

create unique index membership_plan_prices_unique_option_cadence
  on public.membership_plan_prices (plan_id, price_option_id, interval_unit, interval_count)
  where price_option_id is not null;
