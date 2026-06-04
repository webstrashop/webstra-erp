create type app_role as enum ('Admin', 'Client');
create type lead_stage as enum ('New', 'Contacted', 'Meeting Booked', 'Requirements', 'Proposal', 'Won', 'Lost');
create type request_kind as enum ('Logo', 'Reference Website', 'Content', 'Images', 'Other');
create type request_status as enum ('Requested', 'Submitted', 'Approved');
create type payment_status as enum ('Pending', 'Verified', 'Rejected');

create table clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  username text unique,
  phone text,
  website text,
  project text,
  status text,
  portal_note text,
  amount numeric(12,2) default 0,
  advance_paid boolean not null default false,
  advance_reference text,
  progress text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  name text,
  role app_role not null default 'Client',
  client_id uuid references clients(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table leads (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references clients(id) on delete set null,
  name text not null,
  phone text,
  website text,
  stage lead_stage not null default 'New',
  requirements text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table meetings (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references clients(id) on delete set null,
  client_name text,
  phone text,
  meet_link text,
  website text,
  notes text,
  meeting_date date,
  created_at timestamptz not null default now()
);

create table asset_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete cascade,
  kind request_kind not null,
  title text,
  instructions text,
  status request_status not null default 'Requested',
  response_text text,
  file_name text,
  storage_path text,
  admin_file_name text,
  admin_storage_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references clients(id) on delete cascade,
  amount numeric(12,2) not null,
  reference text,
  paid_at date,
  status payment_status not null default 'Pending',
  created_at timestamptz not null default now()
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text,
  role app_role,
  client_id uuid references clients(id) on delete cascade,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists portal_state (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table clients enable row level security;
alter table profiles enable row level security;
alter table leads enable row level security;
alter table meetings enable row level security;
alter table asset_requests enable row level security;
alter table payments enable row level security;
alter table notifications enable row level security;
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
