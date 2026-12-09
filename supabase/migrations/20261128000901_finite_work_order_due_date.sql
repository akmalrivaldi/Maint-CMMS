alter table public.work_orders
  add constraint work_orders_finite_due_at
  check (due_at is null or isfinite(due_at));
