"use client";

import Link from "next/link";
import { UserRound } from "lucide-react";
import { useEffect, useRef } from "react";
import { signOut } from "@/app/login/actions";

export function ProfileMenu() {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function outside(event: PointerEvent) {
      if (menu.current?.open && event.target instanceof Node && !menu.current.contains(event.target)) {
        menu.current.open = false;
      }
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, []);

  return <details ref={menu} className="relative" onKeyDown={event => {
    if (event.key === "Escape" && menu.current?.open) {
      menu.current.open = false;
      menu.current.querySelector("summary")?.focus();
    }
  }}>
    <summary aria-label="Profile menu" className="grid size-9 cursor-pointer list-none place-items-center rounded-md hover:bg-accent">
      <UserRound size={17} aria-hidden="true" />
    </summary>
    <div className="absolute top-full right-0 z-10 mt-1 w-40 rounded-md border border-border bg-card p-1 shadow-sm">
      <Link href="/settings" onClick={() => { if (menu.current) menu.current.open = false; }}
        className="block rounded-sm px-3 py-2 hover:bg-accent">Settings</Link>
      <form action={signOut}>
        <button type="submit" className="w-full cursor-pointer rounded-sm px-3 py-2 text-left hover:bg-accent">Sign out</button>
      </form>
    </div>
  </details>;
}
