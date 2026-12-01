import Link from "next/link";
import { carChain } from "@/content/car/chain";
import { roadmap } from "@/lib/engine/engine";
import { listJourneys } from "@/lib/journeys";
import { btn, eyebrow, h1, page } from "@/lib/ui";
import { DeleteButton } from "./delete-button";

export const metadata = { title: "My decisions · Which Way" };

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });

function progress(journey: Parameters<typeof roadmap>[1]): string {
  const rows = roadmap(carChain, journey);
  if (journey.waiting) return "Waiting · plan kept";
  const current = rows.find((r) => r.status === "current");
  if (current) return `Up now: step ${current.step.n}, ${current.step.short.toLowerCase()}`;
  if (journey.choices.whether === "nocar") return "Done: no car";
  return "All ready steps done";
}

export default async function DecisionsPage() {
  const journeys = await listJourneys();

  return (
    <div className={page}>
      <p className={eyebrow}>Saved as you go</p>
      <h1 className={`${h1} mt-3`}>My decisions</h1>

      {journeys.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-dashed border-line p-8 text-center">
          <p className="font-serif text-xl">Nothing here yet.</p>
          <p className="mt-2 text-muted">Start with one line about what you&apos;re deciding.</p>
          <Link href="/" className={`${btn.primary} mt-6`}>
            Start a decision
          </Link>
        </div>
      ) : (
        <>
          <ul className="mt-8 divide-y divide-line rounded-3xl border border-line bg-white/60">
            {journeys.map((d) => (
              <li key={d.id} className="flex items-center gap-3 p-5">
                <Link href={`/d/${d.id}`} className="min-w-0 flex-1">
                  <span className="block truncate font-serif text-lg hover:underline">{d.title}</span>
                  <span className="text-sm text-muted">
                    {progress(d.journey)} · {dateFormat.format(new Date(d.updated_at))}
                  </span>
                </Link>
                <DeleteButton id={d.id} title={d.title} />
              </li>
            ))}
          </ul>
          <Link href="/" className={`${btn.secondary} mt-6`}>
            Start a new decision
          </Link>
        </>
      )}
    </div>
  );
}
