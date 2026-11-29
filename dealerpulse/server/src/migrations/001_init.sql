create extension if not exists pgcrypto;

create table dealerships (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  timezone text not null default 'UTC',
  settings jsonb not null,
  whatsapp_phone_number_id text unique,
  created_at timestamptz not null default now()
);

create table users (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references dealerships(id) on delete cascade,
  email text not null unique,
  name text not null,
  password_hash text not null,
  role text not null default 'admin' check (role in ('admin', 'staff')),
  created_at timestamptz not null default now()
);

create table customers (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references dealerships(id) on delete cascade,
  phone text not null,
  name text,
  created_at timestamptz not null default now(),
  unique (dealership_id, phone)
);

create table conversations (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references dealerships(id) on delete cascade,
  customer_id uuid not null references customers(id) on delete cascade,
  channel text not null check (channel in ('whatsapp', 'web', 'voice')),
  status text not null default 'ai' check (status in ('ai', 'staff', 'closed')),
  lang text not null default 'en',
  intent text,
  outcome text not null default 'answered' check (outcome in ('answered', 'booked', 'lead', 'handoff')),
  summary text,
  vehicle text,
  llm_history jsonb not null default '[]'::jsonb,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index conversations_dealer_recent on conversations (dealership_id, last_message_at desc);
create index conversations_open on conversations (dealership_id, customer_id, channel, last_message_at desc);

create table messages (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity,
  conversation_id uuid not null references conversations(id) on delete cascade,
  role text not null check (role in ('customer', 'agent', 'staff', 'system')),
  text text not null,
  external_id text unique,
  created_at timestamptz not null default now()
);
create index messages_convo on messages (conversation_id, seq);

create table appointments (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references dealerships(id) on delete cascade,
  customer_id uuid references customers(id) on delete set null,
  conversation_id uuid references conversations(id) on delete set null,
  ref text not null unique,
  service_id text not null,
  service_name text not null,
  vehicle text not null,
  customer_name text not null,
  starts_at timestamptz not null,
  duration_min int not null,
  price_estimate numeric(12, 2),
  status text not null default 'booked' check (status in ('booked', 'confirmed', 'in_service', 'ready', 'completed', 'cancelled', 'no_show')),
  source text not null default 'ai' check (source in ('ai', 'staff')),
  created_at timestamptz not null default now()
);
create index appointments_dealer_time on appointments (dealership_id, starts_at);

create table leads (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references dealerships(id) on delete cascade,
  customer_id uuid references customers(id) on delete set null,
  conversation_id uuid references conversations(id) on delete set null,
  customer_name text,
  model text not null,
  stage text not null default 'new' check (stage in ('new', 'contacted', 'test_drive', 'negotiation', 'won', 'lost')),
  budget numeric(14, 2),
  trade_in boolean not null default false,
  test_drive_at timestamptz,
  notes text,
  source text not null default 'whatsapp',
  first_response_sec int,
  created_at timestamptz not null default now()
);
create index leads_dealer on leads (dealership_id, created_at desc);

-- Workshop job board: lets the agent answer "is my car ready?"
create table jobs (
  id uuid primary key default gen_random_uuid(),
  dealership_id uuid not null references dealerships(id) on delete cascade,
  ref text,
  plate text,
  customer_phone text,
  vehicle text,
  stage text not null default 'in_service' check (stage in ('waiting', 'in_service', 'waiting_parts', 'ready', 'delivered')),
  eta timestamptz,
  amount numeric(12, 2),
  note text,
  updated_at timestamptz not null default now()
);
create index jobs_lookup on jobs (dealership_id, upper(plate));
