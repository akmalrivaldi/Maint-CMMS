"use client";

import Link from "next/link";
import { CalendarDays, ClipboardList, MapPin, Package, Boxes, Gauge, FileChartColumn, Users, Settings } from "lucide-react";
import { usePathname } from "next/navigation";

const routes = [
  { href: "/overview", label: "Overview", Icon: Gauge },
  { href: "/work-orders", label: "Work orders", Icon: ClipboardList },
  { href: "/assets", label: "Assets", Icon: Package },
  { href: "/preventive-maintenance", label: "Preventive maintenance", Icon: CalendarDays, managersOnly: true },
  { href: "/inventory", label: "Inventory", Icon: Boxes },
  { href: "/locations", label: "Locations", Icon: MapPin },
];

export function RegistryNavigation({ canManage }: { canManage: boolean }) {
  const path = usePathname();
  return (
    <nav aria-label="Primary" className="px-3 py-6">
      <p className="mb-2 px-3 text-xs font-semibold text-muted-foreground">Operations</p>
      {routes.filter(route => !route.managersOnly || canManage).map(({ href, label, Icon }) => {
        const current = path === href || path.startsWith(href + "/");
        return <Link key={href} href={href} aria-current={current ? "page" : undefined}
          className={`flex min-h-10 items-center gap-3 rounded-md px-3 font-semibold ${current ? "bg-accent text-accent-foreground" : "hover:bg-muted"}`}>
          <Icon size={16} aria-hidden="true" />{label}
        </Link>;
      })}
      <p className="mb-2 mt-6 px-3 text-xs font-semibold text-muted-foreground">Management</p>
      {[...(canManage ? [{ href: "/reports", label: "Reports", Icon: FileChartColumn }] : []),
        { href: "/team", label: "Team", Icon: Users }, { href: "/settings", label: "Settings", Icon: Settings }]
        .map(({ href, label, Icon }) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
          className="flex min-h-10 items-center gap-3 rounded-md px-3 font-semibold hover:bg-muted aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground">
          <Icon size={16} aria-hidden="true" />{label}
        </Link>)}
    </nav>
  );
}
