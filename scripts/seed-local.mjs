import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const api = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321");
const serviceKey = process.env.SUPABASE_LOCAL_SERVICE_KEY;
if (!["http://127.0.0.1:54321", "http://localhost:54321", "http://[::1]:54321"].includes(api.origin)
    || api.href !== api.origin + "/" || !serviceKey) {
  throw new Error("Set the local Supabase URL on port 54321 and SUPABASE_LOCAL_SERVICE_KEY.");
}

const reference = process.env.MAINT_SEED_DATE ?? "2026-11-27";
const referenceTime = Date.parse(reference + "T00:00:00+07:00");
if (!/^\d{4}-\d{2}-\d{2}$/.test(reference) || !Number.isFinite(referenceTime)
    || new Date(referenceTime + 25_200_000).toISOString().slice(0, 10) !== reference) {
  throw new Error("MAINT_SEED_DATE must be an ISO calendar date.");
}

const supabase = createClient(api.origin, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: (url, init) => fetch(url, { ...init, redirect: "error" }) },
});

function id(kind, index = 0) {
  const hex = createHash("sha256").update(`maint-local-${kind}-${index}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const workspaceId = id("workspace");

function instant(days, hours = 0) {
  return new Date(referenceTime + (days * 24 + hours) * 3_600_000).toISOString();
}

function date(days) {
  return instant(days, 7).slice(0, 10);
}

function records(kind, count, fields) {
  return Array.from({ length: count }, (_, index) => ({
    id: id(kind, index), workspace_id: workspaceId, ...fields(index),
  }));
}

async function insert(table, rows, onConflict = "id") {
  const { error } = await supabase.from(table).upsert(rows, { onConflict, ignoreDuplicates: true });
  if (error) throw new Error(`Could not seed ${table}: ${error.message}`);
}

const accounts = [
  { role: "admin", name: "Sari Wijaya" },
  { role: "supervisor", name: "Bima Pradana" },
  { role: "technician", name: "Maya Santoso" },
];

const knownUsers = new Map();
for (let page = 1; ; page++) {
  const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 100 });
  if (error) throw new Error(`Could not list local accounts: ${error.message}`);
  for (const user of data.users) knownUsers.set(user.email, user.id);
  if (data.users.length < 100) break;
}

for (const account of accounts) {
  const email = `${account.role}@maint.example`;
  account.userId = knownUsers.get(email);
  if (!account.userId) {
    const { data, error } = await supabase.auth.admin.createUser({
      email, password: "Maint-local-demo-2026!", email_confirm: true,
    });
    if (error) throw new Error(`Could not create local ${account.role}: ${error.message}`);
    account.userId = data.user.id;
  }
}

const [, supervisor, technician] = accounts;
await insert("workspaces", [{ id: workspaceId, name: "Meridian Works Demo" }]);
await insert("profiles", accounts.map(({ userId, name }) => ({ user_id: userId, display_name: name })), "user_id");
await insert("memberships", accounts.map(({ userId, role }) => ({
  user_id: userId, workspace_id: workspaceId, role,
})), "workspace_id,user_id");

const locationNames = ["Production", "Utilities", "Warehouse"];
await insert("locations", records("location", locationNames.length, (index) => ({
  code: ["PROD", "UTIL", "WH"][index],
  name: locationNames[index],
})));

const equipment = [
  ["Belt conveyor", "CV", 0, "high"],
  ["Packaging machine", "PK", 0, "high"],
  ["Air compressor", "AC", 1, "high"],
  ["Cooling pump", "PU", 1, "medium"],
  ["Dock leveller", "DL", 2, "medium"],
  ["Case sealer", "CS", 2, "low"],
];
const assets = records("asset", 20, (index) => {
  const [name, prefix, location, criticality] = equipment[index % equipment.length];
  const suffix = String(1 + Math.floor(index / equipment.length)).padStart(2, "0");
  return {
    code: `${prefix}-${suffix}`, name: `${name} ${suffix}`, criticality,
    location_id: id("location", location),
    status: index === 3 ? "down" : "operational",
    commissioned_at: date(-730 + index * 19),
  };
});
await insert("assets", assets);

const checklist = [
  { label: "Isolate equipment and check guards", required: true },
  { label: "Record condition after the functional check", required: true },
];
const plans = records("plan", 8, (index) => ({
  asset_id: assets[index].id, title: `Inspect ${assets[index].name.toLowerCase()}`,
  interval_days: index % 2 === 0 ? 14 : 30, next_due_at: date(index - 2),
  checklist_template: checklist, assignee_id: technician.userId,
}));
await insert("pm_plans", plans);

const statuses = ["open", "in_progress", "on_hold", "review", "completed", "cancelled"];
const priorities = ["low", "medium", "high", "urgent"];
const orders = records("order", 40, (index) => {
  const plan = plans[index];
  const asset = assets[index % assets.length];
  const status = statuses[index % statuses.length];
  const due = plan ? index - 2 - plan.interval_days : index - 30;
  const started = !["open", "cancelled"].includes(status);
  return {
    code: `WO-${1001 + index}`,
    title: plan?.title ?? `${index % 4 === 0 ? "Inspect" : "Restore"} ${asset.name.toLowerCase()}`,
    asset_id: asset.id, assignee_id: index % 6 === 0 ? null : technician.userId,
    type: plan ? "preventive" : index % 4 === 0 ? "inspection" : "corrective",
    priority: priorities[index % priorities.length], status, due_at: instant(due, 16),
    started_at: started ? instant(due - 2, 8) : null,
    submitted_at: ["review", "completed"].includes(status) ? instant(due - 1, 14) : null,
    completed_at: status === "completed" ? instant(due - 1, 16) : null,
    pm_plan_id: plan?.id ?? null, scheduled_for: plan ? date(due) : null,
    created_by: supervisor.userId, created_at: instant(due - 4, 8),
  };
});
await insert("work_orders", orders);

await insert("checklist_items", orders.flatMap((order, index) => checklist.map((item, position) => ({
  ...item, id: id("checklist", index * checklist.length + position), workspace_id: workspaceId,
  position, work_order_id: order.id,
  done_at: order.submitted_at, done_by: order.submitted_at ? technician.userId : null,
}))));

const transitions = {
  open: [],
  in_progress: ["in_progress"],
  on_hold: ["in_progress", "on_hold"],
  review: ["in_progress", "review"],
  completed: ["in_progress", "review", "completed"],
  cancelled: ["cancelled"],
};
await insert("work_order_events", orders.flatMap((order, index) => {
  const sequence = ["open", ...transitions[order.status]];
  return sequence.map((status, position) => ({
    id: id("event", index * 4 + position), workspace_id: workspaceId, order_id: order.id,
    actor_id: ["open", "completed", "cancelled"].includes(status) ? supervisor.userId : technician.userId,
    event_type: position === 0 ? "created" : "status_changed",
    from_status: sequence[position - 1] ?? null, to_status: status,
    note: status === "cancelled" ? "Duplicate maintenance request" : null,
    created_at: position === 0 ? order.created_at
      : status === "review" ? order.submitted_at
      : status === "completed" ? order.completed_at
      : status === "cancelled" ? order.due_at : order.started_at,
  }));
}));

const partNames = [
  "Drive belt", "Shaft seal", "Bearing", "Air filter", "Hydraulic hose",
  "Coupling insert", "Limit switch", "O-ring kit", "Pressure gauge", "Relay",
  "Grease cartridge", "Gasket set", "Roller", "Solenoid valve", "Fastener kit",
];
const issuedOrders = orders.filter((order) => order.completed_at && order.type === "corrective");
const parts = records("part", partNames.length, (index) => ({
  code: `PT-${String(index + 1).padStart(3, "0")}`, name: partNames[index],
  unit: "each", on_hand: index % 4 === 0 ? 2 : index + 5, reorder_point: 4,
}));
await insert("parts", parts);
await insert("stock_movements", parts.flatMap((part, index) => {
  const order = issuedOrders[index];
  const receipt = {
    id: id("receipt", index), workspace_id: workspaceId, part_id: part.id,
    idempotency_key: id("receipt-key", index), delta: part.on_hand + (order ? 1 : 0),
    reason: "Opening stock", actor_id: supervisor.userId, created_at: instant(-60, 8),
  };
  if (!order) return [receipt];
  return [receipt, {
    id: id("issue", index), workspace_id: workspaceId, part_id: part.id,
    work_order_id: order.id, idempotency_key: id("issue-key", index), delta: -1,
    reason: "Used during repair", actor_id: technician.userId, created_at: order.started_at,
  }];
}));
await insert("downtime_events", issuedOrders.map((order, index) => ({
  id: id("downtime", index), workspace_id: workspaceId, asset_id: order.asset_id,
  work_order_id: order.id, started_at: order.started_at, ended_at: order.completed_at,
  reason: "Equipment stopped for corrective maintenance",
})));

console.log("Seeded Meridian Works Demo with three local accounts, 20 assets, 40 orders, 8 plans, and 15 parts.");

