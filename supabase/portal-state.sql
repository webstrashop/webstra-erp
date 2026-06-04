create table if not exists portal_state (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table portal_state enable row level security;

drop policy if exists "ERP portal can read shared state" on portal_state;
create policy "ERP portal can read shared state"
  on portal_state for select
  to anon
  using (id = 'state');

drop policy if exists "ERP portal can create shared state" on portal_state;
create policy "ERP portal can create shared state"
  on portal_state for insert
  to anon
  with check (id = 'state');

drop policy if exists "ERP portal can update shared state" on portal_state;
create policy "ERP portal can update shared state"
  on portal_state for update
  to anon
  using (id = 'state')
  with check (id = 'state');
