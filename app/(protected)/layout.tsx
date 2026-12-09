import Link from "next/link";
import { Bell, Wrench } from "lucide-react";
import { RegistryNavigation } from "./registry-navigation";
import { ProfileMenu } from "./profile-menu";
import { requireWorkspace } from "@/lib/supabase/access";
import { MobileNavigation } from "./mobile-navigation";

export default async function ProtectedLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const workspace = await requireWorkspace();

  return (
    <>
      <a href="#main" className="sr-only z-50 rounded-md bg-card px-4 py-2 focus:not-sr-only focus:absolute focus:top-2 focus:left-2">
        Skip to content
      </a>
      <div className="grid min-h-dvh grid-rows-[56px_1fr] md:grid-cols-[232px_minmax(0,1fr)]">
        <header className="col-span-full flex items-center gap-3 border-b border-border bg-card px-4 md:px-6">
          <MobileNavigation><RegistryNavigation canManage={workspace.role !== "technician"} /></MobileNavigation>
          <span className="flex items-center gap-2 font-semibold tracking-wide">
            <span className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground">
              <Wrench size={16} aria-hidden="true" />
            </span>
            MAINT
          </span>
          <span className="ml-auto hidden truncate text-muted-foreground sm:block">{workspace.name}</span>
          <div className="ml-auto flex shrink-0 items-center gap-1 sm:ml-1">
            <Link href="/notifications" aria-label="Notifications" className="grid size-9 place-items-center rounded-md hover:bg-accent">
              <Bell size={17} aria-hidden="true" />
            </Link>
            <ProfileMenu />
          </div>
        </header>
        <aside className="hidden border-r border-border bg-card md:block"><RegistryNavigation canManage={workspace.role !== "technician"} /></aside>
        <main id="main" tabIndex={-1} className="min-w-0 px-4 py-6 md:px-6">
          {children}
        </main>
      </div>
    </>
  );
}
