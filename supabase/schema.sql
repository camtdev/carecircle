-- ─── CareCircle schema ────────────────────────────────────────────
-- Run this in the Supabase SQL editor (Dashboard → SQL Editor → New query)

-- profiles: one record per authenticated user, stores their own name
create table if not exists profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  name       text not null,
  created_at timestamptz default now()
);

alter table profiles enable row level security;

create policy "Users can view own profile"
  on profiles for select
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on profiles for insert
  with check (auth.uid() = id);

create policy "Users can update own profile"
  on profiles for update
  using (auth.uid() = id);

-- relatives: up to 4 per user; all care data will reference relative_id
create table if not exists relatives (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  name       text not null,
  sort_order int  not null default 0,
  created_at timestamptz default now()
);

alter table relatives enable row level security;

create policy "Users can view own relatives"
  on relatives for select
  using (auth.uid() = user_id);

create policy "Users can insert own relatives"
  on relatives for insert
  with check (auth.uid() = user_id);

create policy "Users can update own relatives"
  on relatives for update
  using (auth.uid() = user_id);

create policy "Users can delete own relatives"
  on relatives for delete
  using (auth.uid() = user_id);

-- appointments: linked to both user and a specific relative
create table if not exists appointments (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users(id) on delete cascade,
  relative_id      uuid not null references relatives(id) on delete cascade,
  type             text not null default 'other',
  practitioner_name text,
  location         text,
  date             date not null,
  time             time,
  notes            text,
  created_at       timestamptz default now()
);

alter table appointments enable row level security;

create policy "Users can view own appointments"
  on appointments for select
  using (auth.uid() = user_id);

create policy "Users can insert own appointments"
  on appointments for insert
  with check (auth.uid() = user_id);

create policy "Users can update own appointments"
  on appointments for update
  using (auth.uid() = user_id);

create policy "Users can delete own appointments"
  on appointments for delete
  using (auth.uid() = user_id);

-- bills: utility bills, insurance policies, and miscellaneous services linked to a relative
create table if not exists bills (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  relative_id    uuid not null references relatives(id) on delete cascade,
  category       text not null check (category in ('utility', 'insurance', 'miscellaneous')),
  type           text not null,
  provider_name  text not null,
  cost           numeric(10,2),
  cost_period    text not null default 'monthly' check (cost_period in ('monthly', 'annual', 'weekly', 'fortnightly', 'one-off')),
  renewal_date   date,
  account_number text,
  payment_day    text,
  notes          text,
  created_at     timestamptz default now()
);

-- ─── Migration (run if table already exists) ──────────────────────────────
-- alter table bills drop constraint if exists bills_category_check;
-- alter table bills add constraint bills_category_check check (category in ('utility', 'insurance', 'miscellaneous'));
-- alter table bills drop constraint if exists bills_cost_period_check;
-- alter table bills add constraint bills_cost_period_check check (cost_period in ('monthly', 'annual', 'weekly', 'fortnightly', 'one-off'));
-- alter table bills add column if not exists payment_day text;

-- documents: files stored in Supabase Storage, metadata linked to a relative
create table if not exists documents (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  relative_id uuid not null references relatives(id) on delete cascade,
  name        text not null,
  category    text not null check (category in ('medical','legal','financial','insurance','prescriptions','other')),
  description text,
  file_path   text not null,
  file_name   text not null,
  file_size   bigint,
  mime_type   text,
  created_at  timestamptz default now()
);

alter table documents enable row level security;

create policy "Users can view own documents"
  on documents for select
  using (auth.uid() = user_id);

create policy "Users can insert own documents"
  on documents for insert
  with check (auth.uid() = user_id);

create policy "Users can delete own documents"
  on documents for delete
  using (auth.uid() = user_id);

-- Storage bucket + policies (run once)
-- insert into storage.buckets (id, name, public) values ('documents', 'documents', false) on conflict do nothing;
--
-- create policy "Users can upload own documents"
--   on storage.objects for insert
--   with check (bucket_id = 'documents' and auth.uid()::text = (storage.foldername(name))[1]);
--
-- create policy "Users can view own documents"
--   on storage.objects for select
--   using (bucket_id = 'documents' and auth.uid()::text = (storage.foldername(name))[1]);
--
-- create policy "Users can delete own documents"
--   on storage.objects for delete
--   using (bucket_id = 'documents' and auth.uid()::text = (storage.foldername(name))[1]);

-- medications: prescriptions and medicines linked to a relative
create table if not exists medications (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references auth.users(id) on delete cascade,
  relative_id       uuid not null references relatives(id) on delete cascade,
  name              text not null,
  dosage            text,
  frequency         text not null default 'once_daily',
  prescribing_gp    text,
  pharmacy          text,
  prescription_type text check (prescription_type in ('nhs', 'private')),
  next_refill_date  date,
  notes             text,
  created_at        timestamptz default now()
);

alter table medications enable row level security;

create policy "Users can view own medications"
  on medications for select
  using (auth.uid() = user_id);

create policy "Users can insert own medications"
  on medications for insert
  with check (auth.uid() = user_id);

create policy "Users can update own medications"
  on medications for update
  using (auth.uid() = user_id);

create policy "Users can delete own medications"
  on medications for delete
  using (auth.uid() = user_id);

alter table bills enable row level security;

create policy "Users can view own bills"
  on bills for select
  using (auth.uid() = user_id);

create policy "Users can insert own bills"
  on bills for insert
  with check (auth.uid() = user_id);

create policy "Users can update own bills"
  on bills for update
  using (auth.uid() = user_id);

create policy "Users can delete own bills"
  on bills for delete
  using (auth.uid() = user_id);
