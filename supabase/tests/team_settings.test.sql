begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(41);

insert into auth.users(id,email,email_confirmed_at) values
  ('00000000-0000-4000-8800-000000000003','admin@m08.example',now()), ('00000000-0000-4000-8800-000000000004','supervisor@m08.example',now()),
  ('00000000-0000-4000-8800-000000000005','technician@m08.example',now()), ('00000000-0000-4000-8800-000000000006','new-user@m08.example',now()),
  ('00000000-0000-4000-8800-000000000007','foreign@m08.example',now()), ('00000000-0000-4000-8800-00000000000b','unconfirmed@m08.example',null);
insert into public.profiles(user_id,display_name) values
  ('00000000-0000-4000-8800-000000000003','Admin'), ('00000000-0000-4000-8800-000000000004','Supervisor'), ('00000000-0000-4000-8800-000000000005','Technician'), ('00000000-0000-4000-8800-000000000007','Foreign admin');
insert into public.workspaces(id,name) values ('00000000-0000-4000-8800-000000000001','Team plant'), ('00000000-0000-4000-8800-000000000002','Foreign plant');
insert into public.memberships(workspace_id,user_id,role) values
  ('00000000-0000-4000-8800-000000000001','00000000-0000-4000-8800-000000000003','admin'), ('00000000-0000-4000-8800-000000000001','00000000-0000-4000-8800-000000000004','supervisor'), ('00000000-0000-4000-8800-000000000001','00000000-0000-4000-8800-000000000005','technician'), ('00000000-0000-4000-8800-000000000002','00000000-0000-4000-8800-000000000007','admin');
insert into public.locations(id, workspace_id, code, name) values ('00000000-0000-4000-8800-000000000008','00000000-0000-4000-8800-000000000001','PROD','Production');
insert into public.assets(id,workspace_id,location_id,name,code,criticality,status) values
  ('00000000-0000-4000-8800-000000000009','00000000-0000-4000-8800-000000000001','00000000-0000-4000-8800-000000000008','Pump','P1','medium','operational');
insert into public.work_orders(id,workspace_id,asset_id,code,title,type,priority,status,assignee_id,created_by) values
  ('00000000-0000-4000-8800-00000000000a','00000000-0000-4000-8800-000000000001','00000000-0000-4000-8800-000000000009','WORK1','Assigned test','corrective','medium','open','00000000-0000-4000-8800-000000000005','00000000-0000-4000-8800-000000000003'),
  (gen_random_uuid(),'00000000-0000-4000-8800-000000000001','00000000-0000-4000-8800-000000000009','WORK2','Finished test','corrective','medium','completed','00000000-0000-4000-8800-000000000005','00000000-0000-4000-8800-000000000003');

reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8800-000000000005';
select is((select count(*) from public.memberships where workspace_id='00000000-0000-4000-8800-000000000001'), 1::bigint, 'technician sees their own membership only');
select is((select total from public.team_workload('00000000-0000-4000-8800-000000000001') where assignee_id='00000000-0000-4000-8800-000000000005'), 1::bigint, 'own workload counts nonterminal assignments');
select throws_ok($test$select public.change_workspace_member('00000000-0000-4000-8800-000000000001','00000000-0000-4000-8800-000000000005','admin',true,0)$test$, '42501', null, 'technician cannot promote self');
select throws_ok($test$update public.memberships set role = 'admin' where user_id='00000000-0000-4000-8800-000000000005'$test$, '42501', null, 'direct escalation fails');
select throws_ok($test$select public.save_workspace_settings('00000000-0000-4000-8800-000000000001','Forbidden','UTC')$test$, '42501', null, 'technician cannot edit workspace');
select throws_ok($test$select public.save_profile_name('00000000-0000-4000-8800-000000000002','Forbidden')$test$, '42501', null, 'profile save requires active workspace membership');
select lives_ok($test$select public.save_profile_name('00000000-0000-4000-8800-000000000001','Technician renamed')$test$, 'member may edit own profile');
select is((select display_name from public.profiles where user_id='00000000-0000-4000-8800-000000000005'), 'Technician renamed'::text, 'profile name persists');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8800-000000000004';
select is((select count(*) from public.memberships where workspace_id='00000000-0000-4000-8800-000000000001'), 3::bigint, 'supervisor sees team');
select throws_ok($test$select public.change_workspace_member('00000000-0000-4000-8800-000000000001','00000000-0000-4000-8800-000000000005','admin',true,0)$test$, '42501', null, 'supervisor cannot promote other members');
select throws_ok($test$select public.add_existing_workspace_member('00000000-0000-4000-8800-000000000001','new-user@m08.example', 'New member', 'technician')$test$, '42501', null, 'supervisor cannot add existing accounts');
select throws_ok($test$select public.save_workspace_settings('00000000-0000-4000-8800-000000000001','Forbidden','UTC')$test$, '42501', null, 'supervisor cannot edit workspace');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8800-000000000003';
select throws_ok($test$select public.change_workspace_member('00000000-0000-4000-8800-000000000001','00000000-0000-4000-8800-000000000003','technician',true,0)$test$, '23514', null, 'last admin cannot be demoted');
select throws_ok($test$select public.change_workspace_member('00000000-0000-4000-8800-000000000001','00000000-0000-4000-8800-000000000003','admin',false,0)$test$, '23514', null, 'last admin cannot be deactivated');
select throws_ok($test$select public.change_workspace_member('00000000-0000-4000-8800-000000000001','00000000-0000-4000-8800-000000000007','technician',false,0)$test$, '42501', null, 'foreign user membership cannot be edited');
select throws_ok($test$select public.change_workspace_member('00000000-0000-4000-8800-000000000002','00000000-0000-4000-8800-000000000007','technician',false,0)$test$, '42501', null, 'admin cannot administer another workspace');
select throws_ok($test$select public.add_existing_workspace_member('00000000-0000-4000-8800-000000000001','unknown@m08.example', 'Unknown', 'technician')$test$, '23514', null, 'add refuses unknown account');
select throws_ok($test$select public.add_existing_workspace_member('00000000-0000-4000-8800-000000000001','unconfirmed@m08.example', 'Unconfirmed', 'technician')$test$, '23514', null, 'add refuses unconfirmed account');
select throws_ok($test$select public.add_existing_workspace_member('00000000-0000-4000-8800-000000000001','new-user@m08.example', '', 'technician')$test$, '23514', null, 'a new profile requires a display name');
select lives_ok($test$select public.add_existing_workspace_member('00000000-0000-4000-8800-000000000001','NEW-USER@m08.example', 'New member', 'technician')$test$, 'admin adds existing confirmed account');
select is((select role from public.memberships where user_id='00000000-0000-4000-8800-000000000006' and workspace_id='00000000-0000-4000-8800-000000000001'), 'technician'::public.workspace_role, 'added role persists');
select throws_ok($test$select public.add_existing_workspace_member('00000000-0000-4000-8800-000000000001','new-user@m08.example', 'Changed', 'technician')$test$, '23505', null, 'duplicate account is rejected');
select lives_ok($test$select public.change_workspace_member('00000000-0000-4000-8800-000000000001','00000000-0000-4000-8800-000000000006','supervisor',true,0)$test$, 'admin promotes an active technician');
select throws_ok($test$select public.change_workspace_member('00000000-0000-4000-8800-000000000001','00000000-0000-4000-8800-000000000006','admin',true,0)$test$, '40001', null, 'stale role update is rejected');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8800-000000000006';
select is((select count(*) from public.memberships where workspace_id='00000000-0000-4000-8800-000000000001'), 4::bigint, 'promotion takes effect in RLS without a new JWT');
select is((select count(*) from public.membership_changes where workspace_id='00000000-0000-4000-8800-000000000001'), 0::bigint, 'supervisor cannot read admin audit');
select throws_ok($test$select public.change_workspace_member('00000000-0000-4000-8800-000000000001','00000000-0000-4000-8800-000000000006','admin',true,1)$test$, '42501', null, 'promoted supervisor still cannot self-escalate');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8800-000000000003';
select lives_ok($test$select public.change_workspace_member('00000000-0000-4000-8800-000000000001','00000000-0000-4000-8800-000000000005','technician',false,0)$test$, 'admin deactivates technician');
select is((select assignee_id from public.work_orders where id='00000000-0000-4000-8800-00000000000a'), '00000000-0000-4000-8800-000000000005'::uuid, 'deactivation preserves historical assignment');
select is((select count(*) from public.membership_changes where workspace_id='00000000-0000-4000-8800-000000000001'), 3::bigint, 'membership audit records add, change and deactivation');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8800-000000000005';
select is((select count(*) from public.workspaces where id='00000000-0000-4000-8800-000000000001'), 0::bigint, 'deactivated member loses workspace immediately');
select is((select count(*) from public.work_orders where id='00000000-0000-4000-8800-00000000000a'), 0::bigint, 'deactivated member loses assigned order visibility');
select throws_ok($test$select public.save_profile_name('00000000-0000-4000-8800-000000000001','Blocked')$test$, '42501', null, 'inactive member cannot change profile in workspace');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8800-000000000003';
select lives_ok($test$select public.change_workspace_member('00000000-0000-4000-8800-000000000001','00000000-0000-4000-8800-000000000005','technician',true,1)$test$, 'admin reactivates member');
select throws_ok($test$select public.save_workspace_settings('00000000-0000-4000-8800-000000000001','Test','Invalid/GMT')$test$, '23514', null, 'workspace rejects invalid timezone');
select lives_ok($test$select public.save_workspace_settings('00000000-0000-4000-8800-000000000001','Renamed plant','America/New_York')$test$, 'admin updates name and timezone');
select is((select name from public.workspaces where id='00000000-0000-4000-8800-000000000001'), 'Renamed plant'::text, 'workspace name persists');
select is((select public.workspace_local_time('00000000-0000-4000-8800-000000000001','2026-11-28 09:30')), '2026-11-28 14:30:00Z'::timestamptz, 'workspace timezone converts due time to UTC');
select throws_ok($test$select public.workspace_local_time('00000000-0000-4000-8800-000000000001','2025-03-09 02:30')$test$, '23514', null, 'nonexistent local time is rejected');
select throws_ok($test$select public.workspace_local_time('00000000-0000-4000-8800-000000000002','2026-11-28 09:30')$test$, '42501', null, 'foreign timezone is unavailable');
reset role;
set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8800-000000000005';
select is((select count(*) from public.work_orders where id='00000000-0000-4000-8800-00000000000a'), 1::bigint, 'reactivation restores assigned order access');
reset role;

select * from finish();
rollback;
