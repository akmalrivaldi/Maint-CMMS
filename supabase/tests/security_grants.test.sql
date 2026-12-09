begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(6);

select is((select count(*) from pg_class as c where c.relnamespace = 'public'::regnamespace
  and c.relkind = 'r' and has_table_privilege('service_role',c.oid,'UPDATE')), 0::bigint,
  'seed role cannot directly modify memberships, balances, or historical records');
select is((select count(*) from pg_class as c where c.relnamespace = 'public'::regnamespace
  and c.relkind = 'r' and (has_table_privilege('service_role',c.oid,'DELETE')
    or has_table_privilege('service_role',c.oid,'TRUNCATE'))), 0::bigint,
  'seed role cannot delete or truncate application records');
select ok(not has_table_privilege('service_role','public.membership_changes','INSERT')
  and not has_table_privilege('service_role','public.pm_generation_runs','INSERT')
  and not has_table_privilege('service_role','public.downtime_coverage','INSERT'),
  'seed role cannot insert operational audit or coverage records');
select ok(has_table_privilege('service_role','public.work_orders','INSERT')
  and has_table_privilege('service_role','public.stock_movements','INSERT'),
  'insert-only demo seeding retains its necessary grants');
select is((select count(*) from pg_proc p where p.pronamespace in ('public'::regnamespace,'private'::regnamespace)
  and has_function_privilege('anon',p.oid,'EXECUTE')), 0::bigint,
  'anonymous role cannot execute application functions');
select is((select count(*) from pg_proc p where p.pronamespace in ('public'::regnamespace,'private'::regnamespace)
  and p.prosecdef and not coalesce(p.proconfig @> array['search_path=""'],false)), 0::bigint,
  'all application security-definer functions pin their search path');

select * from finish();
rollback;
