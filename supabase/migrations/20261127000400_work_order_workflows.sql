alter table public.work_orders add column revision integer not null default 0;

-- Direct client writes remain closed. These functions operate on one locked order.
create function private.lock_work_order(target uuid, expected integer)
returns public.work_orders
language plpgsql security definer set search_path = ''
as $$
declare
  item public.work_orders;
begin
  select * into item from public.work_orders where id = target
    and (private.active_role(workspace_id) in ('admin', 'supervisor')
      or (private.active_role(workspace_id) = 'technician' and assignee_id = auth.uid()))
    for update;
  if not found then raise insufficient_privilege using message = 'Work order is unavailable.'; end if;
  if item.status in ('completed', 'cancelled') then
    raise check_violation using message = 'Closed work orders cannot be changed.';
  end if;
  if item.revision is distinct from expected then
    raise serialization_failure using message = 'Work order changed. Refresh before trying again.';
  end if;
  return item;
end;
$$;
revoke all on function private.lock_work_order(uuid, integer) from public, anon, authenticated;

create function public.save_work_order(target_workspace uuid, details jsonb, target uuid default null, expected integer default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  item public.work_orders;
  prior_assignee uuid;
  asset uuid := (details->>'asset_id')::uuid;
  assignee uuid := (details->>'assignee_id')::uuid;
  order_code text := btrim(details->>'code');
  order_title text := btrim(details->>'title');
  description_text text := nullif(btrim(details->>'description'), '');
  order_type public.work_order_type := (details->>'type')::public.work_order_type;
  order_priority public.work_order_priority := (details->>'priority')::public.work_order_priority;
  due timestamptz := (details->>'due_at')::timestamptz;
  assignee_name text;
begin
  perform 1 from public.memberships where workspace_id = target_workspace and user_id = actor
    and active and role in ('admin', 'supervisor') for share;
  if not found then raise insufficient_privilege using message = 'Only workspace managers may save work orders.'; end if;
  if coalesce(length(order_code), 0) not between 1 and 40 or coalesce(length(order_title), 0) not between 1 and 120
     or length(description_text) > 2000 or order_type is null or order_priority is null then
    raise check_violation using message = 'Enter valid work order details.';
  end if;

  if target is not null then
    item := private.lock_work_order(target, expected);
    if item.workspace_id <> target_workspace then raise insufficient_privilege using message = 'Work order is unavailable.'; end if;
    prior_assignee := item.assignee_id;
    if item.status = 'review' then
      raise check_violation using message = 'Return the work order for rework before editing its scope.';
    end if;
    if item.pm_plan_id is not null and (item.asset_id is distinct from asset or order_type <> 'preventive') then
      raise check_violation using message = 'Generated preventive work must retain its asset and type.';
    end if;
  end if;

  perform 1 from public.assets where workspace_id = target_workspace and id = asset
    and (archived_at is null or asset = item.asset_id) for share;
  if not found then raise foreign_key_violation using message = 'Choose an active asset in this workspace.'; end if;

  if assignee is not null then
    select profile.display_name into assignee_name from public.memberships member
      join public.profiles profile on profile.user_id = member.user_id
      where member.workspace_id = target_workspace and member.user_id = assignee
        and member.active and member.role = 'technician' for share of member;
    if not found then raise foreign_key_violation using message = 'Choose an active technician in this workspace.'; end if;
  end if;

  if target is null then
    insert into public.work_orders (workspace_id, code, title, description, asset_id, assignee_id, type, priority, due_at, created_by)
    values (target_workspace, order_code, order_title, description_text, asset, assignee, order_type, order_priority, due, actor)
    returning * into item;
    insert into public.work_order_events(workspace_id, order_id, actor_id, event_type, to_status, created_at)
      values (target_workspace, item.id, actor, 'created', 'open', clock_timestamp());
  else
    if (item.code, item.title, item.description, item.asset_id, item.assignee_id, item.type, item.priority, item.due_at)
        is not distinct from (order_code, order_title, description_text, asset, assignee, order_type, order_priority, due) then
      return item.id;
    end if;
    update public.work_orders set code = order_code, title = order_title, description = description_text, asset_id = asset,
      assignee_id = assignee, type = order_type, priority = order_priority, due_at = due, revision = revision + 1
      where id = item.id;
    if (item.code, item.title, item.description, item.asset_id, item.type, item.priority, item.due_at)
        is distinct from (order_code, order_title, description_text, asset, order_type, order_priority, due) then
      insert into public.work_order_events(workspace_id, order_id, actor_id, event_type)
        values (target_workspace, item.id, actor, 'details_updated');
    end if;
  end if;
  if prior_assignee is distinct from assignee then
    insert into public.work_order_events(workspace_id, order_id, actor_id, event_type, note, created_at)
      values (target_workspace, item.id, actor, 'assignment_changed', coalesce(assignee_name, 'Unassigned'), clock_timestamp());
  end if;
  return item.id;
end;
$$;

create function public.transition_work_order(target uuid, expected integer, next_status public.work_order_status, reason text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  item public.work_orders := private.lock_work_order(target, expected);
  actor uuid := auth.uid();
  role_name public.workspace_role;
  note_text text := nullif(btrim(reason), '');
  changed_at timestamptz := clock_timestamp();
begin
  select role into role_name from public.memberships where workspace_id = item.workspace_id
    and user_id = actor and active for share;
  if length(note_text) > 500 then raise check_violation using message = 'Keep the reason within 500 characters.'; end if;

  if role_name in ('admin', 'supervisor') then
    if next_status = 'cancelled' then
      if note_text is null then raise check_violation using message = 'A cancellation reason is required.'; end if;
    elsif not (item.status = 'review' and next_status in ('in_progress', 'completed')) or next_status is null then
      raise check_violation using message = 'This transition is unavailable.';
    end if;
  elsif role_name = 'technician' and item.assignee_id = actor then
    if next_status is null or not (
      (item.status in ('open', 'on_hold') and next_status = 'in_progress')
      or (item.status = 'in_progress' and next_status in ('on_hold', 'review'))
    ) then
      raise check_violation using message = 'This transition is unavailable.';
    end if;
  else
    raise insufficient_privilege using message = 'You cannot transition this work order.';
  end if;

  if next_status in ('review', 'completed') and exists (
    select 1 from public.checklist_items where work_order_id = item.id and required and done_at is null
  ) then
    raise check_violation using message = 'Complete the required checklist items first.';
  end if;

  update public.work_orders set status = next_status, revision = revision + 1,
    started_at = case when next_status = 'in_progress' then coalesce(started_at, changed_at) else started_at end,
    submitted_at = case when next_status = 'review' then changed_at
      when item.status = 'review' and next_status = 'in_progress' then null else submitted_at end,
    completed_at = case when next_status = 'completed' then changed_at else completed_at end
    where id = item.id;
  insert into public.work_order_events(workspace_id, order_id, actor_id, event_type, from_status, to_status, note, created_at)
    values (item.workspace_id, item.id, actor, 'status_changed', item.status, next_status, note_text, changed_at);
end;
$$;

create function public.add_work_order_checklist(target uuid, expected integer, item_label text, is_required boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  item public.work_orders := private.lock_work_order(target, expected);
  actor uuid := auth.uid();
  label_text text := btrim(item_label);
begin
  perform 1 from public.memberships where workspace_id = item.workspace_id and user_id = actor
    and active and role in ('admin', 'supervisor') for share;
  if not found then raise insufficient_privilege using message = 'Only workspace managers may add checklist items.'; end if;
  if item.status = 'review' then raise check_violation using message = 'Return for rework before changing the checklist.'; end if;
  if coalesce(length(label_text), 0) not between 1 and 160 or is_required is null then
    raise check_violation using message = 'Enter a valid checklist label.';
  end if;
  if (select count(*) from public.checklist_items where work_order_id = item.id) >= 100 then
    raise check_violation using message = 'A work order can have up to 100 checklist items.';
  end if;

  insert into public.checklist_items(workspace_id, work_order_id, label, required, position)
    select item.workspace_id, item.id, label_text, is_required, coalesce(max(position) + 1, 0)
      from public.checklist_items where work_order_id = item.id;
  update public.work_orders set revision = revision + 1 where id = item.id;
  insert into public.work_order_events(workspace_id, order_id, actor_id, event_type, note)
    values (item.workspace_id, item.id, actor, 'checklist_added', label_text);
end;
$$;

create function public.set_work_order_checklist(target uuid, expected integer, checklist_item uuid, done boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  item public.work_orders := private.lock_work_order(target, expected);
  actor uuid := auth.uid();
  label_text text;
begin
  perform 1 from public.memberships where workspace_id = item.workspace_id and user_id = actor
    and active and role = 'technician' for share;
  if not found or item.assignee_id is distinct from actor then
    raise insufficient_privilege using message = 'Only the assigned technician may update the checklist.';
  end if;
  if item.status <> 'in_progress' or done is null then
    raise check_violation using message = 'Checklist items can be updated while work is in progress.';
  end if;
  select label into label_text from public.checklist_items where id = checklist_item and work_order_id = item.id;
  if not found then raise foreign_key_violation using message = 'Checklist item is unavailable.'; end if;
  update public.checklist_items set done_at = case when done then clock_timestamp() else null end,
    done_by = case when done then actor else null end
    where id = checklist_item and (done_at is not null) is distinct from done;
  if not found then return; end if;
  update public.work_orders set revision = revision + 1 where id = item.id;
  insert into public.work_order_events(workspace_id, order_id, actor_id, event_type, note)
    values (item.workspace_id, item.id, actor, case when done then 'checklist_completed' else 'checklist_reopened' end, label_text);
end;
$$;

revoke all on function public.save_work_order(uuid,jsonb,uuid,integer),
  public.transition_work_order(uuid,integer,public.work_order_status,text),
  public.add_work_order_checklist(uuid,integer,text,boolean),
  public.set_work_order_checklist(uuid,integer,uuid,boolean) from public, anon, authenticated;
grant execute on function public.save_work_order(uuid,jsonb,uuid,integer),
  public.transition_work_order(uuid,integer,public.work_order_status,text),
  public.add_work_order_checklist(uuid,integer,text,boolean),
  public.set_work_order_checklist(uuid,integer,uuid,boolean) to authenticated;
