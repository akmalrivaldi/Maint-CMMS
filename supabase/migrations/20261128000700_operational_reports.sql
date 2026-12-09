create table public.downtime_coverage (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id),
  asset_id uuid not null,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  confirmed_by uuid not null,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, asset_id) references public.assets (workspace_id, id),
  foreign key (workspace_id, confirmed_by) references public.memberships (workspace_id, user_id),
  unique (workspace_id, asset_id, started_at, ended_at),
  check (ended_at > started_at)
);
alter table public.downtime_coverage enable row level security;
revoke all on public.downtime_coverage from public, anon, authenticated;
grant select on public.downtime_coverage to authenticated;
create policy downtime_coverage_read on public.downtime_coverage for select to authenticated
using (private.active_role(workspace_id) in ('admin', 'supervisor'));

create function public.record_downtime(target_workspace uuid, target_asset uuid, began timestamp,
  finished timestamp default null, explanation text default null, linked_order uuid default null, confirm_coverage boolean default false)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  result uuid;
  moment timestamptz := clock_timestamp();
  zone_name text;
  began_at timestamptz;
  finished_at timestamptz;
begin
  perform 1 from public.memberships where workspace_id = target_workspace and user_id = actor
    and active and role in ('admin', 'supervisor') for share;
  if not found then raise insufficient_privilege using message = 'Only workspace managers can record downtime.'; end if;
  if not exists (select 1 from public.assets where workspace_id = target_workspace and id = target_asset) then
    raise foreign_key_violation using message = 'Asset is unavailable.';
  end if;
  select timezone into zone_name from public.workspaces where id = target_workspace;
  began_at := began at time zone zone_name;
  finished_at := finished at time zone zone_name;
  if began is null or not isfinite(began) or began_at > moment
    or (began_at at time zone zone_name) <> began
    or (finished is not null and (not isfinite(finished) or finished_at <= began_at or finished_at > moment or (finished_at at time zone zone_name) <> finished)) then
    raise check_violation using message = 'Enter a valid interval that ends after it starts and does not extend into the future.';
  end if;
  if confirm_coverage then
    if finished is null then raise check_violation using message = 'Confirmed tracking coverage requires an end time.'; end if;
    insert into public.downtime_coverage(workspace_id, asset_id, started_at, ended_at, confirmed_by)
      values (target_workspace, target_asset, began_at, finished_at, actor)
      on conflict (workspace_id, asset_id, started_at, ended_at) do nothing returning id into result;
    if result is null then
      select id into result from public.downtime_coverage where workspace_id = target_workspace and asset_id = target_asset
        and started_at = began_at and ended_at = finished_at;
    end if;
  else
    if coalesce(length(btrim(explanation)), 0) not between 1 and 500 then
      raise check_violation using message = 'Enter a downtime reason of up to 500 characters.';
    end if;
    if linked_order is not null and not exists (
      select 1 from public.work_orders where workspace_id = target_workspace and asset_id = target_asset and id = linked_order
    ) then raise foreign_key_violation using message = 'Choose an order for this asset.'; end if;
    insert into public.downtime_events(workspace_id, asset_id, work_order_id, started_at, ended_at, reason)
      values (target_workspace, target_asset, linked_order, began_at, finished_at, btrim(explanation)) returning id into result;
  end if;
  return result;
end;
$$;

create function public.close_downtime(target_workspace uuid, target_asset uuid, target_event uuid, finished timestamp)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  event public.downtime_events;
  zone_name text;
  finished_at timestamptz;
begin
  perform 1 from public.memberships where workspace_id = target_workspace and user_id = auth.uid()
    and active and role in ('admin', 'supervisor') for share;
  if not found then raise insufficient_privilege using message = 'Only workspace managers can close downtime.'; end if;
  select * into event from public.downtime_events where workspace_id = target_workspace and asset_id = target_asset
    and id = target_event for update;
  if not found then raise insufficient_privilege using message = 'Downtime event is unavailable.'; end if;
  if event.ended_at is not null then raise check_violation using message = 'This event has already ended.'; end if;
  select timezone into zone_name from public.workspaces where id = target_workspace;
  finished_at := finished at time zone zone_name;
  if finished is null or not isfinite(finished) or finished_at <= event.started_at or finished_at > clock_timestamp()
    or (finished_at at time zone zone_name) <> finished then
    raise check_violation using message = 'Enter an end time after the start and no later than now.';
  end if;
  update public.downtime_events set ended_at = finished_at where id = target_event;
end;
$$;

create function public.operational_metrics(target_workspace uuid, from_day date, to_day date,
  target_asset uuid default null, target_location uuid default null, snapshot_at timestamptz default null)
returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
declare
  role_name public.workspace_role := private.active_role(target_workspace);
  zone_name text;
  moment timestamptz := least(coalesce(snapshot_at, statement_timestamp()), statement_timestamp());
  from_time timestamptz;
  cutoff timestamptz;
  bucket_width integer;
  result jsonb;
begin
  if role_name is null then raise insufficient_privilege using message = 'Workspace is unavailable.'; end if;
  if role_name = 'technician' and (target_asset is not null or target_location is not null) then
    raise insufficient_privilege using message = 'Reports are available to workspace managers.';
  end if;
  if not isfinite(moment) or from_day is null or to_day is null or not isfinite(from_day) or not isfinite(to_day) or from_day > to_day
    or from_day < date '0001-01-01' or to_day > date '9999-12-31' then
    raise invalid_parameter_value using message = 'Choose a valid date range.';
  end if;
  if (target_asset is not null and not exists (select 1 from public.assets where workspace_id = target_workspace and id = target_asset))
    or (target_location is not null and not exists (select 1 from public.locations where workspace_id = target_workspace and id = target_location)) then
    raise invalid_parameter_value using message = 'The asset or location is unavailable in this workspace.';
  end if;
  select timezone into zone_name from public.workspaces where id = target_workspace;
  from_time := from_day::timestamp at time zone zone_name;
  cutoff := least((to_day + 1)::timestamp at time zone zone_name, moment);
  bucket_width := greatest(1, (to_day - from_day + 12) / 12);

  with recursive locations_in_scope(id) as (
    select target_location where target_location is not null
    union
    select child.id from public.locations child join locations_in_scope parent on parent.id = child.parent_id
      where child.workspace_id = target_workspace
  ), scoped_assets as (
    select asset.* from public.assets asset where asset.workspace_id = target_workspace
      and (target_asset is null or asset.id = target_asset)
      and (target_location is null or asset.location_id in (select id from locations_in_scope))
  ), scoped_orders as (
    select orders.*, asset.name as asset_name from public.work_orders orders
      join scoped_assets asset on asset.id = orders.asset_id
      where orders.workspace_id = target_workspace
  ), open_orders as (
    select * from scoped_orders where status not in ('completed', 'cancelled')
  ), overdue_orders as (
    select * from open_orders where due_at < moment
  ), period_summary as (
    select
      count(*) filter (where pm_plan_id is not null and scheduled_for between from_day and to_day
        and due_at < cutoff and from_time < cutoff) as pm_due,
      count(*) filter (where pm_plan_id is not null and scheduled_for between from_day and to_day
        and due_at < cutoff and completed_at <= due_at and status = 'completed' and from_time < cutoff) as pm_on_time,
      count(*) filter (where pm_plan_id is not null and scheduled_for between from_day and to_day
        and (scheduled_for::timestamp at time zone zone_name) < cutoff and due_at is null and from_time < cutoff) as pm_missing_due,
      count(*) filter (where type = 'corrective' and status = 'completed' and completed_at >= from_time and completed_at < cutoff
        and started_at <= completed_at) as repair_sample,
      avg(extract(epoch from completed_at - started_at) / 3600) filter (
        where type = 'corrective' and status = 'completed' and completed_at >= from_time and completed_at < cutoff
          and started_at <= completed_at) as repair_hours
    from scoped_orders
  ), observed_boundaries as (
    select asset.id,
      greatest(from_time, coalesce(asset.commissioned_at::timestamp at time zone zone_name, asset.created_at)) as begins,
      least(cutoff, coalesce(asset.archived_at, cutoff)) as finishes
    from scoped_assets asset where role_name in ('admin', 'supervisor')
  ), observations as (
    select id, begins, finishes, tstzrange(begins, finishes, '[)') as window
    from observed_boundaries where begins < finishes
  ), per_asset as (
    select observed.id, extract(epoch from observed.finishes - observed.begins) / 3600 as calendar_hours,
      observed.window <@ coalesce(covered.intervals, '{}'::tstzmultirange) as covered,
      lost.hours
    from observations observed
    left join lateral (
      select range_agg(tstzrange(period.started_at, period.ended_at, '[)')) as intervals
      from public.downtime_coverage period where period.workspace_id = target_workspace and period.asset_id = observed.id
        and period.started_at < observed.finishes and period.ended_at > observed.begins
    ) covered on true
    left join lateral (
      select sum(extract(epoch from upper(piece) - lower(piece)) / 3600) as hours
      from unnest((
        select range_agg(tstzrange(greatest(event.started_at, observed.begins),
          least(coalesce(event.ended_at, observed.finishes), observed.finishes), '[)'))
        from public.downtime_events event where event.workspace_id = target_workspace and event.asset_id = observed.id
          and event.started_at < observed.finishes and coalesce(event.ended_at, observed.finishes) > observed.begins
      )) piece
    ) lost on true
  ), availability as (
    select count(*) as observed_assets, count(*) filter (where covered) as covered_assets,
      sum(calendar_hours) as calendar_hours, sum(hours) as downtime_hours
    from per_asset
  ), activity as (
    select from_day + i as day, least(to_day, from_day + i + bucket_width - 1, (cutoff at time zone zone_name)::date) as through_day
    from generate_series(0, to_day - from_day, bucket_width) i
    where (from_day + i)::timestamp at time zone zone_name < cutoff and from_time < cutoff
  ), creation_counts as (
    select ((created_at at time zone zone_name)::date - from_day) / bucket_width as bucket, count(*) as count
    from scoped_orders where created_at >= from_time and created_at < cutoff group by 1
  ), completion_counts as (
    select ((completed_at at time zone zone_name)::date - from_day) / bucket_width as bucket, count(*) as count
    from scoped_orders where status = 'completed' and completed_at >= from_time and completed_at < cutoff group by 1
  )
  select jsonb_build_object(
    'timezone', zone_name, 'asOf', moment, 'cutoff', cutoff,
    'open', (select count(*) from open_orders), 'overdue', (select count(*) from overdue_orders),
    'statuses', coalesce((select jsonb_object_agg(status, total) from (
      select status, count(*) as total from scoped_orders group by status
    ) totals), '{}'::jsonb),
    'overdueOrders', coalesce((select jsonb_agg(to_jsonb(entry) order by due_at,id) from (
      select id, code, title, asset_name, due_at, status from overdue_orders order by due_at,id limit 8
    ) entry), '[]'::jsonb),
    'activity', coalesce((select jsonb_agg(jsonb_build_object('from', bucket.day, 'to', bucket.through_day,
      'created', coalesce(created.count, 0), 'completed', coalesce(completed.count, 0)) order by bucket.day)
      from activity bucket
      left join creation_counts created on created.bucket = (bucket.day - from_day) / bucket_width
      left join completion_counts completed on completed.bucket = (bucket.day - from_day) / bucket_width), '[]'::jsonb),
    'pmDue', case when role_name <> 'technician' then summary.pm_due end,
    'pmOnTime', case when role_name <> 'technician' then summary.pm_on_time end,
    'pmMissingDue', case when role_name <> 'technician' then summary.pm_missing_due end,
    'compliance', case when role_name <> 'technician' and summary.pm_missing_due = 0
      then round(100.0 * summary.pm_on_time / nullif(summary.pm_due, 0), 2) end,
    'repairSample', case when role_name <> 'technician' then summary.repair_sample end,
    'mttr', case when role_name <> 'technician' then round(summary.repair_hours, 2) end,
    'mtbf', null,
    'downtime', round(case when availability.observed_assets > 0 and availability.covered_assets = availability.observed_assets
      then coalesce(availability.downtime_hours, 0) else availability.downtime_hours end, 2),
    'availability', case when availability.observed_assets > 0 and availability.covered_assets = availability.observed_assets
      then round(100 * (availability.calendar_hours - coalesce(availability.downtime_hours, 0))
        / nullif(availability.calendar_hours, 0), 2) end,
    'observedAssets', case when role_name <> 'technician' then availability.observed_assets end,
    'coveredAssets', case when role_name <> 'technician' then availability.covered_assets end
  ) into result from period_summary summary cross join availability;
  return result;
end;
$$;

revoke all on function public.record_downtime(uuid,uuid,timestamp,timestamp,text,uuid,boolean),
  public.close_downtime(uuid,uuid,uuid,timestamp), public.operational_metrics(uuid,date,date,uuid,uuid,timestamptz)
  from public, anon, authenticated;
grant execute on function public.record_downtime(uuid,uuid,timestamp,timestamp,text,uuid,boolean),
  public.close_downtime(uuid,uuid,uuid,timestamp), public.operational_metrics(uuid,date,date,uuid,uuid,timestamptz)
  to authenticated;
