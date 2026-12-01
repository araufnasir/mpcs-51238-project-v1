"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

/**
 * One screen, several taps: chips toggle on and off, then Continue submits the combination
 * (chip ids in chip order joined with "+", or "none"). `pick` = exactly that many must be chosen.
 */
export function ChipPicker({
  action,
  hidden,
  options,
  pick,
  initial,
}: {
  action: (formData: FormData) => void | Promise<void>;
  hidden: Record<string, string>;
  options: { id: string; label: string }[];
  pick?: number;
  initial?: string;
}) {
  const [chosen, setChosen] = useState<string[]>(
    initial && initial !== "none" ? initial.split("+").filter((c) => options.some((o) => o.id === c)) : [],
  );
  const toggle = (id: string) =>
    setChosen((cur) => {
      if (cur.includes(id)) return cur.filter((c) => c !== id);
      if (pick !== undefined && cur.length >= pick) return [...cur.slice(1), id];
      return [...cur, id];
    });
  const value = options.filter((o) => chosen.includes(o.id)).map((o) => o.id).join("+") || "none";
  const ready = pick === undefined || chosen.length === pick;

  return (
    <form action={action} className="mt-8">
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <input type="hidden" name="a" value={value} />
      <div className="flex flex-wrap gap-2" role="group">
        {options.map((o) => {
          const on = chosen.includes(o.id);
          return (
            <button
              key={o.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(o.id)}
              className={`min-h-12 rounded-full border px-5 text-base transition ${
                on ? "border-accent bg-accent-soft text-accent" : "border-line bg-white hover:border-ink/30"
              }`}
            >
              {on ? "✓ " : ""}
              {o.label}
            </button>
          );
        })}
      </div>
      <p className="mt-4 text-sm text-muted">
        {pick !== undefined ? `Pick ${pick}. ${chosen.length} of ${pick} chosen.` : chosen.length ? "" : "Tap any that apply, or continue if none do."}
      </p>
      <Continue disabled={!ready} />
    </form>
  );
}

function Continue({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={disabled || pending}
      className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-accent px-6 text-base font-medium text-paper transition hover:bg-accent/90 disabled:opacity-50 sm:w-auto"
    >
      {pending ? "Saving…" : "Continue"}
    </button>
  );
}
