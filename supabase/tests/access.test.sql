begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(27);

insert into auth.users (id) values ('00000000-0000-4000-8000-000000000003'), ('00000000-0000-4000-8000-000000000004'), ('00000000-0000-4000-8000-000000000005'), ('00000000-0000-4000-8000-000000000006'), ('00000000-0000-4000-8000-000000000007');
insert into public.profiles (user_id, display_name) select id, 'Test profile' from auth.users
where id in ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000004', '00000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000007');
insert into public.workspaces (id, name) values ('00000000-0000-4000-8000-000000000001', 'Test plant A'), ('00000000-0000-4000-8000-000000000002', 'Test plant B');
insert into public.memberships (workspace_id, user_id, role, active) values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000003', 'admin', true),
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000004', 'supervisor', true),
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000005', 'technician', true),
  ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000006', 'admin', true),
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000007', 'technician', false);
insert into public.locations (id, workspace_id, code, name) values
  ('00000000-0000-4000-8000-000000000008', '00000000-0000-4000-8000-000000000001', 'UTIL', 'Utilities'), ('00000000-0000-4000-8000-000000000009', '00000000-0000-4000-8000-000000000002', 'UTIL', 'Utilities');
insert into public.assets (id, workspace_id, location_id, code, name, criticality, status) values
  ('00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000008', 'PU-01', 'Pump', 'high', 'operational'),
  ('00000000-0000-4000-8000-00000000000b', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000009', 'PU-01', 'Pump', 'high', 'operational');
insert into public.work_orders (id, workspace_id, asset_id, code, title, type, priority, assignee_id, created_by) values
  ('00000000-0000-4000-8000-00000000000c', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000a', 'WO-1', 'Assigned order', 'corrective', 'high', '00000000-0000-4000-8000-000000000005', '00000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-00000000000d', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000a', 'WO-2', 'Unassigned order', 'inspection', 'low', null, '00000000-0000-4000-8000-000000000004'),
  ('00000000-0000-4000-8000-00000000000e', '00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-00000000000b', 'WO-1', 'Other workspace order', 'inspection', 'low', '00000000-0000-4000-8000-000000000006', '00000000-0000-4000-8000-000000000006');
insert into public.checklist_items (workspace_id, work_order_id, label, position) values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000c', 'Own item', 0), ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000d', 'Hidden item', 0), ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-00000000000e', 'Other item', 0);
insert into public.work_order_events (workspace_id, order_id, actor_id, event_type) values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000c', '00000000-0000-4000-8000-000000000004', 'created'), ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000d', '00000000-0000-4000-8000-000000000004', 'created'), ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-00000000000e', '00000000-0000-4000-8000-000000000006', 'created');
insert into public.parts (id, workspace_id, code, name, unit) values ('00000000-0000-4000-8000-00000000000f', '00000000-0000-4000-8000-000000000001', 'PT-1', 'Seal', 'each');
insert into public.stock_movements (workspace_id, part_id, work_order_id, actor_id, delta, reason, idempotency_key) values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000f', '00000000-0000-4000-8000-00000000000c', '00000000-0000-4000-8000-000000000005', -1, 'Own issue', gen_random_uuid()),
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000f', null, '00000000-0000-4000-8000-000000000004', 4, 'Receipt', gen_random_uuid());
insert into public.pm_plans (workspace_id, asset_id, title, interval_days, next_due_at) values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000a', 'Inspect pump', 14, '2026-12-01');

select is((select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relrowsecurity), 15::bigint, 'all application tables have RLS');
select throws_ok($test$insert into public.assets (workspace_id, location_id, code, name, criticality, status) values ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000009', 'BAD', 'Bad link', 'high', 'down')$test$, '23503', null, 'asset cannot link to another workspace');
select throws_ok($test$update public.work_orders set assignee_id = '00000000-0000-4000-8000-000000000006' where id = '00000000-0000-4000-8000-00000000000c'$test$, '23503', null, 'work order cannot link an assignee in another workspace');
select throws_ok($test$update public.parts set on_hand = -1 where id = '00000000-0000-4000-8000-00000000000f'$test$, '23514', null, 'negative inventory is rejected');
set local role anon;
select throws_ok($test$select * from public.assets$test$, '42501', null, 'anonymous users cannot read assets');
select throws_ok($test$insert into public.workspaces (name) values ('Forbidden')$test$, '42501', null, 'anonymous users cannot create a workspace');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000003';
select is((select count(*) from public.workspaces), 1::bigint, 'admin sees only their workspace');
select is((select count(*) from public.assets), 1::bigint, 'admin cannot read assets across workspaces');
select is((select count(*) from public.work_orders), 2::bigint, 'admin sees all local work orders');
with updated as (
  update public.assets set name = 'Forbidden'
  where id = '00000000-0000-4000-8000-00000000000b' returning id
)
select is((select count(*) from updated), 0::bigint, 'admin cannot write assets across workspaces');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000004';
select is((select count(*) from public.work_orders), 2::bigint, 'supervisor sees all local work orders');
select is((select count(*) from public.pm_plans), 1::bigint, 'supervisor can read PM plans');
select is((select count(*) from public.stock_movements), 2::bigint, 'supervisor can read the workspace ledger');
select throws_ok($test$update public.memberships set role = 'admin' where user_id = '00000000-0000-4000-8000-000000000004'$test$, '42501', null, 'supervisor cannot escalate membership');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000005';
select is((select count(*) from public.locations), 1::bigint, 'technician can read workspace locations');
select is((select count(*) from public.parts), 1::bigint, 'technician can read workspace stock');
select is((select count(*) from public.work_orders), 1::bigint, 'technician reads only assigned orders');
select is((select title from public.work_orders), 'Assigned order', 'technician sees their own order');
select is((select label from public.checklist_items), 'Own item', 'checklists follow order visibility');
select is((select count(*) from public.work_order_events), 1::bigint, 'work order events follow order visibility');
select is((select reason from public.stock_movements), 'Own issue', 'technician reads only their visible order ledger entries');
select is((select count(*) from public.pm_plans), 0::bigint, 'technician cannot read PM plans');
select is((select count(*) from public.memberships), 1::bigint, 'technician reads only their own membership');
select throws_ok($test$update public.work_orders set status = 'completed' where id = '00000000-0000-4000-8000-00000000000c'$test$, '42501', null, 'technician cannot directly complete an order');
select throws_ok($test$update public.work_orders set title = 'Forbidden' where id = '00000000-0000-4000-8000-00000000000d'$test$, '42501', null, 'technician cannot change another order');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000007';
select is((select count(*) from public.workspaces), 0::bigint, 'inactive user cannot read the workspace');
select is((select count(*) from public.assets), 0::bigint, 'inactive user cannot read assets');
reset role;

select * from finish();
rollback;
