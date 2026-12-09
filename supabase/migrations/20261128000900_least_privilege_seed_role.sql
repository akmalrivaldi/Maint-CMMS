-- The local seed inserts missing rows with ON CONFLICT DO NOTHING.
-- Application mutations run through authenticated, role-checked functions.
revoke update, delete, truncate on table
  public.workspaces, public.profiles, public.memberships, public.locations,
  public.assets, public.pm_plans, public.work_orders, public.checklist_items,
  public.work_order_events, public.parts, public.stock_movements, public.downtime_events,
  public.pm_generation_runs, public.downtime_coverage, public.membership_changes
from service_role;

revoke insert on table public.pm_generation_runs, public.downtime_coverage,
  public.membership_changes from service_role;
