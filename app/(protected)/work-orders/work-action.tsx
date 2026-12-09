"use client";

import { useActionState, type ReactNode } from "react";
import { secondaryLink } from "../registry-classes";

type State = { message?: string };

export function WorkAction({ action, label, children, danger = false }: {
  action: (state: State, form: FormData) => Promise<State>;
  label: string;
  children?: ReactNode;
  danger?: boolean;
}) {
  const [state, dispatch, pending] = useActionState(action, {});
  return <form action={dispatch} className="space-y-2">
    {children}
    {state.message && <p role="alert" className="text-sm text-destructive">{state.message}</p>}
    <button type="submit" disabled={pending} className={`${secondaryLink} cursor-pointer disabled:opacity-60 ${danger ? "text-destructive" : ""}`}>
      {pending ? "Saving…" : label}
    </button>
  </form>;
}
