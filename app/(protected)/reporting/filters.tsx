import Link from "next/link";
import { secondaryLink } from "../registry-classes";
import type { ReportFilters } from "./metrics";

const input = "mt-1 block min-h-9 w-full min-w-0 rounded-md border border-input bg-card px-2 text-sm font-normal";

export function PeriodFilters({ route, filters, assets, locations }: {
  route: string;
  filters?: ReportFilters;
  assets?: { id: string; name: string; code: string }[];
  locations?: { id: string; name: string; code: string }[];
}) {
  return <form action={route} method="get" className="mb-6 flex flex-wrap items-end gap-3">
    <label className="text-xs font-semibold">From
      <input name="from" type="date" required defaultValue={filters?.from} className={input} />
    </label>
    <label className="text-xs font-semibold">Through
      <input name="to" type="date" required defaultValue={filters?.to} className={input} />
    </label>
    {assets && <div className="max-w-full sm:max-w-52">
      <label htmlFor="report-asset" className="text-xs font-semibold">Asset</label>
      <select id="report-asset" name="asset" className={input} defaultValue={filters?.asset ?? ""}>
        <option value="">All assets</option>
        {assets.map(asset => <option key={asset.id} value={asset.id}>{asset.name} ({asset.code})</option>)}
      </select>
    </div>}
    {locations && <div className="max-w-full sm:max-w-52">
      <label htmlFor="report-location" className="text-xs font-semibold">Location</label>
      <select id="report-location" name="location" className={input} defaultValue={filters?.location ?? ""}>
        <option value="">All locations</option>
        {locations.map(location => <option key={location.id} value={location.id}>{location.name} ({location.code})</option>)}
      </select>
    </div>}
    <button className={`${secondaryLink} cursor-pointer`}>Apply filters</button>
    <Link href={route} className="self-end py-2 underline">Reset</Link>
  </form>;
}
