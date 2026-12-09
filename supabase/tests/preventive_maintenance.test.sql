begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(43);

create temporary table pm_test_ids (name text primary key, id uuid not null);
grant select, insert on pg_temp.pm_test_ids to authenticated;

insert into auth.users (id) values ('00000000-0000-4000-8500-000000000005'), ('00000000-0000-4000-8500-000000000006'), ('00000000-0000-4000-8500-000000000007');
insert into public.profiles (user_id, display_name) values ('00000000-0000-4000-8500-000000000005', 'Supervisor'), ('00000000-0000-4000-8500-000000000006', 'Technician'), ('00000000-0000-4000-8500-000000000007', 'Foreign technician');
insert into public.workspaces (id, name, timezone)
values ('00000000-0000-4000-8500-000000000001', 'Calendar plant', 'Pacific/Kiritimati'), ('00000000-0000-4000-8500-000000000002', 'Foreign plant', 'Pacific/Kiritimati'),
       ('00000000-0000-4000-8500-000000000003', 'Backlog plant', 'Pacific/Kiritimati'), ('00000000-0000-4000-8500-000000000004', 'Rollback plant', 'Pacific/Kiritimati');
insert into public.memberships (workspace_id, user_id, role) values
  ('00000000-0000-4000-8500-000000000001', '00000000-0000-4000-8500-000000000005', 'supervisor'), ('00000000-0000-4000-8500-000000000001', '00000000-0000-4000-8500-000000000006', 'technician'), ('00000000-0000-4000-8500-000000000002', '00000000-0000-4000-8500-000000000007', 'technician'),
  ('00000000-0000-4000-8500-000000000003', '00000000-0000-4000-8500-000000000005', 'supervisor'), ('00000000-0000-4000-8500-000000000004', '00000000-0000-4000-8500-000000000005', 'supervisor');
insert into public.locations (id, workspace_id, code, name) values
  ('00000000-0000-4000-8500-000000000008', '00000000-0000-4000-8500-000000000001', 'PROD', 'Production'), ('00000000-0000-4000-8500-000000000009', '00000000-0000-4000-8500-000000000002', 'PROD', 'Production'),
  ('00000000-0000-4000-8500-00000000000a', '00000000-0000-4000-8500-000000000003', 'PROD', 'Production'), ('00000000-0000-4000-8500-00000000000b', '00000000-0000-4000-8500-000000000004', 'PROD', 'Production');
insert into public.assets (id, workspace_id, location_id, code, name, criticality, status, archived_at) values
  ('00000000-0000-4000-8500-00000000000c', '00000000-0000-4000-8500-000000000001', '00000000-0000-4000-8500-000000000008', 'PU-1', 'Pump', 'high', 'operational', null),
  ('00000000-0000-4000-8500-000000000010', '00000000-0000-4000-8500-000000000001', '00000000-0000-4000-8500-000000000008', 'PU-2', 'Archived pump', 'high', 'retired', now()),
  ('00000000-0000-4000-8500-00000000000d', '00000000-0000-4000-8500-000000000002', '00000000-0000-4000-8500-000000000009', 'PU-1', 'Pump', 'high', 'operational', null),
  ('00000000-0000-4000-8500-00000000000e', '00000000-0000-4000-8500-000000000003', '00000000-0000-4000-8500-00000000000a', 'PU-1', 'Pump', 'high', 'operational', null),
  ('00000000-0000-4000-8500-00000000000f', '00000000-0000-4000-8500-000000000004', '00000000-0000-4000-8500-00000000000b', 'PU-1', 'Pump', 'high', 'operational', null);
insert into public.pm_plans (id, workspace_id, asset_id, title, interval_days, next_due_at, active, checklist_template) values
  ('00000000-0000-4000-8500-000000000011', '00000000-0000-4000-8500-000000000001', '00000000-0000-4000-8500-00000000000c', 'Paused', 1, (now() at time zone 'Pacific/Kiritimati')::date - 1, false, '[]'),
  ('00000000-0000-4000-8500-000000000012', '00000000-0000-4000-8500-000000000001', '00000000-0000-4000-8500-000000000010', 'Blocked', 1, (now() at time zone 'Pacific/Kiritimati')::date - 1, true, '[]'),
  ('00000000-0000-4000-8500-000000000013', '00000000-0000-4000-8500-000000000003', '00000000-0000-4000-8500-00000000000e', 'Daily', 1, (now() at time zone 'Pacific/Kiritimati')::date - 104, true, '[]'),
  ('00000000-0000-4000-8500-000000000014', '00000000-0000-4000-8500-000000000004', '00000000-0000-4000-8500-00000000000f', 'Valid first', 3650, (now() at time zone 'Pacific/Kiritimati')::date - 2, true, '[{"label":"Valid","required":true}]'),
  ('00000000-0000-4000-8500-000000000015', '00000000-0000-4000-8500-000000000004', '00000000-0000-4000-8500-00000000000f', 'Invalid legacy', 3650, (now() at time zone 'Pacific/Kiritimati')::date - 1, true, '[{"required":true}]');

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8500-000000000005';
select throws_ok($test$select public.save_pm_plan('00000000-0000-4000-8500-000000000001', jsonb_build_object('asset_id','00000000-0000-4000-8500-00000000000d','assignee_id','00000000-0000-4000-8500-000000000006','title','Leap inspection','next_due_at','2024-02-29','active',true,'interval_days',3650,'checklist_template','[{"label":"Inspect seal","required":true},{"label":"Wipe housing","required":false}]'::jsonb))$test$, '23503', null, 'plan rejects an asset from another workspace');
select throws_ok($test$select public.save_pm_plan('00000000-0000-4000-8500-000000000001', jsonb_build_object('asset_id','00000000-0000-4000-8500-00000000000c','assignee_id','00000000-0000-4000-8500-000000000007','title','Leap inspection','next_due_at','2024-02-29','active',true,'interval_days',3650,'checklist_template','[{"label":"Inspect seal","required":true},{"label":"Wipe housing","required":false}]'::jsonb))$test$, '23503', null, 'plan rejects a technician from another workspace');
select throws_ok($test$select public.save_pm_plan('00000000-0000-4000-8500-000000000001', jsonb_build_object('asset_id','00000000-0000-4000-8500-00000000000c','assignee_id','00000000-0000-4000-8500-000000000006','title','Bad template','next_due_at','2024-02-29','active',true,'interval_days',3650,'checklist_template','[{"label":"Bad","required":"true"}]'::jsonb))$test$, '23514', null, 'plan rejects an invalid checklist');
select throws_ok($test$select public.save_pm_plan('00000000-0000-4000-8500-000000000001', jsonb_build_object('asset_id','00000000-0000-4000-8500-00000000000c','assignee_id','00000000-0000-4000-8500-000000000006','title','Leap inspection','next_due_at','2024-02-29','active',true,'interval_days',3650,'checklist_template','[{"label":"Inspect seal","required":true},{"label":"Wipe housing","required":false}]'::jsonb) || '{"interval_days":0}'::jsonb)$test$, '23514', null, 'plan rejects nonpositive recurrence');
select lives_ok($test$insert into pm_test_ids(name,id) values ('leap',public.save_pm_plan('00000000-0000-4000-8500-000000000001', jsonb_build_object('asset_id','00000000-0000-4000-8500-00000000000c','assignee_id','00000000-0000-4000-8500-000000000006','title','Leap inspection','next_due_at','2024-02-29','active',true,'interval_days',3650,'checklist_template','[{"label":"Inspect seal","required":true},{"label":"Wipe housing","required":false}]'::jsonb)))$test$, 'manager saves a valid plan');
select lives_ok($test$insert into pm_test_ids(name,id) values ('first',public.generate_due_pm('00000000-0000-4000-8500-000000000001'))$test$, 'manager generates a due occurrence');
select is((select generated from public.pm_generation_runs where id=(select id from pm_test_ids where name='first')), 1, 'only active eligible plan generated');
select is((select through_date from public.pm_generation_runs where id=(select id from pm_test_ids where name='first')), (now() at time zone 'Pacific/Kiritimati')::date, 'run uses workspace calendar day');
select is((select blocked_plans from public.pm_generation_runs where id=(select id from pm_test_ids where name='first')), 1, 'archived asset plan is reported as blocked');
select is((select next_due_at from public.pm_plans where id=(select id from pm_test_ids where name = 'leap')), date '2024-02-29' + 3650, 'next date advances from leap-day occurrence');
select is((select due_at from public.work_orders where pm_plan_id=(select id from pm_test_ids where name = 'leap')), (date '2024-02-29' + time '23:59') at time zone 'Pacific/Kiritimati', 'generated timestamp uses workspace timezone');
select is((select scheduled_for from public.work_orders where pm_plan_id=(select id from pm_test_ids where name = 'leap')), date '2024-02-29', 'scheduled date is stored unchanged');
select is((select count(*) from public.work_orders where pm_plan_id in ('00000000-0000-4000-8500-000000000011','00000000-0000-4000-8500-000000000012')), 0::bigint, 'inactive and archived asset plans do not generate');
select is((select string_agg(label || ':' || required::text, ',' order by position) from public.checklist_items where work_order_id=(select id from public.work_orders where pm_plan_id=(select id from pm_test_ids where name = 'leap'))), 'Inspect seal:true,Wipe housing:false'::text, 'checklist snapshot preserves required flags and order');
select is((select count(*) from public.work_order_events where order_id=(select id from public.work_orders where pm_plan_id=(select id from pm_test_ids where name = 'leap'))), 2::bigint, 'created and assignment events are recorded');
select throws_ok($test$select public.save_pm_plan('00000000-0000-4000-8500-000000000001', jsonb_build_object('asset_id','00000000-0000-4000-8500-00000000000c','assignee_id','00000000-0000-4000-8500-000000000006','title','Leap inspection','next_due_at','2024-02-29','active',true,'interval_days',3650,'checklist_template','[{"label":"Inspect seal","required":true},{"label":"Wipe housing","required":false}]'::jsonb), (select id from pm_test_ids where name = 'leap'), 0)$test$, '40001', null, 'generation invalidates an older plan edit');
select lives_ok($test$insert into pm_test_ids(name,id) values ('repeat',public.generate_due_pm('00000000-0000-4000-8500-000000000001'))$test$, 'manager can repeat generation');
select is((select generated from public.pm_generation_runs where id=(select id from pm_test_ids where name='repeat')), 0, 'a repeat with no due occurrences creates nothing');
select throws_ok($test$select public.save_pm_plan('00000000-0000-4000-8500-000000000001', jsonb_build_object('asset_id','00000000-0000-4000-8500-000000000010','assignee_id','00000000-0000-4000-8500-000000000006','title','Leap inspection','next_due_at','2024-02-29','active',true,'interval_days',3650,'checklist_template','[{"label":"Inspect seal","required":true},{"label":"Wipe housing","required":false}]'::jsonb), (select id from pm_test_ids where name = 'leap'), 1)$test$, '23514', null, 'changing a historical plan asset is rejected');
select lives_ok($test$select public.save_pm_plan('00000000-0000-4000-8500-000000000001', jsonb_build_object('asset_id','00000000-0000-4000-8500-00000000000c','assignee_id','00000000-0000-4000-8500-000000000006','title','Renamed inspection','next_due_at','2024-02-29','active',true,'interval_days',3650,'checklist_template','[{"label":"New requirement","required":true}]'::jsonb), (select id from pm_test_ids where name = 'leap'), 1)$test$, 'manager may revise the template and schedule');
select lives_ok($test$insert into pm_test_ids(name,id) values ('duplicate',public.generate_due_pm('00000000-0000-4000-8500-000000000001'))$test$, 'generation can advance over a previously scheduled occurrence');
select is((select already_generated from public.pm_generation_runs where id=(select id from pm_test_ids where name='duplicate')), 1, 'unique occurrence is counted as a duplicate');
select is((select generated from public.pm_generation_runs where id=(select id from pm_test_ids where name='duplicate')), 0, 'historical occurrence is never recreated');
select is((select title from public.work_orders where pm_plan_id=(select id from pm_test_ids where name = 'leap')), 'Leap inspection'::text, 'plan edit preserves historical order title');
select is((select string_agg(label, ',' order by position) from public.checklist_items where work_order_id=(select id from public.work_orders where pm_plan_id=(select id from pm_test_ids where name = 'leap'))), 'Inspect seal,Wipe housing'::text, 'plan edit preserves historical checklist');
select lives_ok($test$insert into pm_test_ids(name,id) values ('capped',public.generate_due_pm('00000000-0000-4000-8500-000000000003'))$test$, 'large catch-up runs successfully');
select is((select generated from public.pm_generation_runs where id=(select id from pm_test_ids where name='capped')), 100, 'one run stops at 100 occurrences');
select is((select remaining from public.pm_generation_runs where id=(select id from pm_test_ids where name='capped')), 5::bigint, 'run reports exact backlog remaining');
select is((select next_due_at from public.pm_plans where id='00000000-0000-4000-8500-000000000013'), (now() at time zone 'Pacific/Kiritimati')::date - 4, 'capped plan advances only over examined days');
select lives_ok($test$insert into pm_test_ids(name,id) values ('finish',public.generate_due_pm('00000000-0000-4000-8500-000000000003'))$test$, 'a later run picks up the remaining backlog');
select is((select generated from public.pm_generation_runs where id=(select id from pm_test_ids where name='finish')), 5, 'second run generates the five remaining occurrences');
select is((select remaining from public.pm_generation_runs where id=(select id from pm_test_ids where name='finish')), 0::bigint, 'catch-up reports no remaining occurrences');
select throws_ok($test$select public.generate_due_pm('00000000-0000-4000-8500-000000000004')$test$, '23502', null, 'bad legacy checklist aborts the batch');
select is((select count(*) from public.work_orders where workspace_id='00000000-0000-4000-8500-000000000004'), 0::bigint, 'failed run rolls back generated orders');
select is((select count(*) from public.checklist_items where workspace_id='00000000-0000-4000-8500-000000000004'), 0::bigint, 'failed run rolls back checklist rows');
select is((select count(*) from public.work_order_events where workspace_id='00000000-0000-4000-8500-000000000004'), 0::bigint, 'failed run rolls back audit events');
select is((select next_due_at from public.pm_plans where id='00000000-0000-4000-8500-000000000014'), (now() at time zone 'Pacific/Kiritimati')::date - 2, 'failed run rolls back an earlier plan advancement');
select is((select count(*) from public.pm_generation_runs where workspace_id='00000000-0000-4000-8500-000000000004'), 0::bigint, 'failed run leaves no success record');
select throws_ok($test$select public.generate_due_pm('00000000-0000-4000-8500-000000000002')$test$, '42501', null, 'manager cannot generate for another workspace');
set local request.jwt.claim.sub = '00000000-0000-4000-8500-000000000006';
select throws_ok($test$select public.generate_due_pm('00000000-0000-4000-8500-000000000001')$test$, '42501', null, 'technician cannot generate maintenance');
select throws_ok($test$select public.save_pm_plan('00000000-0000-4000-8500-000000000001', jsonb_build_object('asset_id','00000000-0000-4000-8500-00000000000c','assignee_id','00000000-0000-4000-8500-000000000006','title','Leap inspection','next_due_at','2024-02-29','active',true,'interval_days',3650,'checklist_template','[{"label":"Inspect seal","required":true},{"label":"Wipe housing","required":false}]'::jsonb))$test$, '42501', null, 'technician cannot edit plans');
select is((select count(*) from public.pm_generation_runs), 0::bigint, 'technician cannot read run history');
select is((select count(*) from public.pm_plans where workspace_id='00000000-0000-4000-8500-000000000001'), 0::bigint, 'technician cannot read maintenance plans');
reset role;

select * from finish();
rollback;
