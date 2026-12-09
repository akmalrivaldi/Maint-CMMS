alter table public.pm_plans add column revision integer not null default 0;

create table public.pm_generation_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id),
  actor_id uuid not null,
  through_date date not null,
  generated integer not null check (generated >= 0),
  already_generated integer not null check (already_generated >= 0),
  remaining bigint not null check (remaining >= 0),
  blocked_plans integer not null check (blocked_plans >= 0),
  created_at timestamptz not null default now(),
  foreign key (workspace_id, actor_id) references public.memberships (workspace_id, user_id)
);
create index pm_generation_runs_workspace_idx on public.pm_generation_runs (workspace_id, created_at desc, id);
alter table public.pm_generation_runs enable row level security;
revoke all on table public.pm_generation_runs from public, anon, authenticated;
grant select on table public.pm_generation_runs to authenticated;
create policy pm_generation_runs_read on public.pm_generation_runs for select to authenticated
using (private.active_role(workspace_id) in ('admin', 'supervisor'));

-- A workspace lock orders concurrent runs and edits for the same calendar.
create function private.lock_pm_workspace(target_workspace uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  zone_name text;
begin
  if coalesce(private.active_role(target_workspace) not in ('admin', 'supervisor'), true) then
    raise insufficient_privilege using message = 'Only workspace managers can manage preventive maintenance.';
  end if;
  select timezone into zone_name from public.workspaces where id = target_workspace for update;
  perform 1 from public.memberships where workspace_id = target_workspace and user_id = auth.uid()
    and active and role in ('admin', 'supervisor') for share;
  if not found then
    raise insufficient_privilege using message = 'Only workspace managers can manage preventive maintenance.';
  end if;
  return zone_name;
end;
$$;
revoke all on function private.lock_pm_workspace(uuid) from public, anon, authenticated;

create function public.save_pm_plan(target_workspace uuid, details jsonb, target uuid default null, expected integer default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  plan public.pm_plans;
  asset uuid := (details->>'asset_id')::uuid;
  technician uuid := (details->>'assignee_id')::uuid;
  plan_title text := btrim(details->>'title');
  interval_count integer := (details->>'interval_days')::integer;
  next_date date := (details->>'next_due_at')::date;
  enabled boolean := (details->>'active')::boolean;
  template jsonb := details->'checklist_template';
begin
  perform private.lock_pm_workspace(target_workspace);

  if coalesce(length(plan_title), 0) not between 1 and 120
    or interval_count is null or interval_count not between 1 and 3650
    or next_date is null or next_date not between date '0001-01-01' and date '9999-12-31'
    or enabled is null or jsonb_typeof(template) is distinct from 'array' then
    raise check_violation using message = 'Enter valid plan details and a checklist.';
  end if;
  if jsonb_array_length(template) > 100 or exists (
    select 1 from jsonb_array_elements(template) entry
    where jsonb_typeof(entry->'label') is distinct from 'string'
      or coalesce(length(btrim(entry->>'label')), 0) not between 1 and 160
      or jsonb_typeof(entry->'required') is distinct from 'boolean'
  ) then
    raise check_violation using message = 'Use up to 100 checklist items of 160 characters each.';
  end if;

  if target is not null then
    select * into plan from public.pm_plans where workspace_id = target_workspace and id = target for update;
    if not found then raise insufficient_privilege using message = 'Plan is unavailable.'; end if;
    if plan.revision is distinct from expected then
      raise serialization_failure using message = 'Plan changed. Reload before trying again.';
    end if;
    if asset is distinct from plan.asset_id and exists (
      select 1 from public.work_orders where workspace_id = target_workspace and pm_plan_id = target
    ) then
      raise check_violation using message = 'A plan with generated orders must keep its original asset.';
    end if;
  end if;

  if not exists (
    select 1 from public.assets where workspace_id = target_workspace and id = asset
      and (archived_at is null or (not enabled and asset = plan.asset_id))
  ) then
    raise foreign_key_violation using message = 'Choose an active asset in this workspace.';
  end if;
  if technician is not null then
    perform 1 from public.memberships where workspace_id = target_workspace and user_id = technician
      and active and role = 'technician' for share;
    if not found then raise foreign_key_violation using message = 'Choose an active technician in this workspace.'; end if;
  end if;

  if target is null then
    insert into public.pm_plans(workspace_id, asset_id, title, interval_days, next_due_at, active, checklist_template, assignee_id)
      values (target_workspace, asset, plan_title, interval_count, next_date, enabled, template, technician)
      returning id into target;
  else
    update public.pm_plans set asset_id = asset, title = plan_title, interval_days = interval_count, next_due_at = next_date,
      active = enabled, checklist_template = template, assignee_id = technician, revision = revision + 1
      where id = target;
  end if;
  return target;
end;
$$;

create function public.generate_due_pm(target_workspace uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  zone_name text := private.lock_pm_workspace(target_workspace);
  through_day date := (clock_timestamp() at time zone zone_name)::date;
  actor uuid := auth.uid();
  plan public.pm_plans;
  order_id uuid;
  technician uuid;
  technician_name text;
  generated_count integer := 0;
  duplicate_count integer := 0;
  remaining_count bigint;
  blocked_count integer;
  run_id uuid;
begin
  for attempt in 1..100 loop
    select pm.* into plan from public.pm_plans pm
      join public.assets asset on asset.workspace_id = pm.workspace_id and asset.id = pm.asset_id
      where pm.workspace_id = target_workspace and pm.active and pm.next_due_at <= through_day
        and asset.archived_at is null
      order by pm.next_due_at, pm.id limit 1 for update of pm;
    exit when not found;

    select member.user_id, profile.display_name into technician, technician_name
      from public.memberships member join public.profiles profile on profile.user_id = member.user_id
      where member.workspace_id = target_workspace and member.user_id = plan.assignee_id
        and member.active and member.role = 'technician' for share of member;

    insert into public.work_orders(workspace_id, code, title, asset_id, assignee_id, type, priority, due_at,
        pm_plan_id, scheduled_for, created_by)
      values (target_workspace, 'PM-' || replace(gen_random_uuid()::text, '-', ''), plan.title, plan.asset_id, technician,
        'preventive', 'medium', (plan.next_due_at + time '23:59') at time zone zone_name, plan.id, plan.next_due_at, actor)
      on conflict (workspace_id, pm_plan_id, scheduled_for) do nothing
      returning id into order_id;

    if order_id is null then
      duplicate_count := duplicate_count + 1;
    else
      insert into public.checklist_items(workspace_id, work_order_id, label, required, position)
        select target_workspace, order_id, btrim(entry->>'label'), (entry->>'required')::boolean, (position - 1)::integer
        from jsonb_array_elements(plan.checklist_template) with ordinality as template(entry, position);

      insert into public.work_order_events(workspace_id, order_id, actor_id, event_type, to_status, note, created_at)
        values (target_workspace, order_id, actor, 'created', 'open', 'Generated from a preventive maintenance plan', clock_timestamp());
      if technician is not null then
        insert into public.work_order_events(workspace_id, order_id, actor_id, event_type, note, created_at)
          values (target_workspace, order_id, actor, 'assignment_changed', technician_name, clock_timestamp());
      end if;
      generated_count := generated_count + 1;
    end if;

    update public.pm_plans set next_due_at = plan.next_due_at + plan.interval_days, revision = revision + 1
      where id = plan.id;
  end loop;

  select coalesce(sum((through_day - pm.next_due_at) / pm.interval_days + 1)
                    filter (where asset.archived_at is null), 0),
         count(*) filter (where asset.archived_at is not null)
    into remaining_count, blocked_count
    from public.pm_plans pm join public.assets asset on asset.workspace_id = pm.workspace_id and asset.id = pm.asset_id
    where pm.workspace_id = target_workspace and pm.active and pm.next_due_at <= through_day;

  insert into public.pm_generation_runs(workspace_id, actor_id, through_date, generated, already_generated, remaining, blocked_plans)
    values (target_workspace, actor, through_day, generated_count, duplicate_count, remaining_count, blocked_count)
    returning id into run_id;
  return run_id;
end;
$$;

revoke all on function public.save_pm_plan(uuid,jsonb,uuid,integer), public.generate_due_pm(uuid) from public, anon, authenticated;
grant execute on function public.save_pm_plan(uuid,jsonb,uuid,integer), public.generate_due_pm(uuid) to authenticated;
