# MAINT

MAINT is a maintenance operations portfolio app for a fictional manufacturing plant. The authenticated application opens Overview. Managers can open Reports to filter period metrics and export CSV. Use Locations to manage the workspace hierarchy or open an asset to see its details and maintenance history.

## Local setup

1. Install Node.js 22 LTS or later, npm, a running Docker-compatible engine, and the Supabase CLI. Run `npm ci` in the project directory.
2. Run `supabase start`. On a fresh local stack this applies the migrations. For subsequent migrations, run `supabase migration up --local`.
3. Copy `.env.example` to `.env.local`. Set the local URL and publishable key (or legacy anon key) shown by `supabase status`. Set `SUPABASE_LOCAL_SERVICE_KEY` to the local secret or legacy service-role key for the seeder.
4. Run `npm run seed:local`, then `npm run dev`. Open [localhost:3000](http://localhost:3000).

The seeder only targets loopback on port 54321. It uses stable record IDs, so it can be rerun after a partial failure. Set `MAINT_SEED_DATE` to an ISO calendar date before the first run to change the reference snapshot. The default is `2026-11-27`. Existing rows keep their original dates on reruns.

| Local account | Role |
| --- | --- |
| `admin@maint.example` | Admin |
| `supervisor@maint.example` | Supervisor |
| `technician@maint.example` | Technician |

The isolated local accounts share the password `Maint-local-demo-2026!`.

## Access model

The app verifies the Supabase user and looks up an active membership on the server. When a user belongs to several workspaces, the earliest active membership is selected, with workspace ID as a tie-breaker. Database RLS evaluates membership and role per row. Technicians see only their assigned orders and related records. Admins and supervisors can manage assets and locations. Technicians have read-only access to the registry. Archived records retain their history. Move or archive active child locations and assets before archiving their parent location.

## Checks

| Command | Purpose |
| --- | --- |
| `npm run lint` | Run ESLint. |
| `npm run typecheck` | Generate routes and check TypeScript. |
| `npm test` | Run registry validation tests. |
| `npm run build` | Build the production app. |
| `npm start` | Serve the production build locally. |
| `supabase test db` | Run the pgTAP constraint, workspace isolation, and role checks on the running local stack. |

After schema changes, regenerate the public types with `supabase gen types typescript --local --schema public` and save the output to `lib/supabase/database.types.ts` as UTF-8. For a live Auth smoke check, visit `/assets` while signed out, try an invalid password and then each local account, reload the register to verify session persistence, and sign out to confirm the route is protected again.

## Hosted environment

Use the hosted project URL and publishable key for `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Provision users, profiles and workspace memberships through authorized administration after applying migrations. Configure the project's Auth site URL and disable public signup for the private demo. Keep privileged keys out of the app environment and use the local seeder only with the isolated stack. [Supabase local development](https://supabase.com/docs/guides/local-development) · [Supabase SSR Auth](https://supabase.com/docs/guides/auth/server-side/creating-a-client)

See the [roadmap](docs/ROADMAP.md) and [current status](docs/STATUS.md) for milestone scope and verification.

### Hosted M02 verification

The CLI linked to the hosted project configured in `.env.local`. The read-only preflight found zero public tables and zero Auth users. The migration dry run listed only `20261127000100_foundation.sql` and `20261127000200_access.sql`, and both versions are in the hosted migration history.

Meridian Works Demo has three confirmed Auth users with active admin, supervisor, and technician memberships, 20 assets, 40 work orders, 8 PM plans, and 15 parts. The hosted fixture accounts use separate random passwords stored in the ignored local file `.env.m02-hosted.local`. Their addresses use the format `<role>@m02.maint.example`. `npm run seed:local` remains restricted to loopback.

Chrome verified sign-in for each role, session persistence after reload and in a second tab, sign-out, and signed-out redirects from `/work-orders`. It also verified that the login page rejected a wrong password. Authenticated API checks confirmed that technicians could read only their 33 assigned orders, while admins and supervisors could read all 40. All 27 hosted PostgreSQL assertions passed, including cross-workspace and role restrictions. The SQL test transaction was rolled back.
