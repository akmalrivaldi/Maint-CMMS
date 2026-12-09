begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(41);

create temporary table verify_orders (code text primary key, id uuid not null);
grant select, insert on pg_temp.verify_orders to authenticated;

insert into auth.users (id) values ('00000000-0000-4000-8100-000000000003'), ('00000000-0000-4000-8100-000000000004'), ('00000000-0000-4000-8100-000000000005'), ('00000000-0000-4000-8100-000000000006'), ('00000000-0000-4000-8100-00000000000b');
insert into public.profiles (user_id, display_name)
values ('00000000-0000-4000-8100-000000000003', 'Supervisor'), ('00000000-0000-4000-8100-000000000004', 'Assigned Tech'), ('00000000-0000-4000-8100-000000000005', 'Other Tech'), ('00000000-0000-4000-8100-000000000006', 'Inactive Tech'), ('00000000-0000-4000-8100-00000000000b', 'Foreign Tech');
insert into public.workspaces (id, name) values ('00000000-0000-4000-8100-000000000001', 'Plant A'), ('00000000-0000-4000-8100-000000000002', 'Plant B');
insert into public.memberships (workspace_id, user_id, role, active) values
  ('00000000-0000-4000-8100-000000000001', '00000000-0000-4000-8100-000000000003', 'supervisor', true), ('00000000-0000-4000-8100-000000000001', '00000000-0000-4000-8100-000000000004', 'technician', true),
  ('00000000-0000-4000-8100-000000000001', '00000000-0000-4000-8100-000000000005', 'technician', true), ('00000000-0000-4000-8100-000000000001', '00000000-0000-4000-8100-000000000006', 'technician', false),
  ('00000000-0000-4000-8100-000000000002', '00000000-0000-4000-8100-00000000000b', 'technician', true);
insert into public.locations (id, workspace_id, code, name) values
  ('00000000-0000-4000-8100-000000000007', '00000000-0000-4000-8100-000000000001', 'PROD', 'Production'), ('00000000-0000-4000-8100-000000000008', '00000000-0000-4000-8100-000000000002', 'PROD', 'Production');
insert into public.assets (id, workspace_id, location_id, code, name, criticality, status) values
  ('00000000-0000-4000-8100-000000000009', '00000000-0000-4000-8100-000000000001', '00000000-0000-4000-8100-000000000007', 'PU-1', 'Pump A', 'high', 'operational'),
  ('00000000-0000-4000-8100-00000000000a', '00000000-0000-4000-8100-000000000002', '00000000-0000-4000-8100-000000000008', 'PU-1', 'Pump B', 'high', 'operational');

reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8100-000000000003';
select throws_ok($test$select public.save_work_order('00000000-0000-4000-8100-000000000001',jsonb_build_object('code','BAD', 'title','Inspect guards', 'type','inspection', 'priority','high', 'asset_id','00000000-0000-4000-8100-00000000000a', 'assignee_id','00000000-0000-4000-8100-000000000004'))$test$, '23503', null, 'foreign workspace asset is rejected');
select throws_ok($test$select public.save_work_order('00000000-0000-4000-8100-000000000001',jsonb_build_object('code','BAD', 'title','Inspect guards', 'type','inspection', 'priority','high', 'asset_id','00000000-0000-4000-8100-000000000009', 'assignee_id','00000000-0000-4000-8100-00000000000b'))$test$, '23503', null, 'foreign workspace assignee is rejected');
select throws_ok($test$select public.save_work_order('00000000-0000-4000-8100-000000000001',jsonb_build_object('code','BAD', 'title','Inspect guards', 'type','inspection', 'priority','high', 'asset_id','00000000-0000-4000-8100-000000000009', 'assignee_id','00000000-0000-4000-8100-000000000006'))$test$, '23503', null, 'inactive assignee is rejected');
select throws_ok($test$select public.save_work_order('00000000-0000-4000-8100-000000000001',jsonb_build_object('code','BAD', 'title','Inspect guards', 'type','inspection', 'priority','high', 'asset_id','00000000-0000-4000-8100-000000000009', 'assignee_id','00000000-0000-4000-8100-000000000003'))$test$, '23503', null, 'non-technician assignee is rejected');
select throws_ok($test$select public.save_work_order('00000000-0000-4000-8100-000000000001',
  jsonb_build_object('code','BAD-DUE','title','Invalid due date','type','inspection','priority','high',
    'asset_id','00000000-0000-4000-8100-000000000009','due_at','infinity'))$test$,
  '23514', null, 'work order RPC rejects non-finite due dates');
select lives_ok($test$insert into verify_orders (code,id) select 'FLOW', public.save_work_order('00000000-0000-4000-8100-000000000001',jsonb_build_object('code','FLOW', 'title','Inspect guards', 'type','inspection', 'priority','high', 'asset_id','00000000-0000-4000-8100-000000000009', 'assignee_id','00000000-0000-4000-8100-000000000004'))$test$, 'supervisor creates and assigns an order');
select lives_ok($test$insert into verify_orders (code,id) select 'PEER', public.save_work_order('00000000-0000-4000-8100-000000000001',jsonb_build_object('code','PEER', 'title','Inspect guards', 'type','inspection', 'priority','high', 'asset_id','00000000-0000-4000-8100-000000000009', 'assignee_id','00000000-0000-4000-8100-000000000005'))$test$, 'supervisor assigns another technician');
select lives_ok($test$insert into verify_orders (code,id) select 'CANCEL', public.save_work_order('00000000-0000-4000-8100-000000000001',jsonb_build_object('code','CANCEL', 'title','Inspect guards', 'type','inspection', 'priority','high', 'asset_id','00000000-0000-4000-8100-000000000009', 'assignee_id',null))$test$, 'supervisor can create an unassigned order');
select lives_ok($test$select public.save_work_order('00000000-0000-4000-8100-000000000001',jsonb_build_object('code','FLOW', 'title','Inspect line guards', 'type','inspection', 'priority','high', 'asset_id','00000000-0000-4000-8100-000000000009', 'assignee_id','00000000-0000-4000-8100-000000000004'),(select id from public.work_orders where code = 'FLOW'),0)$test$, 'supervisor edits scope');
select lives_ok($test$select public.add_work_order_checklist((select id from verify_orders where code = 'FLOW'), 1, 'Inspect guards', true)$test$, 'supervisor defines a required checklist');
select throws_ok($test$select public.transition_work_order((select id from verify_orders where code = 'FLOW'), 2, 'completed')$test$, '23514', null, 'supervisor cannot bypass review');
select throws_ok($test$select public.transition_work_order((select id from verify_orders where code = 'CANCEL'), 0, 'cancelled')$test$, '23514', null, 'cancellation requires a reason');
select lives_ok($test$select public.transition_work_order((select id from verify_orders where code = 'CANCEL'), 0, 'cancelled', 'Duplicate request')$test$, 'supervisor cancels with reason');
select throws_ok($test$select public.transition_work_order((select id from verify_orders where code = 'CANCEL'), 1, 'in_progress')$test$, '23514', null, 'cancelled order is immutable');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8100-000000000004';
select is((select count(*) from public.work_orders where id = (select id from verify_orders where code = 'PEER')), 0::bigint, 'another technician order is hidden');
select throws_ok($test$select public.transition_work_order((select id from verify_orders where code = 'PEER'), 0, 'in_progress')$test$, '42501', null, 'technician cannot transition another technician order');
select throws_ok($test$select public.add_work_order_checklist((select id from verify_orders where code = 'PEER'), 0, 'Inspect guards', true)$test$, '42501', null, 'technician cannot modify another order checklist');
select throws_ok($test$select public.save_work_order('00000000-0000-4000-8100-000000000001',jsonb_build_object('code','FLOW', 'title','Inspect guards', 'type','inspection', 'priority','high', 'asset_id','00000000-0000-4000-8100-000000000009', 'assignee_id','00000000-0000-4000-8100-000000000004'),(select id from verify_orders where code = 'FLOW'),2)$test$, '42501', null, 'technician cannot edit scope');
select throws_ok($test$update public.work_orders set status='completed' where id = (select id from verify_orders where code = 'FLOW')$test$, '42501', null, 'direct writes remain denied');
select lives_ok($test$select public.transition_work_order((select id from verify_orders where code = 'FLOW'), 2, 'in_progress')$test$, 'assigned technician starts work');
select throws_ok($test$select public.transition_work_order((select id from verify_orders where code = 'FLOW'), 2, 'on_hold')$test$, '40001', null, 'stale revision is rejected');
select throws_ok($test$select public.transition_work_order((select id from verify_orders where code = 'FLOW'), 3, 'review')$test$, '23514', null, 'unfinished required item prevents submission');
select lives_ok($test$select public.transition_work_order((select id from verify_orders where code = 'FLOW'), 3, 'on_hold')$test$, 'technician can pause work');
select lives_ok($test$select public.transition_work_order((select id from verify_orders where code = 'FLOW'), 4, 'in_progress')$test$, 'technician can resume work');
select is((select started_at from public.work_orders where id = (select id from verify_orders where code = 'FLOW')), (select created_at from public.work_order_events where order_id = (select id from verify_orders where code = 'FLOW') and from_status = 'open'), 'resume preserves initial start time');
select lives_ok($test$select public.set_work_order_checklist((select id from verify_orders where code = 'FLOW'), 5, (select id from public.checklist_items where work_order_id = (select id from verify_orders where code = 'FLOW')), true)$test$, 'assigned technician completes the checklist');
select throws_ok($test$select public.transition_work_order((select id from verify_orders where code = 'FLOW'), 5, 'review')$test$, '40001', null, 'checklist change invalidates concurrent stale submission');
select lives_ok($test$select public.transition_work_order((select id from verify_orders where code = 'FLOW'), 6, 'review')$test$, 'completed checklist allows submission');
select throws_ok($test$select public.set_work_order_checklist((select id from verify_orders where code = 'FLOW'), 7, (select id from public.checklist_items where work_order_id = (select id from verify_orders where code = 'FLOW')), false)$test$, '23514', null, 'technician cannot change checklist in review');
select throws_ok($test$select public.transition_work_order((select id from verify_orders where code = 'FLOW'), 7, 'completed')$test$, '23514', null, 'technician cannot approve completion');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8100-000000000003';
select lives_ok($test$select public.transition_work_order((select id from verify_orders where code = 'FLOW'), 7, 'in_progress')$test$, 'supervisor returns work for rework');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8100-000000000004';
select lives_ok($test$select public.transition_work_order((select id from verify_orders where code = 'FLOW'), 8, 'review')$test$, 'technician resubmits after rework');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8100-000000000003';
select lives_ok($test$select public.transition_work_order((select id from verify_orders where code = 'FLOW'), 9, 'completed')$test$, 'supervisor approves completion');
select is((select count(*) from public.work_orders where id = (select id from verify_orders where code = 'FLOW') and started_at is not null and submitted_at is not null and completed_at is not null), 1::bigint, 'lifecycle timestamps persist');
select is((select count(*) from public.work_order_events where order_id = (select id from verify_orders where code = 'FLOW') and event_type = 'status_changed'), 7::bigint, 'each successful transition records an audit event');
select is((select count(*) from public.work_order_events where order_id = (select id from verify_orders where code = 'FLOW') and event_type = 'checklist_completed' and actor_id = '00000000-0000-4000-8100-000000000004'), 1::bigint, 'checklist audit retains actor');
select is((select note from public.work_order_events where order_id = (select id from verify_orders where code = 'CANCEL') and event_type = 'status_changed'), 'Duplicate request'::text, 'cancellation reason is audited');
select throws_ok($test$select public.save_work_order('00000000-0000-4000-8100-000000000001',jsonb_build_object('code','FLOW', 'title','Inspect guards', 'type','inspection', 'priority','high', 'asset_id','00000000-0000-4000-8100-000000000009', 'assignee_id','00000000-0000-4000-8100-000000000004'),(select id from verify_orders where code = 'FLOW'),10)$test$, '23514', null, 'manager cannot edit completed scope');
select throws_ok($test$select public.add_work_order_checklist((select id from verify_orders where code = 'FLOW'), 10, 'Inspect guards', true)$test$, '23514', null, 'manager cannot change completed checklist');
select throws_ok($test$select public.transition_work_order((select id from verify_orders where code = 'FLOW'), 10, 'cancelled', 'Late cancellation')$test$, '23514', null, 'manager cannot cancel a completed order');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8100-000000000005';
select throws_ok($test$select public.transition_work_order((select id from verify_orders where code = 'FLOW'), 10, 'in_progress')$test$, '42501', null, 'other technician cannot change the completed order');
reset role;

select * from finish();
rollback;
