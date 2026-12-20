alter table public.tenants
  add column if not exists bed_id uuid references public.beds(id) on delete set null,
  add column if not exists monthly_rent numeric(12, 2) not null default 0 check (monthly_rent >= 0),
  add column if not exists deposit_amount numeric(12, 2) not null default 0 check (deposit_amount >= 0),
  add column if not exists emergency_contact_name text,
  add column if not exists emergency_contact_phone text;

create unique index if not exists tenants_active_bed_id_idx
  on public.tenants(bed_id)
  where bed_id is not null and move_out_date is null;

create table if not exists public.invitations (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  tenant_id uuid references public.tenants(id) on delete cascade,
  invited_email text,
  invited_role public.membership_role not null check (invited_role in ('manager', 'tenant')),
  code_hash text not null unique,
  invited_by uuid not null references public.profiles(id),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_by uuid references public.profiles(id),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  check ((invited_role = 'tenant') = (tenant_id is not null))
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  bed_id uuid references public.beds(id) on delete set null,
  guest_name text not null,
  guest_phone text not null,
  expected_move_in date,
  advance_amount numeric(12, 2) not null default 0 check (advance_amount >= 0),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'cancelled', 'moved_in')),
  notes text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.rent_charges (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  period_start date not null,
  due_date date not null,
  amount numeric(12, 2) not null check (amount > 0),
  amount_paid numeric(12, 2) not null default 0 check (amount_paid >= 0 and amount_paid <= amount),
  description text not null default 'Monthly rent',
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (tenant_id, period_start)
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  rent_charge_id uuid references public.rent_charges(id) on delete set null,
  amount numeric(12, 2) not null check (amount > 0),
  method text not null check (method in ('cash', 'upi', 'bank_transfer', 'other')),
  status text not null default 'submitted' check (status in ('submitted', 'confirmed', 'rejected')),
  reference text,
  note text,
  received_by uuid references public.profiles(id),
  paid_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  category text not null,
  description text not null,
  amount numeric(12, 2) not null check (amount > 0),
  paid_at date not null default current_date,
  payment_method text not null default 'other',
  reference text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.maintenance_requests (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  tenant_id uuid references public.tenants(id) on delete set null,
  room_id uuid references public.rooms(id) on delete set null,
  title text not null,
  description text not null default '',
  category text not null default 'general',
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'urgent')),
  status text not null default 'open' check (status in ('open', 'assigned', 'in_progress', 'resolved', 'closed')),
  assigned_to uuid references public.profiles(id) on delete set null,
  resolution_note text,
  cost numeric(12, 2) not null default 0 check (cost >= 0),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.maintenance_comments (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.maintenance_requests(id) on delete cascade,
  author_id uuid not null references public.profiles(id),
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.meal_plans (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  service_date date not null,
  meal text not null check (meal in ('breakfast', 'lunch', 'dinner')),
  menu text not null,
  price numeric(12, 2) not null default 0 check (price >= 0),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  unique (property_id, service_date, meal)
);

create table if not exists public.meal_attendance (
  id uuid primary key default gen_random_uuid(),
  meal_plan_id uuid not null references public.meal_plans(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  attending boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (meal_plan_id, tenant_id)
);

create table if not exists public.visitors (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  visitor_name text not null,
  visitor_phone text,
  purpose text not null default '',
  expected_at timestamptz not null,
  status text not null default 'expected' check (status in ('expected', 'checked_in', 'checked_out', 'cancelled', 'denied')),
  checked_in_at timestamptz,
  checked_out_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  name text not null,
  category text not null default 'general',
  quantity numeric(12, 2) not null default 0 check (quantity >= 0),
  unit text not null default 'items',
  reorder_level numeric(12, 2) not null default 0 check (reorder_level >= 0),
  unit_cost numeric(12, 2) not null default 0 check (unit_cost >= 0),
  updated_at timestamptz not null default now(),
  unique (property_id, name)
);

create table if not exists public.operations_tasks (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  category text not null check (category in ('cleaning', 'checklist', 'inspection', 'kitchen', 'notice')),
  title text not null,
  details text not null default '',
  due_at timestamptz,
  status text not null default 'open' check (status in ('open', 'in_progress', 'done', 'cancelled')),
  assigned_to uuid references public.profiles(id) on delete set null,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.property_notices (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties(id) on delete cascade,
  title text not null,
  body text not null,
  audience text not null default 'all' check (audience in ('all', 'tenants', 'staff')),
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create or replace function public.prevent_uninvited_tenant_link()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.user_id is distinct from new.user_id and new.user_id is not null
    and not exists (
      select 1 from public.invitations
      where tenant_id = new.id
        and accepted_by = new.user_id
        and accepted_at is not null
    ) then
    raise exception 'Tenant accounts can only be linked by accepting an invitation';
  end if;

  return new;
end;
$$;

drop trigger if exists tenants_require_invite_to_link on public.tenants;
create trigger tenants_require_invite_to_link
  before update of user_id on public.tenants
  for each row execute function public.prevent_uninvited_tenant_link();

create index if not exists invitations_property_id_idx on public.invitations(property_id);
create index if not exists bookings_property_status_idx on public.bookings(property_id, status);
create unique index if not exists bookings_active_bed_idx
  on public.bookings(bed_id)
  where bed_id is not null and status in ('pending', 'confirmed');
create index if not exists rent_charges_property_due_idx on public.rent_charges(property_id, due_date);
create index if not exists rent_charges_tenant_period_idx on public.rent_charges(tenant_id, period_start desc);
create index if not exists payments_property_paid_idx on public.payments(property_id, paid_at desc);
create index if not exists payments_tenant_paid_idx on public.payments(tenant_id, paid_at desc);
create index if not exists expenses_property_paid_idx on public.expenses(property_id, paid_at desc);
create index if not exists maintenance_property_status_idx on public.maintenance_requests(property_id, status);
create index if not exists meal_plans_property_date_idx on public.meal_plans(property_id, service_date);
create index if not exists visitors_property_expected_idx on public.visitors(property_id, expected_at);
create index if not exists operations_property_status_idx on public.operations_tasks(property_id, status, due_at);

grant select, insert, update, delete on table
  public.invitations,
  public.bookings,
  public.rent_charges,
  public.payments,
  public.expenses,
  public.maintenance_requests,
  public.maintenance_comments,
  public.meal_plans,
  public.meal_attendance,
  public.visitors,
  public.inventory_items,
  public.operations_tasks,
  public.property_notices
to authenticated;

create or replace function public.has_property_role(
  target_property_id uuid,
  variadic allowed_roles public.membership_role[]
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.memberships
    where property_id = target_property_id
      and user_id = auth.uid()
      and role = any(allowed_roles)
  );
$$;

create or replace function public.is_current_tenant(target_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.tenants
    where id = target_tenant_id
      and user_id = auth.uid()
      and move_out_date is null
  );
$$;

create or replace function public.is_current_tenant_in_property(
  target_tenant_id uuid,
  target_property_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.tenants
    where id = target_tenant_id
      and property_id = target_property_id
      and user_id = auth.uid()
      and move_out_date is null
  );
$$;

create or replace function public.tenant_has_room(target_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.tenants t
    join public.beds b on b.id = t.bed_id
    where t.user_id = auth.uid()
      and t.move_out_date is null
      and b.room_id = target_room_id
  );
$$;

revoke all on function public.has_property_role(uuid, public.membership_role[]) from public;
revoke all on function public.is_current_tenant(uuid) from public;
revoke all on function public.is_current_tenant_in_property(uuid, uuid) from public;
revoke all on function public.tenant_has_room(uuid) from public;
grant execute on function public.has_property_role(uuid, public.membership_role[]) to authenticated;
grant execute on function public.is_current_tenant(uuid) to authenticated;
grant execute on function public.is_current_tenant_in_property(uuid, uuid) to authenticated;
grant execute on function public.tenant_has_room(uuid) to authenticated;

create or replace function public.create_invite(
  target_property_id uuid,
  target_role public.membership_role,
  target_email text default null,
  target_tenant_id uuid default null
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  invite_code text := encode(gen_random_bytes(12), 'hex');
begin
  if auth.uid() is null
    or not public.has_property_role(target_property_id, array['owner', 'manager']::public.membership_role[]) then
    raise exception 'Only property owners and managers can create invitations';
  end if;

  if target_role is null or target_role not in ('manager', 'tenant') then
    raise exception 'Invitations can only be created for managers or tenants';
  end if;

  if nullif(trim(target_email), '') is not null
    and lower(trim(target_email)) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Enter a valid invitation email address';
  end if;

  if target_role = 'manager'
    and not public.has_property_role(target_property_id, array['owner']::public.membership_role[]) then
    raise exception 'Only property owners can invite managers';
  end if;

  if (target_role = 'tenant') <> (target_tenant_id is not null) then
    raise exception 'Tenant invitations must reference a tenant record';
  end if;

  if target_tenant_id is not null and not exists (
    select 1 from public.tenants
    where id = target_tenant_id and property_id = target_property_id
  ) then
    raise exception 'Tenant does not belong to this property';
  end if;

  insert into public.invitations (
    property_id, tenant_id, invited_email, invited_role, code_hash, invited_by
  ) values (
    target_property_id,
    target_tenant_id,
    nullif(lower(trim(target_email)), ''),
    target_role,
    encode(digest(invite_code, 'sha256'), 'hex'),
    auth.uid()
  );

  return invite_code;
end;
$$;

create or replace function public.create_room_with_beds(
  target_property_id uuid,
  target_room_number text,
  target_floor integer,
  target_room_type text,
  target_monthly_rent numeric
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_room_id uuid;
  bed_count integer;
  selected_bed_status public.bed_status;
  selected_bed_property uuid;
begin
  if auth.uid() is null
    or not public.has_property_role(target_property_id, array['owner', 'manager']::public.membership_role[]) then
    raise exception 'Only property owners and managers can create rooms';
  end if;

  if nullif(trim(target_room_number), '') is null then
    raise exception 'Room number is required';
  end if;

  if target_room_type not in ('single', 'double', 'triple') then
    raise exception 'Choose a single, double, or triple room';
  end if;

  if target_monthly_rent is null or target_monthly_rent < 0 then
    raise exception 'Monthly rent must be zero or more';
  end if;

  bed_count := case target_room_type when 'single' then 1 when 'double' then 2 else 3 end;

  insert into public.rooms (
    property_id, room_number, floor, room_type, monthly_rent
  ) values (
    target_property_id, trim(target_room_number), target_floor,
    target_room_type, target_monthly_rent
  ) returning id into new_room_id;

  insert into public.beds (room_id, label, status)
  select new_room_id, chr(64 + n), 'available'::public.bed_status
  from generate_series(1, bed_count) as generated(n);

  return new_room_id;
end;
$$;

create or replace function public.accept_invite(invite_code text)
returns table (property_id uuid, accepted_role public.membership_role)
language plpgsql
security definer
set search_path = public
as $$
declare
  invite public.invitations;
  account_email text;
  existing_role public.membership_role;
begin
  if auth.uid() is null or nullif(trim(invite_code), '') is null then
    raise exception 'Sign in and enter a valid invitation code';
  end if;

  select * into invite
  from public.invitations
  where code_hash = encode(digest(trim(invite_code), 'sha256'), 'hex')
    and accepted_at is null
    and expires_at > now()
  for update;

  if not found then
    raise exception 'Invitation is invalid, expired, or already used';
  end if;

  select email into account_email from auth.users where id = auth.uid();
  if invite.invited_email is not null
    and lower(invite.invited_email) <> lower(coalesce(account_email, '')) then
    raise exception 'Sign in using the email address that received this invitation';
  end if;

  select role into existing_role
  from public.memberships
  where memberships.property_id = invite.property_id
    and user_id = auth.uid();

  if found and existing_role <> invite.invited_role then
    raise exception 'This account already has a different role at this property';
  end if;

  update public.invitations
  set accepted_by = auth.uid(), accepted_at = now()
  where id = invite.id;

  if invite.invited_role = 'tenant' then
    update public.tenants
    set user_id = auth.uid(), updated_at = now()
    where id = invite.tenant_id
      and (user_id is null or user_id = auth.uid())
      and move_out_date is null;

    if not found then
      raise exception 'Tenant record is unavailable or already linked to another account';
    end if;
  end if;

  insert into public.memberships (property_id, user_id, role)
  values (invite.property_id, auth.uid(), invite.invited_role)
  on conflict (property_id, user_id) do nothing;

  property_id := invite.property_id;
  accepted_role := invite.invited_role;
  return next;
end;
$$;

create or replace function public.create_booking(
  target_property_id uuid,
  target_guest_name text,
  target_guest_phone text,
  target_expected_move_in date default null,
  target_bed_id uuid default null,
  target_advance_amount numeric default 0
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  new_booking_id uuid;
  selected_bed_status public.bed_status;
  selected_bed_property uuid;
begin
  if auth.uid() is null
    or not public.has_property_role(target_property_id, array['owner', 'manager']::public.membership_role[]) then
    raise exception 'Only property owners and managers can create bookings';
  end if;

  if nullif(trim(target_guest_name), '') is null
    or nullif(trim(target_guest_phone), '') is null then
    raise exception 'Guest name and phone are required';
  end if;

  if target_advance_amount is null or target_advance_amount < 0 then
    raise exception 'Advance amount must be zero or more';
  end if;

  if target_bed_id is not null then
    select b.status, r.property_id
    into selected_bed_status, selected_bed_property
    from public.beds b
    join public.rooms r on r.id = b.room_id
    where b.id = target_bed_id
    for update of b;

    if not found or selected_bed_property <> target_property_id or selected_bed_status <> 'available' then
      raise exception 'The selected bed is not available in this property';
    end if;
  end if;

  insert into public.bookings (
    property_id, bed_id, guest_name, guest_phone, expected_move_in,
    advance_amount, created_by
  ) values (
    target_property_id, target_bed_id, trim(target_guest_name),
    trim(target_guest_phone), target_expected_move_in,
    target_advance_amount, auth.uid()
  ) returning id into new_booking_id;

  return new_booking_id;
end;
$$;

create or replace function public.set_booking_status(
  target_booking_id uuid,
  target_status text
)
returns public.bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  booking public.bookings;
begin
  if auth.uid() is null or target_status is null or target_status not in ('confirmed', 'cancelled') then
    raise exception 'Choose a valid booking status';
  end if;

  select * into booking
  from public.bookings
  where id = target_booking_id
  for update;

  if not found or not public.has_property_role(
    booking.property_id, array['owner', 'manager']::public.membership_role[]
  ) then
    raise exception 'Booking was not found or you do not have permission to change it';
  end if;

  if booking.status <> 'pending'
    and not (booking.status = 'confirmed' and target_status = 'cancelled') then
    raise exception 'Only pending bookings can be confirmed, and confirmed bookings can only be cancelled';
  end if;

  if target_status = 'confirmed' and booking.bed_id is not null then
    update public.beds
    set status = 'reserved'
    where id = booking.bed_id and status = 'available';

    if not found then
      raise exception 'The selected bed is no longer available';
    end if;
  elsif target_status = 'cancelled' and booking.status = 'confirmed' and booking.bed_id is not null then
    update public.beds
    set status = 'available'
    where id = booking.bed_id and status = 'reserved';
  end if;

  update public.bookings
  set status = target_status, updated_at = now()
  where id = booking.id
  returning * into booking;

  return booking;
end;
$$;

create or replace function public.move_in_booking(
  target_booking_id uuid,
  tenant_email text default null,
  target_monthly_rent numeric default 0,
  target_deposit numeric default 0
)
returns table (created_tenant_id uuid, invitation_code text)
language plpgsql
security definer
set search_path = public
as $$
declare
  booking public.bookings;
  new_tenant_id uuid;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select * into booking
  from public.bookings
  where id = target_booking_id
  for update;

  if not found or not public.has_property_role(
    booking.property_id, array['owner', 'manager']::public.membership_role[]
  ) then
    raise exception 'Booking was not found or you do not have permission to move in';
  end if;

  if booking.status <> 'confirmed' or booking.bed_id is null then
    raise exception 'Confirm this booking and assign a bed before move-in';
  end if;

  if target_monthly_rent is null or target_monthly_rent < 0
    or target_deposit is null or target_deposit < 0 then
    raise exception 'Rent and deposit must be zero or more';
  end if;

  insert into public.tenants (
    property_id, full_name, phone, email, bed_id, monthly_rent,
    deposit_amount, move_in_date
  ) values (
    booking.property_id, booking.guest_name, booking.guest_phone,
    nullif(lower(trim(tenant_email)), ''), booking.bed_id,
    target_monthly_rent, target_deposit, current_date
  ) returning id into new_tenant_id;

  update public.beds set status = 'occupied' where id = booking.bed_id and status = 'reserved';
  if not found then
    raise exception 'Reserved bed is no longer available';
  end if;

  update public.bookings set status = 'moved_in', updated_at = now() where id = booking.id;

  created_tenant_id := new_tenant_id;
  invitation_code := public.create_invite(
    booking.property_id, 'tenant', tenant_email, new_tenant_id
  );
  return next;
end;
$$;

create or replace function public.create_tenant_with_invite(
  target_property_id uuid,
  tenant_name text,
  tenant_phone text,
  tenant_email text default null,
  target_bed_id uuid default null,
  target_monthly_rent numeric default 0,
  target_deposit numeric default 0
)
returns table (created_tenant_id uuid, invitation_code text)
language plpgsql
security definer
set search_path = public
as $$
declare
  new_tenant_id uuid;
  selected_bed_status public.bed_status;
  selected_bed_property uuid;
begin
  if auth.uid() is null
    or not public.has_property_role(target_property_id, array['owner', 'manager']::public.membership_role[]) then
    raise exception 'Only property owners and managers can add tenants';
  end if;

  if nullif(trim(tenant_name), '') is null or nullif(trim(tenant_phone), '') is null then
    raise exception 'Tenant name and phone are required';
  end if;

  if target_monthly_rent is null or target_monthly_rent < 0
    or target_deposit is null or target_deposit < 0 then
    raise exception 'Rent and deposit must be zero or more';
  end if;

  if target_bed_id is not null then
    select b.status, r.property_id
    into selected_bed_status, selected_bed_property
    from public.beds b
    join public.rooms r on r.id = b.room_id
    where b.id = target_bed_id
    for update of b;

    if not found or selected_bed_property <> target_property_id or selected_bed_status <> 'available' then
      raise exception 'The selected bed is not available in this property';
    end if;
  end if;

  insert into public.tenants (
    property_id, full_name, phone, email, bed_id, monthly_rent, deposit_amount
  ) values (
    target_property_id,
    trim(tenant_name),
    trim(tenant_phone),
    nullif(lower(trim(tenant_email)), ''),
    target_bed_id,
    greatest(target_monthly_rent, 0),
    greatest(target_deposit, 0)
  ) returning id into new_tenant_id;

  if target_bed_id is not null then
    update public.beds set status = 'occupied' where id = target_bed_id;
  end if;

  created_tenant_id := new_tenant_id;
  invitation_code := public.create_invite(
    target_property_id, 'tenant', tenant_email, new_tenant_id
  );
  return next;
end;
$$;

create or replace function public.record_rent_payment(
  target_charge_id uuid,
  payment_amount numeric,
  payment_method text,
  payment_reference text default null,
  payment_note text default null
)
returns public.payments
language plpgsql
security definer
set search_path = public
as $$
declare
  charge public.rent_charges;
  payment public.payments;
begin
  if auth.uid() is null or payment_amount is null or payment_amount <= 0 then
    raise exception 'A signed-in staff member and a positive payment amount are required';
  end if;

  select * into charge
  from public.rent_charges
  where id = target_charge_id
  for update;

  if not found or not public.has_property_role(
    charge.property_id, array['owner', 'manager']::public.membership_role[]
  ) then
    raise exception 'Rent charge was not found or you do not have permission to record it';
  end if;

  if payment_method is null or payment_method not in ('cash', 'upi', 'bank_transfer', 'other') then
    raise exception 'Unsupported payment method';
  end if;

  if charge.amount_paid + payment_amount > charge.amount then
    raise exception 'Payment exceeds the outstanding rent balance';
  end if;

  update public.rent_charges
  set amount_paid = amount_paid + payment_amount
  where id = charge.id;

  insert into public.payments (
    property_id, tenant_id, rent_charge_id, amount, method, status,
    reference, note, received_by
  ) values (
    charge.property_id, charge.tenant_id, charge.id, payment_amount,
    payment_method, 'confirmed', nullif(trim(payment_reference), ''),
    nullif(trim(payment_note), ''), auth.uid()
  ) returning * into payment;

  return payment;
end;
$$;

create or replace function public.review_rent_payment(
  target_payment_id uuid,
  approve_payment boolean,
  review_note text default null
)
returns public.payments
language plpgsql
security definer
set search_path = public
as $$
declare
  submitted public.payments;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select * into submitted
  from public.payments
  where id = target_payment_id and status = 'submitted'
  for update;

  if not found or not public.has_property_role(
    submitted.property_id, array['owner', 'manager']::public.membership_role[]
  ) then
    raise exception 'Submitted payment was not found or you do not have permission to review it';
  end if;

  if approve_payment is null then
    raise exception 'Choose whether to approve or reject the submitted payment';
  end if;

  if approve_payment and submitted.rent_charge_id is not null then
    update public.rent_charges
    set amount_paid = amount_paid + submitted.amount
    where id = submitted.rent_charge_id
      and tenant_id = submitted.tenant_id
      and property_id = submitted.property_id
      and amount_paid + submitted.amount <= amount;

    if not found then
      raise exception 'Payment exceeds the outstanding rent balance';
    end if;
  end if;

  update public.payments
  set status = case when approve_payment then 'confirmed' else 'rejected' end,
      note = coalesce(nullif(trim(review_note), ''), note),
      received_by = auth.uid()
  where id = submitted.id
  returning * into submitted;

  return submitted;
end;
$$;

revoke all on function public.create_invite(uuid, public.membership_role, text, uuid) from public;
revoke all on function public.create_room_with_beds(uuid, text, integer, text, numeric) from public;
revoke all on function public.accept_invite(text) from public;
revoke all on function public.create_booking(uuid, text, text, date, uuid, numeric) from public;
revoke all on function public.set_booking_status(uuid, text) from public;
revoke all on function public.move_in_booking(uuid, text, numeric, numeric) from public;
revoke all on function public.create_tenant_with_invite(uuid, text, text, text, uuid, numeric, numeric) from public;
revoke all on function public.record_rent_payment(uuid, numeric, text, text, text) from public;
revoke all on function public.review_rent_payment(uuid, boolean, text) from public;
grant execute on function public.create_invite(uuid, public.membership_role, text, uuid) to authenticated;
grant execute on function public.create_room_with_beds(uuid, text, integer, text, numeric) to authenticated;
grant execute on function public.accept_invite(text) to authenticated;
grant execute on function public.create_booking(uuid, text, text, date, uuid, numeric) to authenticated;
grant execute on function public.set_booking_status(uuid, text) to authenticated;
grant execute on function public.move_in_booking(uuid, text, numeric, numeric) to authenticated;
grant execute on function public.create_tenant_with_invite(uuid, text, text, text, uuid, numeric, numeric) to authenticated;
grant execute on function public.record_rent_payment(uuid, numeric, text, text, text) to authenticated;
grant execute on function public.review_rent_payment(uuid, boolean, text) to authenticated;

alter table public.invitations enable row level security;
alter table public.bookings enable row level security;
alter table public.rent_charges enable row level security;
alter table public.payments enable row level security;
alter table public.expenses enable row level security;
alter table public.maintenance_requests enable row level security;
alter table public.maintenance_comments enable row level security;
alter table public.meal_plans enable row level security;
alter table public.meal_attendance enable row level security;
alter table public.visitors enable row level security;
alter table public.inventory_items enable row level security;
alter table public.operations_tasks enable row level security;
alter table public.property_notices enable row level security;

drop policy if exists "Members can read properties" on public.properties;
drop policy if exists "Owners can manage properties" on public.properties;
drop policy if exists "Members can read memberships" on public.memberships;
drop policy if exists "Members can read rooms" on public.rooms;
drop policy if exists "Managers can manage rooms" on public.rooms;
drop policy if exists "Members can read beds" on public.beds;
drop policy if exists "Managers can manage beds" on public.beds;
drop policy if exists "Members can read tenants" on public.tenants;
drop policy if exists "Staff can manage tenants" on public.tenants;

create policy "Property staff and residents can read their property"
  on public.properties for select
  using (public.has_property_role(id, array['owner', 'manager', 'tenant']::public.membership_role[]));
create policy "Owners can manage their properties"
  on public.properties for all
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "Members can read allowed memberships"
  on public.memberships for select
  using (
    user_id = auth.uid()
    or public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[])
  );

create policy "Staff can read rooms"
  on public.rooms for select
  using (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]));
create policy "Tenants can read their assigned room"
  on public.rooms for select
  using (public.tenant_has_room(id));
create policy "Staff can manage rooms"
  on public.rooms for all
  using (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]))
  with check (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]));

create policy "Staff can read beds"
  on public.beds for select
  using (
    exists (
      select 1 from public.rooms r
      where r.id = room_id
        and public.has_property_role(r.property_id, array['owner', 'manager']::public.membership_role[])
    )
  );
create policy "Tenants can read their assigned bed"
  on public.beds for select
  using (exists (select 1 from public.tenants t where t.bed_id = beds.id and public.is_current_tenant(t.id)));
create policy "Staff can manage beds"
  on public.beds for all
  using (
    exists (
      select 1 from public.rooms r
      where r.id = room_id
        and public.has_property_role(r.property_id, array['owner', 'manager']::public.membership_role[])
    )
  )
  with check (
    exists (
      select 1 from public.rooms r
      where r.id = room_id
        and public.has_property_role(r.property_id, array['owner', 'manager']::public.membership_role[])
    )
  );

create policy "Staff can read tenant records"
  on public.tenants for select
  using (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]));
create policy "Tenants can read their own record"
  on public.tenants for select
  using (user_id = auth.uid());
create policy "Staff can manage tenant records"
  on public.tenants for all
  using (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]))
  with check (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]));

create policy "Staff can read invitations"
  on public.invitations for select
  using (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]));

create policy "Staff can read bookings"
  on public.bookings for select
  using (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]));

create policy "Staff can manage rent charges"
  on public.rent_charges for all
  using (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]))
  with check (
    public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[])
    and exists (
      select 1 from public.tenants t
      where t.id = tenant_id and t.property_id = rent_charges.property_id
    )
  );
create policy "Tenants can read their rent charges"
  on public.rent_charges for select
  using (public.is_current_tenant_in_property(tenant_id, property_id));

create policy "Property members can read relevant payments"
  on public.payments for select
  using (
    public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[])
    or public.is_current_tenant_in_property(tenant_id, property_id)
  );
create policy "Tenants can submit payment notices"
  on public.payments for insert
  with check (
    status = 'submitted'
    and received_by is null
    and public.is_current_tenant_in_property(tenant_id, property_id)
    and (
      rent_charge_id is null
      or exists (
        select 1 from public.rent_charges c
        where c.id = payments.rent_charge_id
          and c.tenant_id = payments.tenant_id
          and c.property_id = payments.property_id
      )
    )
  );
create policy "Staff can delete payments"
  on public.payments for delete
  using (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]));

create policy "Staff can manage expenses"
  on public.expenses for all
  using (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]))
  with check (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]));

create policy "Staff can read maintenance requests"
  on public.maintenance_requests for select
  using (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]));
create policy "Tenants can read their own requests"
  on public.maintenance_requests for select
  using (public.is_current_tenant_in_property(tenant_id, property_id));
create policy "Staff can create maintenance requests"
  on public.maintenance_requests for insert
  with check (
    public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[])
    and (
      tenant_id is null
      or exists (
        select 1 from public.tenants t
        where t.id = tenant_id and t.property_id = maintenance_requests.property_id
      )
    )
    and (
      room_id is null
      or exists (
        select 1 from public.rooms r
        where r.id = room_id and r.property_id = maintenance_requests.property_id
      )
    )
  );
create policy "Tenants can submit requests for themselves"
  on public.maintenance_requests for insert
  with check (
    public.is_current_tenant_in_property(tenant_id, property_id)
    and created_by = auth.uid()
    and status = 'open'
    and assigned_to is null
    and resolution_note is null
    and cost = 0
    and (room_id is null or public.tenant_has_room(room_id))
  );
create policy "Staff can update maintenance requests"
  on public.maintenance_requests for update
  using (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]))
  with check (
    public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[])
    and (
      tenant_id is null
      or exists (
        select 1 from public.tenants t
        where t.id = tenant_id and t.property_id = maintenance_requests.property_id
      )
    )
    and (
      room_id is null
      or exists (
        select 1 from public.rooms r
        where r.id = room_id and r.property_id = maintenance_requests.property_id
      )
    )
  );
create policy "Staff can delete maintenance requests"
  on public.maintenance_requests for delete
  using (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]));

create policy "Participants can read maintenance comments"
  on public.maintenance_comments for select
  using (
    exists (
      select 1 from public.maintenance_requests r
      where r.id = request_id
        and (
          public.has_property_role(r.property_id, array['owner', 'manager']::public.membership_role[])
          or public.is_current_tenant_in_property(r.tenant_id, r.property_id)
        )
    )
  );
create policy "Participants can add maintenance comments"
  on public.maintenance_comments for insert
  with check (
    author_id = auth.uid()
    and exists (
      select 1 from public.maintenance_requests r
      where r.id = request_id
        and (
          public.has_property_role(r.property_id, array['owner', 'manager']::public.membership_role[])
          or public.is_current_tenant_in_property(r.tenant_id, r.property_id)
        )
    )
  );

create policy "Staff can manage meal plans"
  on public.meal_plans for all
  using (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]))
  with check (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]));
create policy "Tenants can read meal plans"
  on public.meal_plans for select
  using (public.has_property_role(property_id, array['tenant']::public.membership_role[]));

create policy "Staff can manage meal attendance"
  on public.meal_attendance for all
  using (
    exists (
      select 1 from public.meal_plans p
      where p.id = meal_plan_id
        and public.has_property_role(p.property_id, array['owner', 'manager']::public.membership_role[])
        and exists (
          select 1 from public.tenants t
          where t.id = meal_attendance.tenant_id and t.property_id = p.property_id
        )
    )
  )
  with check (
    exists (
      select 1 from public.meal_plans p
      where p.id = meal_plan_id
        and public.has_property_role(p.property_id, array['owner', 'manager']::public.membership_role[])
        and exists (
          select 1 from public.tenants t
          where t.id = meal_attendance.tenant_id and t.property_id = p.property_id
        )
    )
  );
create policy "Tenants can manage their meal attendance"
  on public.meal_attendance for all
  using (
    exists (
      select 1
      from public.meal_plans p
      where p.id = meal_plan_id
        and public.is_current_tenant_in_property(tenant_id, p.property_id)
    )
  )
  with check (
    exists (
      select 1
      from public.meal_plans p
      where p.id = meal_plan_id
        and public.is_current_tenant_in_property(tenant_id, p.property_id)
    )
  );

create policy "Staff can manage visitor log"
  on public.visitors for all
  using (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]))
  with check (
    public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[])
    and exists (
      select 1 from public.tenants t
      where t.id = visitors.tenant_id and t.property_id = visitors.property_id
    )
  );
create policy "Tenants can read their visitor passes"
  on public.visitors for select
  using (public.is_current_tenant_in_property(tenant_id, property_id));
create policy "Tenants can create their visitor passes"
  on public.visitors for insert
  with check (
    public.is_current_tenant_in_property(tenant_id, property_id)
    and status = 'expected'
    and checked_in_at is null
    and checked_out_at is null
  );
create policy "Tenants can cancel their expected visitor passes"
  on public.visitors for update
  using (public.is_current_tenant_in_property(tenant_id, property_id) and status = 'expected')
  with check (
    public.is_current_tenant_in_property(tenant_id, property_id)
    and status in ('expected', 'cancelled')
  );

create policy "Staff can manage inventory"
  on public.inventory_items for all
  using (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]))
  with check (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]));

create policy "Staff can manage operations tasks"
  on public.operations_tasks for all
  using (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]))
  with check (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]));

create policy "Staff can manage property notices"
  on public.property_notices for all
  using (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]))
  with check (public.has_property_role(property_id, array['owner', 'manager']::public.membership_role[]));
create policy "Tenants can read tenant notices"
  on public.property_notices for select
  using (
    audience in ('all', 'tenants')
    and public.has_property_role(property_id, array['tenant']::public.membership_role[])
  );

notify pgrst, 'reload schema';
