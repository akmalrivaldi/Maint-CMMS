alter table public.parts
  add column low_stock boolean generated always as (on_hand <= reorder_point) stored;
create index parts_low_stock_idx on public.parts (workspace_id, code) where low_stock and archived_at is null;

alter table public.stock_movements
  add column kind text not null default 'legacy' check (kind in ('legacy', 'receive', 'issue', 'adjust')),
  add column balance_after numeric check (balance_after >= 0 and balance_after < 'Infinity'::numeric);
alter table public.stock_movements add constraint movement_kind_matches_delta check (
  kind = 'legacy' or
  (balance_after is not null and (
    (kind = 'receive' and delta > 0 and work_order_id is null)
    or (kind = 'issue' and delta < 0)
    or kind = 'adjust'
  ))
);

revoke update, delete, truncate on public.stock_movements from public, anon, authenticated, service_role;
create function private.block_movement_changes() returns trigger
language plpgsql set search_path = ''
as $$
begin
  raise insufficient_privilege using message = 'Stock movements are immutable.';
end;
$$;
revoke all on function private.block_movement_changes() from public, anon, authenticated;
create trigger immutable_stock_movements before update or delete or truncate on public.stock_movements
  for each statement execute function private.block_movement_changes();

create function public.save_inventory_part(target_workspace uuid, details jsonb, target uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  item public.parts;
  part_code text := btrim(details->>'code');
  part_name text := btrim(details->>'name');
  part_unit text := btrim(details->>'unit');
  reorder_text text := details->>'reorder_point';
begin
  perform 1 from public.memberships where workspace_id = target_workspace and user_id = auth.uid()
    and active and role in ('admin', 'supervisor') for share;
  if not found then raise insufficient_privilege using message = 'Only managers can manage parts.'; end if;

  if coalesce(length(part_code), 0) not between 1 and 40
    or coalesce(length(part_name), 0) not between 1 and 120
    or coalesce(length(part_unit), 0) not between 1 and 32
    or reorder_text is null or length(reorder_text) > 48 or reorder_text !~ '^[0-9]+([.][0-9]+)?$' then
    raise check_violation using message = 'Enter valid part details and a non-negative reorder point.';
  end if;
  if target is null then
    insert into public.parts(workspace_id, code, name, unit, reorder_point)
      values (target_workspace, part_code, part_name, part_unit, reorder_text::numeric)
      returning id into target;
  else
    select * into item from public.parts where workspace_id = target_workspace and id = target for update;
    if not found or item.archived_at is not null then raise insufficient_privilege using message = 'Part is unavailable.'; end if;
    if part_unit <> item.unit and exists (select 1 from public.stock_movements where part_id = target) then
      raise check_violation using message = 'The unit cannot change after a stock movement.';
    end if;
    update public.parts set code = part_code, name = part_name, unit = part_unit, reorder_point = reorder_text::numeric
      where id = target;
  end if;
  return target;
end;
$$;

create function public.archive_inventory_part(target_workspace uuid, target uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  item public.parts;
begin
  perform 1 from public.memberships where workspace_id = target_workspace and user_id = auth.uid()
    and active and role in ('admin', 'supervisor') for share;
  if not found then raise insufficient_privilege using message = 'Only managers can archive parts.'; end if;
  select * into item from public.parts where workspace_id = target_workspace and id = target for update;
  if not found or item.archived_at is not null then raise insufficient_privilege using message = 'Part is unavailable.'; end if;
  if item.on_hand <> 0 then raise check_violation using message = 'Bring stock to zero before archiving this part.'; end if;
  update public.parts set archived_at = clock_timestamp() where id = target;
end;
$$;

create function public.record_stock_movement(
  target_workspace uuid, target_part uuid, movement_kind text, quantity_text text,
  movement_reason text, request_key uuid, target_order uuid default null
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  role_name public.workspace_role;
  item public.parts;
  work public.work_orders;
  previous public.stock_movements;
  quantity numeric;
  change numeric;
  balance numeric;
  note_text text := btrim(movement_reason);
  movement_id uuid;
  happened_at timestamptz;
begin
  select role into role_name from public.memberships where workspace_id = target_workspace and user_id = actor
    and active for share;
  if role_name is null or (role_name = 'technician' and (movement_kind is distinct from 'issue' or target_order is null)) then
    raise insufficient_privilege using message = 'You cannot record this stock movement.';
  end if;
  if request_key is null or movement_kind is null or movement_kind not in ('receive', 'issue', 'adjust')
    or coalesce(length(note_text), 0) not between 1 and 500
    or quantity_text is null or length(quantity_text) > 48 or quantity_text !~ '^-?[0-9]+([.][0-9]+)?$'
    or (movement_kind = 'receive' and target_order is not null) then
    raise check_violation using message = 'Enter a valid movement, quantity, and reason.';
  end if;
  quantity := quantity_text::numeric;
  if quantity = 0 or (movement_kind <> 'adjust' and quantity < 0) then
    raise check_violation using message = 'Enter a nonzero adjustment or a positive receipt or issue quantity.';
  end if;
  change := case when movement_kind = 'issue' then -quantity else quantity end;

  -- A retry with the same payload can return the original result after the order closes.
  perform pg_advisory_xact_lock(hashtextextended(target_workspace::text || ':' || request_key::text, 606));
  select * into previous from public.stock_movements where workspace_id = target_workspace and idempotency_key = request_key;
  if found then
    if previous.actor_id is distinct from actor or previous.part_id is distinct from target_part
      or previous.work_order_id is distinct from target_order or previous.kind is distinct from movement_kind
      or previous.delta is distinct from change or previous.reason is distinct from note_text then
      raise unique_violation using message = 'This movement request was already used for different details.';
    end if;
    return previous.id;
  end if;

  if target_order is not null then
    select * into work from public.work_orders where workspace_id = target_workspace and id = target_order for update;
    if not found or (role_name = 'technician' and work.assignee_id is distinct from actor) then
      raise insufficient_privilege using message = 'Work order is unavailable.';
    end if;
    if work.status not in ('open', 'in_progress', 'on_hold')
      or (role_name = 'technician' and work.status <> 'in_progress') then
      raise check_violation using message = 'Stock can only be recorded against an order open for work.';
    end if;
  end if;

  select * into item from public.parts where workspace_id = target_workspace and id = target_part for update;
  if not found or item.archived_at is not null then raise foreign_key_violation using message = 'Choose an active part in this workspace.'; end if;
  balance := item.on_hand + change;
  if balance < 0 then raise check_violation using message = 'Insufficient stock for this movement.'; end if;

  happened_at := clock_timestamp();
  insert into public.stock_movements(workspace_id, part_id, work_order_id, delta, reason, actor_id,
    idempotency_key, created_at, kind, balance_after)
    values (target_workspace, target_part, target_order, change, note_text, actor, request_key, happened_at, movement_kind, balance)
    returning id into movement_id;
  update public.parts set on_hand = balance where id = target_part;
  if target_order is not null then
    update public.work_orders set revision = revision + 1 where id = target_order;
    insert into public.work_order_events(workspace_id, order_id, actor_id, event_type, note, created_at)
      values (target_workspace, target_order, actor, 'stock_' || movement_kind,
        item.code || ' · ' || change::text || ' ' || item.unit || ' · ' || note_text, happened_at);
  end if;
  return movement_id;
end;
$$;

revoke all on function public.save_inventory_part(uuid,jsonb,uuid), public.archive_inventory_part(uuid,uuid),
  public.record_stock_movement(uuid,uuid,text,text,text,uuid,uuid) from public, anon, authenticated;
grant execute on function public.save_inventory_part(uuid,jsonb,uuid), public.archive_inventory_part(uuid,uuid),
  public.record_stock_movement(uuid,uuid,text,text,text,uuid,uuid) to authenticated;
