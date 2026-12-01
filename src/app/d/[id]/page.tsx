import Link from "next/link";
import { carChain } from "@/content/car/chain";
import { makeCtx, roadmap, type StepStatus } from "@/lib/engine/engine";
import { choose } from "@/app/d/actions";
import { SubmitButton } from "@/components/submit-button";
import { loadJourney } from "@/lib/journeys";
import { PlanCostBlock } from "@/components/plan-cost";
import { planCost } from "@/content/car/tco";
import { FindIt } from "@/components/find-it";
import { findLinks } from "@/content/car/find";
import { CantFindIt } from "@/components/cant-find-it";
import { nextBest, widenFixes } from "@/lib/engine/alternatives";
import { BodyIcon } from "@/components/body-icon";
import { illustrationFor } from "@/content/car/illustration";
import { btn, eyebrow, h1, page } from "@/lib/ui";

export const metadata = { title: "Your roadmap · Which Way" };

const LABEL: Record<StepStatus, string> = {
  done: "Done",
  current: "Up now",
  locked: "After the step above",
  "not-needed": "Not needed",
  "coming-next": "Coming next",
};

export default async function Roadmap({ params, searchParams }: PageProps<"/d/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const { title, journey } = await loadJourney(id);
  const rows = roadmap(carChain, journey);
  const ctx = makeCtx(carChain, journey);
  const current = rows.find((r) => r.status === "current");
  const comingNext = rows.some((r) => r.status === "coming-next");
  const anyDone = rows.some((r) => r.status === "done");
  const finished = !current && anyDone;
  const nameOf = (stepId: string, choice?: string) => {
    const step = rows.find((r) => r.step.id === stepId)?.step;
    if (!choice || !step) return undefined;
    return step.model(ctx).options.find((o) => o.id === choice)?.name ?? step.optionName?.(choice);
  };
  const plan = rows.filter((r) => r.status === "done");
  const was = (stepId: string) =>
    (journey.replaced?.[stepId as keyof typeof journey.replaced] ?? []).map((c) => nameOf(stepId, c)).filter(Boolean);
  const cost = journey.choices.whether === "car" ? planCost(ctx) : null;

  return (
    <div className={page}>
      <p className={eyebrow}>{finished && !comingNext ? "Your plan" : "Your roadmap"}</p>
      <h1 className={`${h1} mt-3`}>&ldquo;{title}&rdquo;</h1>

      {journey.waiting ? (
        <p role="status" className="mt-6 rounded-2xl bg-stone px-4 py-3 text-sm">
          Saved for later. This plan is saved as it is and shown in{" "}
          <Link href="/decisions" className={btn.quiet}>
            My decisions
          </Link>
          .
        </p>
      ) : null}

      {finished && !comingNext ? (
        <section className="ww-card mt-8 rounded-3xl border border-accent bg-white p-5 sm:p-6">
          <ul className="space-y-2">
            {plan.map((r) => (
              <li key={r.step.id} className="flex justify-between gap-4">
                <span className="text-muted">{r.step.short}</span>
                <span className="text-right">
                  <span className="inline-flex items-center gap-2 font-medium">
                    {illustrationFor(r.step.id, r.choice) ? (
                      <BodyIcon kind={illustrationFor(r.step.id, r.choice)!} className="h-6 w-12 shrink-0 text-accent" />
                    ) : null}
                    {nameOf(r.step.id, r.choice)}
                  </span>
                  {was(r.step.id).length ? (
                    <span className="block text-sm text-muted">was: {was(r.step.id).join(", ")}</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
          <p className={`${eyebrow} mt-6 text-accent`}>Next</p>
          <p className="mt-1 text-lg leading-relaxed">
            {carChain.planNext(ctx, (s) => nameOf(s, ctx.choice(s)))}
          </p>
          {journey.choices.whether === "nocar" ? <ExploreAnyway id={id} /> : null}
          {cost ? <PlanCostBlock id={id} cost={cost} /> : null}
          {cost ? (
            <FindIt
              id={id}
              links={findLinks(ctx)}
              listingUrl={journey.listingUrl}
              listing={journey.listing}
              urlError={sp.url === "invalid"}
            />
          ) : null}
          {cost ? (
            <CantFindIt
              id={id}
              pickName={nameOf("which", ctx.choice("which")) ?? "car"}
              next={nextBest(carChain, journey)}
              fixes={widenFixes(carChain, journey)}
              waiting={!!journey.waiting}
            />
          ) : null}
        </section>
      ) : (
        <p className="mt-4 text-lg leading-relaxed text-muted">
          {finished
            ? "You've made every decision that's ready. More steps are coming next."
            : "Getting a car is five decisions. We'll take them one at a time, and each answer carries into the next."}
        </p>
      )}

      <ol className="mt-8 space-y-3">
        {rows.map(({ step, status, choice }) => {
          const open = status === "done" || status === "current";
          const choiceName = nameOf(step.id, choice);
          const body = (
            <div
              className={`flex items-start gap-4 rounded-3xl border p-5 transition ${
                status === "current"
                  ? "border-accent bg-white"
                  : open
                    ? "border-line bg-white/60 hover:border-ink/30"
                    : "border-line/70 bg-transparent"
              }`}
            >
              <span
                className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full font-serif text-base ${
                  status === "done"
                    ? "bg-accent text-paper"
                    : status === "current"
                      ? "border border-accent text-accent"
                      : "border border-line text-muted"
                }`}
                aria-hidden
              >
                {status === "done" ? (
                  <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path className="ww-draw" pathLength={1} d="M3.5 8.5l3 3 6-7" />
                  </svg>
                ) : (
                  step.n
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className={`text-xs font-medium uppercase tracking-[0.12em] ${status === "current" ? "text-accent" : "text-muted"}`}>
                  Step {step.n} · {LABEL[status]}
                </p>
                <p className={`mt-1 font-serif text-lg ${open ? "" : "text-muted"}`}>{step.title}</p>
                <p className="mt-0.5 text-sm text-muted">
                  {status === "done" && choiceName ? `You chose: ${choiceName}` : step.goal}
                </p>
              </div>
              {status === "done" ? (
                <span className="shrink-0 self-center rounded-full border border-line px-3 py-1 text-sm font-medium text-muted">
                  Reopen
                </span>
              ) : null}
            </div>
          );
          return (
            <li key={step.id}>
              {open ? (
                <Link
                  href={status === "done" ? `/d/${id}/${step.id}?review=1` : `/d/${id}/${step.id}`}
                  aria-label={`Step ${step.n}: ${step.title} (${status === "done" ? "reopen with your answers" : LABEL[status]})`}
                >
                  {body}
                </Link>
              ) : (
                body
              )}
            </li>
          );
        })}
      </ol>

      {current ? (
        <Link href={`/d/${id}/${current.step.id}`} className={`${btn.primary} mt-8 w-full sm:w-auto`}>
          {anyDone ? `Continue: step ${current.step.n}` : "Start step 1"}
        </Link>
      ) : null}
    </div>
  );
}

/** After "No car", the journey isn't a dead end: one tap switches to "Get a car" and opens step 2. */
function ExploreAnyway({ id }: { id: string }) {
  return (
    <form action={choose} className="mt-5">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="step" value="whether" />
      <input type="hidden" name="option" value="car" />
      <input type="hidden" name="next" value="when" />
      <SubmitButton className={btn.secondary} pendingText="Saving…">
        Explore a car anyway
      </SubmitButton>
    </form>
  );
}
