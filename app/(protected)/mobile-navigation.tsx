"use client";

import { Menu, X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

export function MobileNavigation({ children }: { children: ReactNode }) {
  const drawer = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 48rem)");
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) drawer.current?.close();
    };

    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  return (
    <div className="md:hidden">
      <button type="button" aria-label="Open navigation" aria-haspopup="dialog" className="grid size-9 cursor-pointer place-items-center rounded-md hover:bg-accent" onClick={() => drawer.current?.showModal()}>
        <Menu size={18} aria-hidden="true" />
      </button>
      <dialog ref={drawer} aria-labelledby="navigation-title" className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-[min(280px,100vw)] max-w-none border-r border-border bg-card p-0 text-foreground backdrop:bg-foreground/40" onClick={(event) => {
        if (event.target === event.currentTarget && event.clientX > event.currentTarget.getBoundingClientRect().right) {
          drawer.current?.close();
        }
      }}>
        <div className="flex h-14 items-center justify-between border-b border-border px-4">
          <h2 id="navigation-title" className="font-semibold">Navigation</h2>
          <button type="button" aria-label="Close navigation" className="grid size-9 cursor-pointer place-items-center rounded-md hover:bg-accent" onClick={() => drawer.current?.close()}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div onClick={(event) => {
          if (event.target instanceof Element && event.target.closest("a")) {
            drawer.current?.close();
          }
        }}>
          {children}
        </div>
      </dialog>
    </div>
  );
}
