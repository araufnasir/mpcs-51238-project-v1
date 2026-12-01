import Link from "next/link";
import { choose, setPrice } from "@/app/d/actions";
import { SubmitButton } from "@/components/submit-button";
import { Sources } from "@/components/sources";
import { carChain } from "@/content/car/chain";
import { carried, factsById, makeCtx, stepQuestions, type Verdict } from "@/lib/engine/engine";
import type { Journey, StepSpec } from "@/lib/engine/types";
import { usd } from "@/lib/engine/math";
import { btn, card, eyebrow, h1, h2, input, page } from "@/lib/ui";

/** The whole verdict at once: recommendation, reasons, the case against, what would change it, next step. */
export function VerdictScreen({
  id,
  step,
  journey,
  verdict: v,
  priceError,
}: {
  id: string;
  step: StepSpec;
  journey: Journey;
  verdict: Verdict;
  priceError?: boolean;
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
            ? `on your answers, ahead of the runner-up: ${v.runnerUp.name}`
            : `on your answers, the runner-up is nearly as good: ${v.runnerUp.name}`}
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
          {v.flip ? (
            <>
              If {v.flip.ifText}, I&apos;d recommend instead: <strong className="font-medium">{v.flip.name}</strong>.
            </>
          ) : (
            "None of your answers on their own would change this. It would take a real change in your situation."
          )}
        </p>
        {v.priceFlip ? (
          <p className="mt-3 leading-relaxed">
            If you found the {v.priceFlip.name} for {usd(v.priceFlip.price)} or less, I&apos;d pick it instead.
          </p>
        ) : null}
      </section>

      {step.priceInputs ? (
        <section className="mt-10">
          <h2 className={h2}>Seeing a different price?</h2>
          <p className="mt-2 text-sm text-muted">
            Enter the out-the-door price you&apos;re quoted and the comparison updates. Leave it blank to use the listed price.
          </p>
          {priceError ? (
            <p role="alert" className="mt-3 rounded-2xl bg-stone px-4 py-3 text-sm">
              That price doesn&apos;t look right. Enter a number between $1,000 and $500,000.
            </p>
          ) : null}
          <ul className="mt-4 space-y-3">
            {step.priceInputs(ctx).map((p) => (
              <li key={p.id}>
                <form action={setPrice} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="model" value={p.id} />
                  <label className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{p.name}</span>
                    <span className="block text-xs text-muted">Listed {usd(p.listed)}</span>
                    <input
                      name="price"
                      inputMode="numeric"
                      defaultValue={p.entered ?? ""}
                      placeholder={usd(p.listed)}
                      aria-label={`Price you see for the ${p.name}`}
                      className={`${input} mt-1`}
                    />
                  </label>
                  <SubmitButton className={btn.secondary} pendingText="Updating…">
                    Update
                  </SubmitButton>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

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
            {chosen === v.leader.optionId ? `Keep: ${v.leader.name}` : `Choose: ${v.leader.name}`}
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
