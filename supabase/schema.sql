create extension if not exists pgcrypto;

grant usage on schema public to anon, authenticated;

do $$ begin
  create type public.membership_role as enum ('owner', 'manager', 'reception', 'security', 'housekeeping', 'maintenance', 'accountant', 'tenant');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.bed_status as enum ('available', 'reserved', 'occupied', 'maintenance');
exception when duplicate_object then null;
end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.properties (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  city text,
  owner_id uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.memberships (
  property_id uuid not null references public.properties(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.membership_role not null,
  created_at timestamptz not null default now(),
  primary key (property_id, user_id)
);

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  room_number text not null,
  floor integer,
  room_type text not null default 'single',
  monthly_rent numeric(12,2) not null default 0 check (monthly_rent >= 0),
  created_at timestamptz not null default now(),
  unique (property_id, room_number)
);

create table if not exists public.beds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  label text not null,
  status public.bed_status not null default 'available',
  created_at timestamptz not null default now(),
  unique (room_id, label)
);

create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  full_name text not null,
  phone text not null,
  email text,
  move_in_date date,
  move_out_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists memberships_user_id_idx on public.memberships(user_id);
create index if not exists rooms_property_id_idx on public.rooms(property_id);
create index if not exists beds_room_id_idx on public.beds(room_id);
create index if not exists tenants_property_id_idx on public.tenants(property_id);
create index if not exists tenants_user_id_idx on public.tenants(user_id);

create or replace function public.is_property_member(target_property_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.memberships
    where property_id = target_property_id and user_id = auth.uid()
  );
$$;

alter table public.profiles enable row level security;
alter table public.properties enable row level security;
alter table public.memberships enable row level security;
alter table public.rooms enable row level security;
alter table public.beds enable row level security;
alter table public.tenants enable row level security;

drop policy if exists "Users can read their profile" on public.profiles;
drop policy if exists "Users can update their profile" on public.profiles;
drop policy if exists "Members can read properties" on public.properties;
drop policy if exists "Owners can manage properties" on public.properties;
drop policy if exists "Members can read memberships" on public.memberships;
drop policy if exists "Members can read rooms" on public.rooms;
drop policy if exists "Managers can manage rooms" on public.rooms;
drop policy if exists "Members can read beds" on public.beds;
drop policy if exists "Managers can manage beds" on public.beds;
drop policy if exists "Members can read tenants" on public.tenants;
drop policy if exists "Staff can manage tenants" on public.tenants;

create policy "Users can read their profile" on public.profiles for select using (id = auth.uid());
create policy "Users can update their profile" on public.profiles for update using (id = auth.uid());
create policy "Members can read properties" on public.properties for select using (public.is_property_member(id));
create policy "Owners can manage properties" on public.properties for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "Members can read memberships" on public.memberships for select using (user_id = auth.uid() or public.is_property_member(property_id));
create policy "Members can read rooms" on public.rooms for select using (public.is_property_member(property_id));
create policy "Managers can manage rooms" on public.rooms for all using (public.is_property_member(property_id)) with check (public.is_property_member(property_id));
create policy "Members can read beds" on public.beds for select using (exists (select 1 from public.rooms r where r.id = room_id and public.is_property_member(r.property_id)));
create policy "Managers can manage beds" on public.beds for all using (exists (select 1 from public.rooms r where r.id = room_id and public.is_property_member(r.property_id))) with check (exists (select 1 from public.rooms r where r.id = room_id and public.is_property_member(r.property_id)));
create policy "Members can read tenants" on public.tenants for select using (public.is_property_member(property_id) or user_id = auth.uid());
create policy "Staff can manage tenants" on public.tenants for all using (public.is_property_member(property_id)) with check (public.is_property_member(property_id));

drop function if exists public.create_property(text, text, text);

create or replace function public.create_property(
  property_name text,
  property_address text default null,
  property_city text default null
)
returns public.properties
language plpgsql
security definer
set search_path = public
as $$
declare
  created_property public.properties;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  insert into public.properties (name, address, city, owner_id)
  values (property_name, property_address, property_city, auth.uid())
  returning * into created_property;

  insert into public.memberships (property_id, user_id, role)
  values (created_property.id, auth.uid(), 'owner');

  return created_property;
end;
$$;

grant execute on function public.create_property(text, text, text) to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    new.phone
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

notify pgrst, 'reload schema';

select p.proname, pg_get_function_identity_arguments(p.oid) as arguments
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'create_property';
