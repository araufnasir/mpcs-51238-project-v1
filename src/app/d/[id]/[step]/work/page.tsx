import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { asOfLabel } from "@/components/sources";
import { carChain } from "@/content/car/chain";
import { canOpen, citedFactIds, factsById, getStep, makeCtx, nextQuestion, verdict } from "@/lib/engine/engine";
import { loadJourney } from "@/lib/journeys";
import { usd } from "@/lib/engine/math";
import { eyebrow, h1, h2, page } from "@/lib/ui";

export const metadata = { title: "Show my work · Which Way" };

/** Read-only: the weighted grid compare.ts scored, the computed numbers, and every source. */
export default async function WorkPage({ params }: PageProps<"/d/[id]/[step]/work">) {
  const { id, step: stepId } = await params;
  const step = getStep(carChain, stepId);
  if (!step) notFound();
  const { journey } = await loadJourney(id);
  if (!canOpen(carChain, journey, step.id)) redirect(`/d/${id}`);
  const ctx = makeCtx(carChain, journey);
  if (nextQuestion(step, ctx)) redirect(`/d/${id}/${step.id}`);

  const m = step.model(ctx);
  if (m.empty || m.options.length === 0) redirect(`/d/${id}/${step.id}`);
  const v = verdict(carChain, step, journey);
  const { model } = v;
  const facts = factsById(carChain, citedFactIds(step, ctx));
  // 5-year comparison: each car's total as a share of the highest, drawn as a bar under its figure.
  const totals = model.numbers.filter((n) => n.id.endsWith("-total") && n.unit === "usd");
  const maxTotal = Math.max(1, ...totals.map((n) => n.value));

  return (
    <div className={page}>
      <Link href={`/d/${id}/${step.id}`} className="text-sm font-medium text-muted hover:text-ink">
        ← Back to the recommendation
      </Link>
      <p className={`${eyebrow} mt-10`}>Step {step.n} · Show my work</p>
      <h1 className={`${h1} mt-2`}>How we got there</h1>
      <p className="mt-4 leading-relaxed text-muted">
        Each option gets a score on each thing that matters, from 1 to 5. Your answers decide how much
        each thing counts. The total is the weighted average as a percentage. Plain arithmetic, no AI.
      </p>

      <section className="mt-8">
        <h2 className={h2}>Totals</h2>
        <ul className="mt-3 space-y-2">
          {v.ranked.map((r, i) => (
            <li key={r.optionId} className="flex items-center gap-3">
              <span className="w-28 shrink-0 text-sm sm:w-36">{r.name}</span>
              <span className="h-2 flex-1 overflow-hidden rounded-full bg-stone">
                <span
                  className={`ww-grow block h-full rounded-full ${i === 0 ? "bg-accent" : "bg-muted/40"}`}
                  style={{ width: `${r.percent}%` }}
                />
              </span>
              <span className="w-10 text-right text-sm tabular-nums">{r.percent}%</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-muted">
          {v.confidence === "clear" ? "Clear lead" : "Close call"}: {v.margin} points between the top two
          (5 or fewer is a close call).
        </p>
      </section>

      <section className="mt-10 space-y-6">
        <h2 className={h2}>The comparison</h2>
        {model.criteria.map((c) => (
          <div key={c.id} className="rounded-3xl border border-line bg-white/60 p-5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-medium">{c.name}</p>
              <p className="shrink-0 text-sm text-muted">
                How much it matters to you: <span className="font-medium text-ink">{c.weight} of 5</span>
              </p>
            </div>
            <ul className="mt-3 space-y-3">
              {model.options.map((o) => {
                const cell = model.cells[o.id][c.id];
                return (
                  <li key={o.id} className="border-t border-line pt-3 text-sm">
                    <p className="flex justify-between gap-3">
                      <span className="font-medium">{o.name}</span>
                      <span className="shrink-0 text-muted">
                        How well it does: <span className="font-medium tabular-nums text-ink">{cell.rating} of 5</span>
                      </span>
                    </p>
                    <p className="mt-1 leading-relaxed text-muted">{cell.why}</p>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </section>

      {model.numbers.length ? (
        <section className="mt-10">
          <h2 className={h2}>The numbers</h2>
          <ul className="mt-3 divide-y divide-line">
            {model.numbers.map((n) => (
              <li key={n.id} className="py-3">
                <p className="flex justify-between gap-3">
                  <span>{n.label}</span>
                  <span className="font-medium tabular-nums">
                    {n.unit.startsWith("usd") ? usd(n.value) : n.value.toLocaleString("en-US")}
                    {n.unit === "usd/month" ? "/mo" : n.unit === "usd/year" ? "/yr" : ""}
                  </span>
                </p>
                {totals.includes(n) ? (
                  <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-stone" aria-hidden>
                    <span
                      className="ww-grow block h-full rounded-full bg-accent/70"
                      style={{ width: `${Math.round((n.value / maxTotal) * 100)}%` }}
                    />
                  </span>
                ) : null}
                <p className="mt-1 text-sm text-muted">{n.formula}</p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted">
            Costs turn into scores by ratio: the cheapest option gets 5, one that costs twice as much gets about 2.5.
          </p>
        </section>
      ) : null}

      <section className="mt-10">
        <h2 className={h2}>Sources</h2>
        <p className="mt-2 text-sm text-muted">
          Each fact was found on the linked page and checked again by a second reviewer on the date shown.
          &ldquo;Average&rdquo; means a national or category average applied to you.
        </p>
        <ul className="mt-4 space-y-4">
          {facts.map((f) => (
            <li key={f.id} className="text-sm">
              <p className="leading-relaxed">
                {f.kind === "assumption" ? <span className="mr-1.5 rounded bg-accent-soft px-1.5 py-0.5 text-xs text-accent">Average</span> : null}
                {f.claim}
              </p>
              <p className="mt-1 text-muted">
                <a href={f.url} target="_blank" rel="noopener noreferrer" className="underline decoration-line underline-offset-4 hover:text-ink">
                  {f.source}
                </a>{" "}
                · data as of {asOfLabel(f.asOf)}
                {f.checkedOn ? ` · checked ${asOfLabel(f.checkedOn)}` : ""}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
