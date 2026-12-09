begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(26);

insert into auth.users (id) values ('00000000-0000-4000-8000-000000000003'), ('00000000-0000-4000-8000-000000000004'), ('00000000-0000-4000-8000-000000000005');
insert into public.profiles (user_id, display_name)
values ('00000000-0000-4000-8000-000000000003', 'Supervisor'), ('00000000-0000-4000-8000-000000000004', 'Technician'), ('00000000-0000-4000-8000-000000000005', 'Other admin');
insert into public.workspaces (id, name) values ('00000000-0000-4000-8000-000000000001', 'Plant A'), ('00000000-0000-4000-8000-000000000002', 'Plant B');
insert into public.memberships (workspace_id, user_id, role) values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', 'supervisor'), ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000004', 'technician'), ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000005', 'admin');
insert into public.locations (id, workspace_id, code, name) values
  ('00000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000001', 'PROD', 'Production'), ('00000000-0000-4000-8000-000000000009', '00000000-0000-4000-8000-000000000002', 'UTIL', 'Utilities');
insert into public.locations (id, workspace_id, parent_id, code, name) values
  ('00000000-0000-4000-8000-000000000007', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000006', 'L1', 'Line'),
  ('00000000-0000-4000-8000-000000000008', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000007', 'L1-PU', 'Pump room');
insert into public.assets (id, workspace_id, location_id, code, name, criticality, status)
values ('00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000008', 'PU-1', 'Pump', 'high', 'operational');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000003';
select lives_ok($test$insert into public.locations (workspace_id, code, name) values ('00000000-0000-4000-8000-000000000001', 'NEW', 'New location')$test$, 'supervisor can create a location');
select lives_ok($test$insert into public.assets (workspace_id, location_id, code, name, criticality, status) values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000008', 'NEW', 'New asset', 'medium', 'operational')$test$, 'supervisor can create an asset');
select lives_ok($test$update public.assets set name = 'Edited asset' where workspace_id = '00000000-0000-4000-8000-000000000001' and code = 'NEW'$test$, 'supervisor can edit an asset');
select throws_ok($test$update public.locations set parent_id = '00000000-0000-4000-8000-000000000006' where id = '00000000-0000-4000-8000-000000000006'$test$, '23514', null, 'self-parenting is rejected');
select throws_ok($test$update public.locations set parent_id = '00000000-0000-4000-8000-000000000008' where id = '00000000-0000-4000-8000-000000000006'$test$, '23514', null, 'indirect cycles are rejected');
select throws_ok($test$update public.locations set parent_id = '00000000-0000-4000-8000-000000000009' where id = '00000000-0000-4000-8000-000000000007'$test$, '23503', null, 'cross-workspace parent is rejected');
select throws_ok($test$update public.assets set location_id = '00000000-0000-4000-8000-000000000009' where id = '00000000-0000-4000-8000-00000000000a'$test$, '23503', null, 'cross-workspace asset location is rejected');
select throws_ok($test$insert into public.locations (workspace_id, code, name) values ('00000000-0000-4000-8000-000000000002', 'FAIL', 'Cross write')$test$, '42501', null, 'supervisor cannot insert into another workspace');
select throws_ok($test$update public.assets set workspace_id = '00000000-0000-4000-8000-000000000002' where id = '00000000-0000-4000-8000-00000000000a'$test$, '42501', null, 'workspace reassignment is denied');
select throws_ok($test$update public.locations set archived_at = now() where id = '00000000-0000-4000-8000-000000000006'$test$, '23514', null, 'location with active children cannot be archived');
select throws_ok($test$update public.locations set archived_at = now() where id = '00000000-0000-4000-8000-000000000008'$test$, '23514', null, 'location with active assets cannot be archived');
select lives_ok($test$update public.assets set archived_at = now() where workspace_id = '00000000-0000-4000-8000-000000000001' and location_id = '00000000-0000-4000-8000-000000000008'$test$, 'supervisor can archive assets');
select lives_ok($test$update public.locations set archived_at = now() where id = '00000000-0000-4000-8000-000000000008'$test$, 'supervisor can archive an empty leaf');
select is((select count(*) from public.assets where workspace_id = '00000000-0000-4000-8000-000000000001' and archived_at is not null), 2::bigint, 'archived assets remain readable');
select throws_ok($test$insert into public.assets (workspace_id, location_id, code, name, criticality, status) values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000008', 'FAIL', 'Bad location', 'low', 'down')$test$, '23503', null, 'archived location cannot receive new assets');
select throws_ok($test$insert into public.locations (workspace_id, parent_id, code, name) values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000008', 'FAIL', 'Bad parent')$test$, '23503', null, 'archived location cannot receive children');
select lives_ok($test$update public.assets set name = 'Forbidden' where id = '00000000-0000-4000-8000-00000000000a'$test$, 'archived asset edits are filtered by RLS');
select is((select name from public.assets where id = '00000000-0000-4000-8000-00000000000a'), 'Pump'::text, 'archived asset is immutable');
select throws_ok($test$delete from public.assets where id = '00000000-0000-4000-8000-00000000000a'$test$, '42501', null, 'deletion is denied');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000004';
select is((select count(*) from public.assets where id = '00000000-0000-4000-8000-00000000000a'), 1::bigint, 'technician can read workspace asset history');
select throws_ok($test$insert into public.locations (workspace_id, code, name) values ('00000000-0000-4000-8000-000000000001', 'FAIL', 'Forbidden')$test$, '42501', null, 'technician cannot create locations');
select throws_ok($test$insert into public.assets (workspace_id, location_id, code, name, criticality, status) values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000007', 'FAIL', 'Forbidden', 'low', 'down')$test$, '42501', null, 'technician cannot create assets');
select lives_ok($test$update public.locations set name = 'Forbidden' where id = '00000000-0000-4000-8000-000000000007'$test$, 'technician updates are filtered by RLS');
select is((select name from public.locations where id = '00000000-0000-4000-8000-000000000007'), 'Line'::text, 'technician cannot change the location');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000005';
select lives_ok($test$insert into public.locations (workspace_id, code, name) values ('00000000-0000-4000-8000-000000000002', 'ADMIN', 'Created by admin')$test$, 'admin can create locations in their workspace');
select is((select count(*) from public.locations where id = '00000000-0000-4000-8000-000000000006'), 0::bigint, 'admin cannot read a location across workspaces');
reset role;

select * from finish();
rollback;
