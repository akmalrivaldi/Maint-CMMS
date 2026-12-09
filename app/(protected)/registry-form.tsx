"use client";

import Link from "next/link";
import { startTransition, useActionState } from "react";

type State = { message?: string; fields?: Record<string, string[] | undefined> };
export type Field = {
  name: string;
  label: string;
  value?: string | null;
  type?: "date" | "datetime-local" | "number" | "textarea" | "email";
  hint?: string;
  max?: number;
  required?: boolean;
  options?: { value: string; label: string }[];
};

const input = "min-h-10 w-full min-w-0 rounded-md border border-input bg-card px-3";
const primary = "inline-flex min-h-10 cursor-pointer items-center justify-center rounded-md bg-primary px-4 font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60";

export function RegistryForm({ action, fields, cancel, submitLabel = "Save" }: {
  action: (state: State, form: FormData) => Promise<State>;
  fields: Field[];
  cancel: string;
  submitLabel?: string;
}) {
  const [state, dispatch, pending] = useActionState(action, {});
  return (
    <form className="max-w-2xl rounded-lg border border-border bg-card p-4 sm:p-6" action={dispatch}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => dispatch(data));
      }}>
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((field) => {
          const error = state.fields?.[field.name]?.[0];
          const label = `registry-${field.name}`;
          const attributes = {
            id: label, name: field.name, className: input,
            defaultValue: field.value ?? "", required: field.required,
            "aria-invalid": error ? true : undefined,
            "aria-describedby": [field.hint && `${label}-hint`, error && `${label}-error`].filter(Boolean).join(" ") || undefined,
          };
          return (
            <div key={field.name} className="space-y-1.5">
              <label htmlFor={label} className="block text-xs font-semibold">{field.label}</label>
              {field.options
                ? <select {...attributes}>{field.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
                : field.type === "textarea"
                  ? <textarea {...attributes} className={`${input} py-2`} rows={3} maxLength={field.max} />
                  : <input {...attributes} type={field.type ?? "text"} maxLength={field.max} />}
              {field.hint && <p id={`${label}-hint`} className="text-xs text-muted-foreground">{field.hint}</p>}
              {error && <p id={`${label}-error`} role="alert" className="text-xs text-destructive">{error}</p>}
            </div>
          );
        })}
      </div>
      {state.message && <p role="alert" className="mt-4 text-destructive">{state.message}</p>}
      <div className="mt-6 flex items-center gap-4">
        <button type="submit" disabled={pending} className={primary}>{pending ? "Saving…" : submitLabel}</button>
        <Link href={cancel} className="text-muted-foreground underline">Cancel</Link>
      </div>
    </form>
  );
}

export function ArchiveForm({ action, kind }: {
  action: () => Promise<State>;
  kind: "asset" | "location" | "part";
}) {
  const [state, dispatch, pending] = useActionState(action, {});
  return (
    <details className="mt-6 w-fit max-w-full rounded-md border border-border bg-card p-4">
      <summary className="cursor-pointer font-medium text-destructive">Archive {kind}</summary>
      <p className="mt-3 text-muted-foreground">This removes the {kind} from active lists and keeps its history.</p>
      <form action={dispatch} className="mt-3">
        {state.message && <p role="alert" className="mb-3 text-destructive">{state.message}</p>}
        <button type="submit" disabled={pending} className="min-h-10 cursor-pointer rounded-md bg-destructive px-4 font-semibold text-white disabled:opacity-60">
          {pending ? "Archiving…" : "Confirm archive"}
        </button>
      </form>
    </details>
  );
}
