begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(48);
create temporary table inventory_test_ids (name text primary key, id uuid not null);
grant select, insert on pg_temp.inventory_test_ids to authenticated;

insert into auth.users (id) values ('00000000-0000-4000-8600-000000000003'), ('00000000-0000-4000-8600-000000000004'), ('00000000-0000-4000-8600-000000000005'), ('00000000-0000-4000-8600-000000000006');
insert into public.profiles (user_id, display_name) values ('00000000-0000-4000-8600-000000000003', 'Supervisor'), ('00000000-0000-4000-8600-000000000004', 'Technician'),
  ('00000000-0000-4000-8600-000000000005', 'Other technician'), ('00000000-0000-4000-8600-000000000006', 'Foreign supervisor');
insert into public.workspaces (id, name) values ('00000000-0000-4000-8600-000000000001', 'Inventory plant'), ('00000000-0000-4000-8600-000000000002', 'Other plant');
insert into public.memberships (workspace_id, user_id, role) values
  ('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-000000000003', 'supervisor'), ('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-000000000004', 'technician'), ('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-000000000005', 'technician'), ('00000000-0000-4000-8600-000000000002', '00000000-0000-4000-8600-000000000006', 'supervisor');
insert into public.locations (id, workspace_id, code, name) values
  ('00000000-0000-4000-8600-000000000007', '00000000-0000-4000-8600-000000000001', 'PROD', 'Production'), ('00000000-0000-4000-8600-000000000008', '00000000-0000-4000-8600-000000000002', 'PROD', 'Production');
insert into public.assets (id, workspace_id, location_id, code, name, criticality, status) values
  ('00000000-0000-4000-8600-000000000009', '00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-000000000007', 'A1', 'Pump', 'high', 'operational'),
  ('00000000-0000-4000-8600-00000000000a', '00000000-0000-4000-8600-000000000002', '00000000-0000-4000-8600-000000000008', 'A1', 'Pump', 'high', 'operational');
insert into public.work_orders (id, workspace_id, asset_id, code, title, type, priority, status, assignee_id, created_by) values
  ('00000000-0000-4000-8600-00000000000b', '00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-000000000009', 'W1', 'Active order', 'corrective', 'high', 'in_progress', '00000000-0000-4000-8600-000000000004', '00000000-0000-4000-8600-000000000003'),
  ('00000000-0000-4000-8600-00000000000c', '00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-000000000009', 'W2', 'Other order', 'corrective', 'high', 'in_progress', '00000000-0000-4000-8600-000000000005', '00000000-0000-4000-8600-000000000003'),
  ('00000000-0000-4000-8600-00000000000d', '00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-000000000009', 'W3', 'Completed order', 'corrective', 'high', 'completed', '00000000-0000-4000-8600-000000000004', '00000000-0000-4000-8600-000000000003'),
  ('00000000-0000-4000-8600-00000000000e', '00000000-0000-4000-8600-000000000002', '00000000-0000-4000-8600-00000000000a', 'W1', 'Foreign order', 'corrective', 'high', 'in_progress', null, '00000000-0000-4000-8600-000000000006');
insert into public.parts (id, workspace_id, code, name, unit, reorder_point) values
  ('00000000-0000-4000-8600-00000000000f', '00000000-0000-4000-8600-000000000001', 'P1', 'Stock', 'litre', 0.3), ('00000000-0000-4000-8600-000000000010', '00000000-0000-4000-8600-000000000002', 'P1', 'Foreign stock', 'litre', 1);

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8600-000000000003';
select lives_ok($test$select public.save_inventory_part('00000000-0000-4000-8600-000000000001', jsonb_build_object('code','NEW','name','Test part','unit','litre','reorder_point','1.25'))$test$, 'manager can create a part');
select is((select on_hand from public.parts where workspace_id='00000000-0000-4000-8600-000000000001' and code='NEW'), 0::numeric, 'parts start with zero stock');
select throws_ok($test$select public.save_inventory_part('00000000-0000-4000-8600-000000000001', jsonb_build_object('code','NEW','name','Test part','unit','litre','reorder_point','-1'))$test$, '23514', null, 'negative reorder point is rejected');
select throws_ok($test$select public.save_inventory_part('00000000-0000-4000-8600-000000000001', jsonb_build_object('code','FOREIGN','name','Test part','unit','litre','reorder_point','0'), '00000000-0000-4000-8600-000000000010')$test$, '42501', null, 'manager cannot edit foreign part');
select is((select count(*) from public.parts where id='00000000-0000-4000-8600-000000000010'), 0::bigint, 'manager cannot read foreign part');
select throws_ok($test$select public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-000000000010', 'receive', '2', 'Inventory check', '00000000-0000-4000-8600-000000000029')$test$, '23503', null, 'foreign part cannot receive stock');
select throws_ok($test$select public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-00000000000f', 'issue', '1', 'Inventory check', '00000000-0000-4000-8600-00000000002a', '00000000-0000-4000-8600-00000000000e')$test$, '42501', null, 'foreign order cannot receive a linked issue');
select throws_ok($test$select public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-00000000000f', 'receive', '-1', 'Inventory check', '00000000-0000-4000-8600-00000000002b')$test$, '23514', null, 'negative receipt is rejected');
select throws_ok($test$select public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-00000000000f', 'adjust', '0.00', 'Inventory check', '00000000-0000-4000-8600-00000000002c')$test$, '23514', null, 'zero adjustment is rejected');
select throws_ok($test$select public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-00000000000f', 'adjust', '1', ' ', '00000000-0000-4000-8600-00000000002d')$test$, '23514', null, 'a reason is required');
select lives_ok($test$select public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-00000000000f', 'receive', '0.1', 'Inventory check', '00000000-0000-4000-8600-00000000002e')$test$, 'manager records a fractional receipt');
select lives_ok($test$select public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-00000000000f', 'receive', '0.2', 'Inventory check', '00000000-0000-4000-8600-00000000002f')$test$, 'manager records a second fractional receipt');
select is((select on_hand from public.parts where id='00000000-0000-4000-8600-00000000000f'), 0.3::numeric, 'decimal balances are exact');
select is((select low_stock from public.parts where id='00000000-0000-4000-8600-00000000000f'), true, 'equal reorder balance is low');
select lives_ok($test$select public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-00000000000f', 'adjust', '1.2', 'Inventory check', '00000000-0000-4000-8600-000000000030')$test$, 'manager records a positive adjustment');
select is((select on_hand from public.parts where id='00000000-0000-4000-8600-00000000000f'), 1.5::numeric, 'positive adjustment updates balance');
select throws_ok($test$select public.save_inventory_part('00000000-0000-4000-8600-000000000001', jsonb_build_object('code','P1','name','Test part','unit','each','reorder_point','0.3'), '00000000-0000-4000-8600-00000000000f')$test$, '23514', null, 'unit cannot change after ledger activity');
select lives_ok($test$select public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-00000000000f', 'issue', '0.25', 'Inventory check', '00000000-0000-4000-8600-000000000031')$test$, 'manager can issue stock without a work order');
select is((select on_hand from public.parts where id='00000000-0000-4000-8600-00000000000f'), 1.25::numeric, 'standalone issue reduces stock');
select throws_ok($test$select public.archive_inventory_part('00000000-0000-4000-8600-000000000001','00000000-0000-4000-8600-00000000000f')$test$, '23514', null, 'part with stock cannot be archived');
select throws_ok($test$select public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-00000000000f', 'issue', '0.2', 'Inventory check', '00000000-0000-4000-8600-000000000032', '00000000-0000-4000-8600-00000000000d')$test$, '23514', null, 'manager cannot issue against a completed order');
set local request.jwt.claim.sub = '00000000-0000-4000-8600-000000000004';
select throws_ok($test$select public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-00000000000f', 'issue', '0.2', 'Inventory check', '00000000-0000-4000-8600-000000000033')$test$, '42501', null, 'technician cannot issue without a work order');
select throws_ok($test$select public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-00000000000f', 'receive', '0.2', 'Inventory check', '00000000-0000-4000-8600-000000000034')$test$, '42501', null, 'technician cannot receive stock');
select throws_ok($test$select public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-00000000000f', 'adjust', '-0.2', 'Inventory check', '00000000-0000-4000-8600-000000000035', '00000000-0000-4000-8600-00000000000b')$test$, '42501', null, 'technician cannot adjust stock');
select throws_ok($test$select public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-00000000000f', 'issue', '0.2', 'Inventory check', '00000000-0000-4000-8600-000000000036', '00000000-0000-4000-8600-00000000000c')$test$, '42501', null, 'technician cannot issue against another technician order');
select throws_ok($test$select public.save_inventory_part('00000000-0000-4000-8600-000000000001', jsonb_build_object('code','NEW2','name','Test part','unit','litre','reorder_point','0'))$test$, '42501', null, 'technician cannot create parts');
select lives_ok($test$insert into inventory_test_ids(name,id) values ('issue',public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-00000000000f', 'issue', '0.8', 'Inventory check', '00000000-0000-4000-8600-000000000037', '00000000-0000-4000-8600-00000000000b'))$test$, 'assigned technician consumes stock');
select is((select on_hand from public.parts where id='00000000-0000-4000-8600-00000000000f'), 0.45::numeric, 'consumption updates the shared stock balance');
select is((select count(*) from public.stock_movements), 1::bigint, 'technician sees only usage on their accessible order');
select is((select balance_after from public.stock_movements where id=(select id from inventory_test_ids where name='issue')), 0.45::numeric, 'ledger records resulting balance');
select is((select public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-00000000000f', 'issue', '0.80', 'Inventory check', '00000000-0000-4000-8600-000000000037', '00000000-0000-4000-8600-00000000000b')), (select id from inventory_test_ids where name='issue'), 'exact retry returns original movement despite decimal formatting');
select throws_ok($test$select public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-00000000000f', 'issue', '0.7', 'Inventory check', '00000000-0000-4000-8600-000000000037', '00000000-0000-4000-8600-00000000000b')$test$, '23505', null, 'same request key with changed payload is rejected');
select throws_ok($test$select public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-00000000000f', 'issue', '0.50', 'Inventory check', '00000000-0000-4000-8600-000000000038', '00000000-0000-4000-8600-00000000000b')$test$, '23514', null, 'insufficient stock prevents issue');
select is((select on_hand from public.parts where id='00000000-0000-4000-8600-00000000000f'), 0.45::numeric, 'failed issue leaves balance unchanged');
select is((select revision from public.work_orders where id='00000000-0000-4000-8600-00000000000b'), 1, 'only committed consumption changes the order revision');
select is((select count(*) from public.work_order_events where order_id='00000000-0000-4000-8600-00000000000b' and event_type='stock_issue'), 1::bigint, 'consumption records one work order audit event');
select throws_ok($test$update public.stock_movements set reason='tampered'$test$, '42501', null, 'direct ledger edits are denied');
select throws_ok($test$update public.parts set on_hand=500$test$, '42501', null, 'direct balance edits are denied');
select lives_ok($test$select public.transition_work_order('00000000-0000-4000-8600-00000000000b',1,'review')$test$, 'technician can submit order after consumption');
set local request.jwt.claim.sub = '00000000-0000-4000-8600-000000000003';
select lives_ok($test$select public.transition_work_order('00000000-0000-4000-8600-00000000000b',2,'completed')$test$, 'manager approves order with recorded consumption');
set local request.jwt.claim.sub = '00000000-0000-4000-8600-000000000004';
select is((select public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-00000000000f', 'issue', '0.8', 'Inventory check', '00000000-0000-4000-8600-000000000037', '00000000-0000-4000-8600-00000000000b')), (select id from inventory_test_ids where name='issue'), 'replay after closure does not alter historical usage');
select throws_ok($test$select public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-00000000000f', 'issue', '0.1', 'Inventory check', '00000000-0000-4000-8600-000000000039', '00000000-0000-4000-8600-00000000000b')$test$, '23514', null, 'new consumption on a completed order is denied');
set local request.jwt.claim.sub = '00000000-0000-4000-8600-000000000003';
select lives_ok($test$select public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-00000000000f', 'adjust', '-0.45', 'Inventory check', '00000000-0000-4000-8600-00000000003a')$test$, 'manager can apply a negative adjustment');
select is((select on_hand from public.parts where id='00000000-0000-4000-8600-00000000000f'), 0::numeric, 'stock can reach zero but not below');
select lives_ok($test$select public.archive_inventory_part('00000000-0000-4000-8600-000000000001','00000000-0000-4000-8600-00000000000f')$test$, 'manager can archive zero-stock part');
select throws_ok($test$select public.record_stock_movement('00000000-0000-4000-8600-000000000001', '00000000-0000-4000-8600-00000000000f', 'receive', '0.2', 'Inventory check', '00000000-0000-4000-8600-00000000003b')$test$, '23503', null, 'archived part cannot receive stock');
select is((select count(*) from public.stock_movements where work_order_id='00000000-0000-4000-8600-00000000000b'), 1::bigint, 'archiving preserves historical usage');
reset role;
select throws_ok($test$delete from public.stock_movements where work_order_id='00000000-0000-4000-8600-00000000000b'$test$, '42501', null, 'ledger trigger prevents privileged deletion');

select * from finish();
rollback;
