"use client";

export default function RegistryError({ reset }: { reset: () => void }) {
  return (
    <div role="alert" className="rounded-lg border border-border bg-card p-4">
      <h1 className="text-2xl font-semibold">Could not load the registry</h1>
      <p className="mt-2 text-muted-foreground">Try again to reload the workspace data.</p>
      <button type="button" onClick={reset} className="mt-4 min-h-9 cursor-pointer rounded-md border border-border px-3 font-semibold">
        Try again
      </button>
    </div>
  );
}
