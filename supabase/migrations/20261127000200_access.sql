create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create function private.active_role(target_workspace uuid)
returns public.workspace_role
language sql stable security definer
set search_path = ''
as $$
  select role from public.memberships
  where workspace_id = target_workspace and user_id = (select auth.uid()) and active;
$$;

revoke all on function private.active_role(uuid) from public;
grant execute on function private.active_role(uuid) to authenticated;

-- Mutations are introduced with their validated feature workflows.
do $$
declare
  relation text;
begin
  foreach relation in array array[
    'workspaces', 'profiles', 'memberships', 'locations', 'assets', 'pm_plans',
    'work_orders', 'checklist_items', 'work_order_events', 'parts', 'stock_movements', 'downtime_events'
  ]
  loop
    execute format('alter table public.%I enable row level security', relation);
    execute format('revoke all on table public.%I from public, anon, authenticated', relation);
    execute format('grant select on table public.%I to authenticated', relation);
    execute format('grant select, insert, update on table public.%I to service_role', relation);
  end loop;
end;
$$;

create policy workspaces_read on public.workspaces for select to authenticated
using (private.active_role(id) is not null);

create policy memberships_read on public.memberships for select to authenticated
using (private.active_role(workspace_id) is not null and (
  user_id = (select auth.uid()) or private.active_role(workspace_id) in ('admin', 'supervisor')
));

create policy profiles_read on public.profiles for select to authenticated
using (user_id = (select auth.uid()) or exists (
  select 1 from public.memberships as member
  where member.user_id = profiles.user_id
    and private.active_role(member.workspace_id) in ('admin', 'supervisor')
));

create policy locations_read on public.locations for select to authenticated
using (private.active_role(workspace_id) is not null);

create policy assets_read on public.assets for select to authenticated
using (private.active_role(workspace_id) is not null);

create policy parts_read on public.parts for select to authenticated
using (private.active_role(workspace_id) is not null);

create policy pm_plans_read on public.pm_plans for select to authenticated
using (private.active_role(workspace_id) in ('admin', 'supervisor'));

create policy downtime_events_read on public.downtime_events for select to authenticated
using (private.active_role(workspace_id) in ('admin', 'supervisor'));

create policy work_orders_read on public.work_orders for select to authenticated
using (
  private.active_role(workspace_id) in ('admin', 'supervisor') or
  (private.active_role(workspace_id) = 'technician' and assignee_id = (select auth.uid()))
);

create policy checklist_items_read on public.checklist_items for select to authenticated
using (exists (
  select 1 from public.work_orders as orders
  where orders.workspace_id = checklist_items.workspace_id and orders.id = checklist_items.work_order_id
));

create policy work_order_events_read on public.work_order_events for select to authenticated
using (exists (
  select 1 from public.work_orders as orders
  where orders.workspace_id = work_order_events.workspace_id and orders.id = work_order_events.order_id
));

create policy stock_movements_read on public.stock_movements for select to authenticated
using (
  private.active_role(workspace_id) in ('admin', 'supervisor') or exists (
    select 1 from public.work_orders as orders
    where orders.workspace_id = stock_movements.workspace_id and orders.id = stock_movements.work_order_id
  )
);
