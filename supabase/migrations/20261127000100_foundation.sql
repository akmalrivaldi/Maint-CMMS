create type public.workspace_role as enum ('admin', 'supervisor', 'technician');
create type public.work_order_type as enum ('corrective', 'preventive', 'inspection');
create type public.work_order_priority as enum ('low', 'medium', 'high', 'urgent');
create type public.work_order_status as enum ('open', 'in_progress', 'on_hold', 'review', 'completed', 'cancelled');

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  timezone text not null default 'Asia/Jakarta',
  created_at timestamptz not null default now()
);

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (length(trim(display_name)) > 0),
  created_at timestamptz not null default now()
);

create table public.memberships (
  workspace_id uuid not null references public.workspaces (id),
  user_id uuid not null references public.profiles (user_id),
  role public.workspace_role not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index memberships_active_user_idx on public.memberships (user_id, workspace_id) where active;

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id),
  parent_id uuid,
  code text not null check (length(trim(code)) > 0),
  name text not null check (length(trim(name)) > 0),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  unique (workspace_id, code),
  foreign key (workspace_id, parent_id) references public.locations (workspace_id, id),
  check (parent_id <> id)
);

create table public.assets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id),
  location_id uuid not null,
  code text not null check (length(trim(code)) > 0),
  name text not null check (length(trim(name)) > 0),
  criticality text not null check (criticality in ('low', 'medium', 'high')),
  status text not null check (status in ('operational', 'down', 'retired')),
  model text,
  serial text,
  commissioned_at date,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  unique (workspace_id, code),
  foreign key (workspace_id, location_id) references public.locations (workspace_id, id)
);
create index assets_location_idx on public.assets (workspace_id, location_id);

create table public.pm_plans (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id),
  asset_id uuid not null,
  title text not null check (length(trim(title)) > 0),
  interval_days integer not null check (interval_days > 0),
  next_due_at date not null,
  active boolean not null default true,
  checklist_template jsonb not null default '[]' check (jsonb_typeof(checklist_template) = 'array'),
  assignee_id uuid,
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  unique (workspace_id, id, asset_id),
  foreign key (workspace_id, asset_id) references public.assets (workspace_id, id),
  foreign key (workspace_id, assignee_id) references public.memberships (workspace_id, user_id)
);
create index pm_plans_due_idx on public.pm_plans (workspace_id, next_due_at) where active;

create table public.work_orders (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id),
  code text not null check (length(trim(code)) > 0),
  title text not null check (length(trim(title)) > 0),
  description text,
  asset_id uuid not null,
  assignee_id uuid,
  type public.work_order_type not null,
  priority public.work_order_priority not null,
  status public.work_order_status not null default 'open',
  due_at timestamptz,
  started_at timestamptz,
  submitted_at timestamptz,
  completed_at timestamptz,
  pm_plan_id uuid,
  scheduled_for date,
  created_by uuid not null,
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  unique (workspace_id, id, asset_id),
  unique (workspace_id, code),
  unique (workspace_id, pm_plan_id, scheduled_for),
  foreign key (workspace_id, asset_id) references public.assets (workspace_id, id),
  foreign key (workspace_id, assignee_id) references public.memberships (workspace_id, user_id),
  foreign key (workspace_id, created_by) references public.memberships (workspace_id, user_id),
  foreign key (workspace_id, pm_plan_id, asset_id) references public.pm_plans (workspace_id, id, asset_id),
  check ((pm_plan_id is null and scheduled_for is null) or
         (pm_plan_id is not null and scheduled_for is not null and type = 'preventive'))
);
create index work_orders_status_due_idx on public.work_orders (workspace_id, status, due_at);
create index work_orders_assignee_idx on public.work_orders (workspace_id, assignee_id);
create index work_orders_asset_idx on public.work_orders (workspace_id, asset_id);

create table public.checklist_items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id),
  work_order_id uuid not null,
  label text not null check (length(trim(label)) > 0),
  required boolean not null default false,
  done_at timestamptz,
  done_by uuid,
  position integer not null check (position >= 0),
  created_at timestamptz not null default now(),
  unique (workspace_id, work_order_id, position),
  foreign key (workspace_id, work_order_id) references public.work_orders (workspace_id, id),
  foreign key (workspace_id, done_by) references public.memberships (workspace_id, user_id),
  check ((done_at is null) = (done_by is null))
);

create table public.work_order_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id),
  order_id uuid not null,
  actor_id uuid not null,
  event_type text not null check (length(trim(event_type)) > 0),
  from_status public.work_order_status,
  to_status public.work_order_status,
  note text,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, order_id) references public.work_orders (workspace_id, id),
  foreign key (workspace_id, actor_id) references public.memberships (workspace_id, user_id)
);
create index work_order_events_order_idx on public.work_order_events (workspace_id, order_id, created_at);

create table public.parts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id),
  code text not null check (length(trim(code)) > 0),
  name text not null check (length(trim(name)) > 0),
  unit text not null check (length(trim(unit)) > 0),
  on_hand numeric not null default 0 check (on_hand >= 0 and on_hand < 'Infinity'::numeric),
  reorder_point numeric not null default 0 check (reorder_point >= 0 and reorder_point < 'Infinity'::numeric),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  unique (workspace_id, code)
);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id),
  part_id uuid not null,
  work_order_id uuid,
  delta numeric not null check (delta <> 0 and abs(delta) < 'Infinity'::numeric),
  reason text not null check (length(trim(reason)) > 0),
  actor_id uuid not null,
  idempotency_key uuid not null,
  created_at timestamptz not null default now(),
  unique (workspace_id, idempotency_key),
  foreign key (workspace_id, part_id) references public.parts (workspace_id, id),
  foreign key (workspace_id, work_order_id) references public.work_orders (workspace_id, id),
  foreign key (workspace_id, actor_id) references public.memberships (workspace_id, user_id)
);
create index stock_movements_part_idx on public.stock_movements (workspace_id, part_id, created_at);
create index stock_movements_order_idx on public.stock_movements (workspace_id, work_order_id);

create table public.downtime_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id),
  asset_id uuid not null,
  work_order_id uuid,
  started_at timestamptz not null,
  ended_at timestamptz,
  reason text not null check (length(trim(reason)) > 0),
  created_at timestamptz not null default now(),
  foreign key (workspace_id, asset_id) references public.assets (workspace_id, id),
  foreign key (workspace_id, work_order_id, asset_id) references public.work_orders (workspace_id, id, asset_id),
  check (ended_at > started_at)
);
create index downtime_events_asset_idx on public.downtime_events (workspace_id, asset_id, started_at);
