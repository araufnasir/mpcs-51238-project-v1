import Link from "next/link";
import { choose } from "@/app/d/actions";
import { SubmitButton } from "@/components/submit-button";
import { Sources } from "@/components/sources";
import { carChain } from "@/content/car/chain";
import { carried, factsById, makeCtx, stepQuestions, type Verdict } from "@/lib/engine/engine";
import type { Journey, StepSpec } from "@/lib/engine/types";
import { btn, card, eyebrow, h1, h2, page } from "@/lib/ui";

/** The whole verdict at once: recommendation, reasons, the case against, what would change it, next step. */
export function VerdictScreen({
  id,
  step,
  journey,
  verdict: v,
}: {
  id: string;
  step: StepSpec;
  journey: Journey;
  verdict: Verdict;
}) {
  const ctx = makeCtx(carChain, journey);
  const chosen = ctx.choice(step.id);
  const chosenName = v.ranked.find((r) => r.optionId === chosen)?.name;
  const own = stepQuestions(step, ctx).map((q) => ({
    questionId: q.id,
    prompt: q.prompt,
    label: q.answers.find((a) => a.id === ctx.answer(q.id))?.label ?? "",
    href: `/d/${id}/${step.id}?q=${q.id}`,
  }));
  const earlier = carried(carChain, step, journey).map((c) => ({
    questionId: c.questionId,
    prompt: c.prompt,
    label: c.label,
    href: `/d/${id}/${c.from.id}?q=${c.questionId}`,
    from: c.from.n,
  }));
  const checklist = step.checklist?.(v.leader.optionId, ctx) ?? [];

  return (
    <div className={page}>
      <div className="flex items-center justify-between">
        <Link href={`/d/${id}`} className="text-sm font-medium text-muted hover:text-ink">
          ← Roadmap
        </Link>
        <p className={eyebrow}>
          Step {step.n} of 5 · {step.short}
        </p>
      </div>

      <p className={`${eyebrow} mt-10 text-accent`}>Our recommendation</p>
      <h1 className={`${h1} mt-2`}>{v.leader.name}.</h1>
      <p className="mt-3 text-lg leading-relaxed text-muted">{step.optionBlurb[v.leader.optionId]}</p>
      <p className="mt-4">
        <span
          className={`inline-flex rounded-full px-3 py-1 text-sm font-medium ${
            v.confidence === "clear" ? "bg-accent-soft text-accent" : "bg-stone text-ink"
          }`}
        >
          {v.confidence === "clear" ? "Clear lead" : "Close call"}
        </span>
        <span className="ml-2 text-sm text-muted">
          {v.confidence === "clear"
            ? `based on your answers, ahead of ${v.runnerUp.name.toLowerCase()}`
            : `based on your answers, ${v.runnerUp.name.toLowerCase()} is nearly as good`}
        </span>
      </p>

      {chosen && chosen !== v.leader.optionId ? (
        <p className="mt-4 rounded-2xl bg-stone px-4 py-3 text-sm">
          You went with <strong>{chosenName}</strong>. That&apos;s your call; this is what your current answers point to.
        </p>
      ) : null}

      <section className="mt-10">
        <h2 className={h2}>Why</h2>
        <ol className="mt-4 space-y-5">
          {v.arguments.map((a, i) => (
            <li key={a.criterion} className="flex gap-4">
              <span className="font-serif text-xl leading-7 text-accent">{i + 1}</span>
              <div>
                <p className="text-sm font-medium text-muted">{a.criterion}</p>
                <p className="mt-0.5 leading-relaxed">{a.why}</p>
                <Sources facts={a.facts} />
              </div>
            </li>
          ))}
        </ol>
      </section>

      {v.counter ? (
        <section className={`${card} mt-10`}>
          <h2 className={h2}>The strongest case against</h2>
          <p className="mt-3 leading-relaxed">{v.counter.text}</p>
          <Sources facts={v.counter.facts} />
          <p className="mt-4 border-t border-line pt-4 text-muted">
            <span className="font-medium text-ink">Why it still wins: </span>
            {v.counter.whyItLoses}
          </p>
        </section>
      ) : null}

      <section className="mt-10">
        <h2 className={h2}>What would change my mind</h2>
        <p className="mt-3 leading-relaxed">
          {v.flip
            ? `If ${v.flip.ifText}, I'd recommend ${v.flip.name.toLowerCase()} instead.`
            : "None of your answers on their own would change this. It would take a real change in your situation."}
        </p>
      </section>

      {checklist.length ? (
        <section className="mt-10">
          <h2 className={h2}>Your checklist</h2>
          <ul className="mt-4 space-y-4">
            {checklist.map((c) => (
              <li key={c.text} className="flex gap-3">
                <span aria-hidden className="mt-1.5 size-3 shrink-0 rounded-sm border border-accent" />
                <div>
                  <p className="leading-relaxed">{c.text}</p>
                  <Sources facts={factsById(carChain, c.factIds)} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className={`${card} mt-10`}>
        <p className={eyebrow}>Next step</p>
        <p className="mt-2 text-lg leading-relaxed">{step.nextStep(v.leader.optionId, ctx)}</p>
        <form action={choose} className="mt-5">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="step" value={step.id} />
          <input type="hidden" name="option" value={v.leader.optionId} />
          <SubmitButton className={`${btn.primary} w-full sm:w-auto`} pendingText="Saving…">
            {chosen === v.leader.optionId ? `Keep: ${v.leader.name.toLowerCase()}` : `Go with: ${v.leader.name.toLowerCase()}`}
          </SubmitButton>
        </form>
        <details className="mt-4">
          <summary className="cursor-pointer text-sm font-medium text-muted hover:text-ink">
            I&apos;d rather choose something else
          </summary>
          <div className="mt-3 flex flex-wrap gap-2">
            {v.ranked.slice(1).map((r) => (
              <form key={r.optionId} action={choose}>
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="step" value={step.id} />
                <input type="hidden" name="option" value={r.optionId} />
                <SubmitButton className={btn.secondary} pendingText="Saving…">
                  {r.name}
                </SubmitButton>
              </form>
            ))}
          </div>
        </details>
      </section>

      <section className="mt-10">
        <h2 className={h2}>Based on your answers</h2>
        <ul className="mt-3 divide-y divide-line">
          {[...earlier, ...own].map((a) => (
            <li key={a.questionId} className="flex items-baseline justify-between gap-4 py-3">
              <div className="min-w-0">
                <p className="text-sm text-muted">
                  {"from" in a ? `From step ${a.from}: ` : ""}
                  {a.prompt}
                </p>
                <p className="font-medium">{a.label}</p>
              </div>
              <Link href={a.href} className={btn.quiet}>
                Change
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <p className="mt-10">
        <Link href={`/d/${id}/${step.id}/work`} className={btn.quiet}>
          Show my work: the full comparison and every source →
        </Link>
      </p>
    </div>
  );
}
