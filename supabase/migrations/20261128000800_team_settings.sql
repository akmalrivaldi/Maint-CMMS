alter table public.memberships add column revision integer not null default 0;

create table public.membership_changes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id),
  actor_id uuid not null,
  member_id uuid not null,
  previous_role public.workspace_role,
  previous_active boolean,
  role public.workspace_role not null,
  active boolean not null,
  created_at timestamptz not null default now(),
  foreign key (workspace_id, actor_id) references public.memberships(workspace_id,user_id),
  foreign key (workspace_id, member_id) references public.memberships(workspace_id,user_id)
);
create index membership_changes_workspace_idx on public.membership_changes (workspace_id,created_at desc,id);
alter table public.membership_changes enable row level security;
revoke all on public.membership_changes from public, anon, authenticated;
grant select on public.membership_changes to authenticated;
create policy membership_changes_read on public.membership_changes for select to authenticated
using (private.active_role(workspace_id) = 'admin');

create function private.lock_workspace_admin(target_workspace uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if private.active_role(target_workspace) is distinct from 'admin' then
    raise insufficient_privilege using message = 'Only workspace admins may make this change.';
  end if;
  perform 1 from public.workspaces where id = target_workspace for no key update;
  perform 1 from public.memberships where workspace_id = target_workspace and user_id = auth.uid()
    and active and role = 'admin' for share;
  if not found then raise insufficient_privilege using message = 'Only workspace admins may make this change.'; end if;
end;
$$;
revoke all on function private.lock_workspace_admin(uuid) from public, anon, authenticated;

create function public.change_workspace_member(target_workspace uuid, target_member uuid,
  next_role public.workspace_role, next_active boolean, expected integer)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  member public.memberships;
begin
  perform private.lock_workspace_admin(target_workspace);
  if next_role is null or next_active is null then raise check_violation using message = 'Choose a valid role and membership status.'; end if;
  select * into member from public.memberships where workspace_id = target_workspace and user_id = target_member for update;
  if not found then raise insufficient_privilege using message = 'Membership is unavailable.'; end if;
  if member.revision is distinct from expected then
    raise serialization_failure using message = 'Membership changed. Reload and try again.';
  end if;
  if member.role = next_role and member.active = next_active then return; end if;
  if member.role = 'admin' and member.active and (next_role <> 'admin' or not next_active)
    and not exists (select 1 from public.memberships where workspace_id = target_workspace and user_id <> target_member
      and role = 'admin' and active) then
    raise check_violation using message = 'Keep at least one active workspace admin.';
  end if;

  -- The workspace row also changes version so stale repeatable-read transactions
  -- cannot validate the last-admin check against an older membership snapshot.
  update public.workspaces set name = name where id = target_workspace;
  update public.memberships set role = next_role, active = next_active, revision = revision + 1
    where workspace_id = target_workspace and user_id = target_member;
  insert into public.membership_changes(workspace_id,actor_id,member_id,previous_role,previous_active,role,active)
    values (target_workspace,auth.uid(),target_member,member.role,member.active,next_role,next_active);
end;
$$;

create function public.add_existing_workspace_member(target_workspace uuid, account_email text,
  initial_name text, next_role public.workspace_role)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  member_id_value uuid;
  resolved_email text := lower(btrim(account_email));
  display_text text := nullif(btrim(initial_name), '');
begin
  perform private.lock_workspace_admin(target_workspace);
  if coalesce(length(resolved_email),0) not between 3 and 254 or length(display_text) > 120 or next_role is null then
    raise check_violation using message = 'Enter a valid email, role, and display name.';
  end if;
  select id into member_id_value from auth.users where lower(email) = resolved_email and email_confirmed_at is not null
    and deleted_at is null and coalesce(is_anonymous,false) = false
    and (banned_until is null or banned_until <= clock_timestamp());
  if not found then raise check_violation using message = 'No eligible existing account matches this email.'; end if;
  if exists (select 1 from public.memberships where workspace_id = target_workspace and user_id = member_id_value) then
    raise unique_violation using message = 'This account already belongs to the workspace. Edit its membership in Team.';
  end if;
  if not exists (select 1 from public.profiles where user_id = member_id_value) then
    if display_text is null then raise check_violation using message = 'Enter a display name for this account.'; end if;
    insert into public.profiles(user_id,display_name) values (member_id_value,display_text)
      on conflict (user_id) do nothing;
  end if;

  update public.workspaces set name = name where id = target_workspace;
  insert into public.memberships(workspace_id,user_id,role) values (target_workspace,member_id_value,next_role);
  insert into public.membership_changes(workspace_id,actor_id,member_id,role,active)
    values (target_workspace,auth.uid(),member_id_value,next_role,true);
  return member_id_value;
end;
$$;

create function public.save_profile_name(target_workspace uuid, new_name text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  display_text text := btrim(new_name);
begin
  perform 1 from public.memberships where workspace_id = target_workspace and user_id = auth.uid() and active for share;
  if not found then raise insufficient_privilege using message = 'Workspace membership is required.'; end if;
  if coalesce(length(display_text),0) not between 1 and 120 then
    raise check_violation using message = 'Enter a display name of up to 120 characters.';
  end if;
  update public.profiles set display_name = display_text where user_id = auth.uid();
end;
$$;

create function public.save_workspace_settings(target_workspace uuid, new_name text, new_timezone text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  workspace_name text := btrim(new_name);
begin
  perform private.lock_workspace_admin(target_workspace);
  if coalesce(length(workspace_name),0) not between 1 and 120 or not exists (
    select 1 from pg_timezone_names where name = new_timezone and (name = 'UTC' or name like '%/%')
      and name not like 'posix/%' and name not like 'right/%'
  ) then raise check_violation using message = 'Enter a workspace name and valid timezone.'; end if;
  update public.workspaces set name = workspace_name, timezone = new_timezone where id = target_workspace;
end;
$$;

create function public.workspace_local_time(target_workspace uuid, local_value timestamp)
returns timestamptz
language plpgsql stable security invoker set search_path = ''
as $$
declare
  zone_name text;
  instant timestamptz;
begin
  select timezone into zone_name from public.workspaces where id = target_workspace;
  if not found then raise insufficient_privilege using message = 'Workspace is unavailable.'; end if;
  instant := local_value at time zone zone_name;
  if local_value is null or not isfinite(local_value) or (instant at time zone zone_name) <> local_value then
    raise check_violation using message = 'Choose a valid local date and time.';
  end if;
  return instant;
end;
$$;

create function public.team_workload(target_workspace uuid)
returns table(assignee_id uuid, total bigint)
language sql stable security invoker set search_path = ''
as $$
  select orders.assignee_id, count(*) from public.work_orders orders
  where orders.workspace_id = target_workspace and orders.assignee_id is not null
    and orders.status not in ('completed','cancelled')
  group by orders.assignee_id;
$$;

revoke all on function public.change_workspace_member(uuid,uuid,public.workspace_role,boolean,integer),
  public.add_existing_workspace_member(uuid,text,text,public.workspace_role), public.save_profile_name(uuid,text),
  public.save_workspace_settings(uuid,text,text), public.workspace_local_time(uuid,timestamp), public.team_workload(uuid)
  from public, anon, authenticated;
grant execute on function public.change_workspace_member(uuid,uuid,public.workspace_role,boolean,integer),
  public.add_existing_workspace_member(uuid,text,text,public.workspace_role), public.save_profile_name(uuid,text),
  public.save_workspace_settings(uuid,text,text), public.workspace_local_time(uuid,timestamp), public.team_workload(uuid)
  to authenticated;
