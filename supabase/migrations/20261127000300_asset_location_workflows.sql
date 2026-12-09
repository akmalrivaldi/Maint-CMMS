grant insert (workspace_id, parent_id, code, name),
  update (parent_id, code, name, archived_at) on public.locations to authenticated;
grant insert (workspace_id, location_id, code, name, criticality, status, model, serial, commissioned_at),
  update (location_id, code, name, criticality, status, model, serial, commissioned_at, archived_at)
  on public.assets to authenticated;

create policy locations_insert on public.locations for insert to authenticated
with check (private.active_role(workspace_id) in ('admin', 'supervisor'));

create policy locations_update on public.locations for update to authenticated
using (private.active_role(workspace_id) in ('admin', 'supervisor') and archived_at is null)
with check (private.active_role(workspace_id) in ('admin', 'supervisor'));

create policy assets_insert on public.assets for insert to authenticated
with check (private.active_role(workspace_id) in ('admin', 'supervisor'));

create policy assets_update on public.assets for update to authenticated
using (private.active_role(workspace_id) in ('admin', 'supervisor') and archived_at is null)
with check (private.active_role(workspace_id) in ('admin', 'supervisor'));

create index locations_parent_idx on public.locations (workspace_id, parent_id);

create function private.check_registry_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if current_setting('role', true) = 'authenticated'
     and coalesce(private.active_role(new.workspace_id) not in ('admin', 'supervisor'), true) then
    raise insufficient_privilege using message = 'You cannot manage this workspace.';
  end if;

  if tg_op = 'UPDATE' then
    if new.workspace_id <> old.workspace_id then
      raise check_violation using message = 'The workspace cannot change.';
    end if;
    if old.archived_at is not null then
      raise check_violation using message = 'Archived records cannot be changed.';
    end if;
  end if;

  -- Serialize graph and archive changes within a workspace. A write also makes
  -- stale repeatable-read writers fail instead of validating against old rows.
  update public.workspaces set name = name where id = new.workspace_id;

  if new.archived_at is not null then
    new.archived_at := now();
    if tg_table_name = 'locations' and (
      exists (select 1 from public.locations
              where workspace_id = new.workspace_id and parent_id = new.id and archived_at is null)
      or exists (select 1 from public.assets
                 where workspace_id = new.workspace_id and location_id = new.id and archived_at is null)
    ) then
      raise check_violation using message = 'Move or archive active child locations and assets first.';
    end if;
  end if;

  if tg_table_name = 'locations' then
    if new.parent_id is not null and new.archived_at is null then
      if new.parent_id = new.id or exists (
        with recursive ancestors(id, parent_id) as (
          select id, parent_id from public.locations
          where workspace_id = new.workspace_id and id = new.parent_id
          union
          select parent.id, parent.parent_id
          from public.locations as parent join ancestors on parent.id = ancestors.parent_id
          where parent.workspace_id = new.workspace_id
        )
        select 1 from ancestors where id = new.id
      ) then
        raise check_violation using message = 'A location cannot be its own ancestor.';
      end if;
      if not exists (select 1 from public.locations
                     where workspace_id = new.workspace_id and id = new.parent_id and archived_at is null) then
        raise foreign_key_violation using message = 'Choose an active parent in this workspace.';
      end if;
    end if;
  elsif new.archived_at is null and not exists (
    select 1 from public.locations
    where workspace_id = new.workspace_id and id = new.location_id and archived_at is null
  ) then
    raise foreign_key_violation using message = 'Choose an active location in this workspace.';
  end if;

  return new;
end;
$$;

revoke all on function private.check_registry_change() from public, anon, authenticated;

create trigger locations_registry_guard
before insert or update on public.locations
for each row execute function private.check_registry_change();

create trigger assets_registry_guard
before insert or update on public.assets
for each row execute function private.check_registry_change();
