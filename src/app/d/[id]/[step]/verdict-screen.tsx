import Link from "next/link";
import { choose, setPrice } from "@/app/d/actions";
import { Disclosure } from "@/components/disclosure";
import { OverrideChoices, overrideNote } from "@/components/override-choices";
import { Sources } from "@/components/sources";
import { SubmitButton } from "@/components/submit-button";
import { UsingNote } from "@/components/using-note";
import { carChain } from "@/content/car/chain";
import type { Fact } from "@/content/types";
import { carried, factsById, makeCtx, stepQuestions, type Verdict } from "@/lib/engine/engine";
import { usd } from "@/lib/engine/math";
import type { Journey, StepSpec } from "@/lib/engine/types";
import { btn, eyebrow, h1, input, page } from "@/lib/ui";

/**
 * The verdict, calm by default: the recommendation, one sentence, the confidence tag and one button.
 * Reasons, the case against, what would change it, your answers and sources are one tap away.
 */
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
  const chosenName =
    v.ranked.find((r) => r.optionId === chosen)?.name ?? (chosen ? step.optionName?.(chosen) : undefined);
  const own = stepQuestions(step, ctx).map((q) => ({
    questionId: q.id,
    prompt: q.prompt,
    label: q.answers.find((a) => a.id === ctx.answer(q.id))?.label ?? "",
    href: `/d/${id}/${step.id}?q=${q.id}`,
    from: undefined as number | undefined,
  }));
  const earlier = carried(carChain, step, journey).map((c) => ({
    questionId: c.questionId,
    prompt: c.prompt,
    label: c.label,
    href: `/d/${id}/${c.from.id}?q=${c.questionId}`,
    from: c.from.n,
  }));
  const checklist = step.checklist?.(v.leader.optionId, ctx) ?? [];
  const secondary = step.secondary?.(v.leader.optionId);
  const allFacts: Fact[] = [
    ...v.arguments.flatMap((a) => a.facts),
    ...v.counter.facts,
    ...checklist.flatMap((c) => factsById(carChain, c.factIds)),
  ];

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

      {v.model.notice ? (
        <p role="status" className="mt-8 rounded-2xl bg-stone px-4 py-3 text-sm">
          {v.model.notice}
        </p>
      ) : null}

      <p className={`${eyebrow} mt-10 text-accent`}>Our recommendation</p>
      <h1 className={`${h1} mt-2`}>{v.leader.name}.</h1>
      <p className="mt-3 text-lg leading-relaxed text-muted">{v.summary}</p>
      <UsingNote id={id} note={step.usingNote?.(ctx)} />
      <p className="mt-4">
        <span
          className={`inline-flex rounded-full px-3 py-1 text-sm font-medium ${
            v.confidence === "clear" ? "bg-accent-soft text-accent" : "bg-stone text-ink"
          }`}
        >
          {v.confidence === "clear" ? "Clear lead" : "Close call"}
        </span>
      </p>
      {v.conflict ? <p className="mt-3 text-sm text-muted">Your answers point both ways: {v.conflict}</p> : null}

      {chosen && chosen !== v.leader.optionId ? (
        <p className="mt-4 rounded-2xl bg-stone px-4 py-3 text-sm">{overrideNote(chosenName ?? chosen)}</p>
      ) : null}

      <form action={choose} className="mt-8">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="step" value={step.id} />
        <input type="hidden" name="option" value={v.leader.optionId} />
        <SubmitButton className={`${btn.primary} w-full sm:w-auto`} pendingText="Saving…">
          {chosen === v.leader.optionId ? `Keep: ${v.leader.name}` : `Choose: ${v.leader.name}`}
        </SubmitButton>
      </form>
      {secondary ? (
        <form action={choose} className="mt-3">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="step" value={step.id} />
          <input type="hidden" name="option" value={secondary.optionId} />
          <input type="hidden" name="next" value={secondary.next} />
          <SubmitButton className={`${btn.secondary} w-full sm:w-auto`} pendingText="Saving…">
            {secondary.label}
          </SubmitButton>
        </form>
      ) : null}
      <OverrideChoices
        action={choose}
        id={id}
        stepId={step.id}
        options={v.ranked.filter((r) => r.optionId !== v.leader.optionId)}
      />

      {step.priceInputs ? (
        <section className="mt-10">
          <h2 className="font-serif text-lg">Seeing a different price?</h2>
          <p className="mt-1 text-sm text-muted">Enter the out-the-door price you&apos;re quoted. Blank uses the listed price.</p>
          {priceError ? (
            <p role="alert" className="mt-3 rounded-2xl bg-stone px-4 py-3 text-sm">
              Enter a number between $1,000 and $500,000.
            </p>
          ) : null}
          <ul className="mt-4 space-y-3">
            {step.priceInputs(ctx).map((p) => (
              <li key={p.id}>
                <form action={setPrice} className="flex items-end gap-2">
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="model" value={p.id} />
                  <label className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">
                      {p.name} <span className="font-normal text-muted">· listed {usd(p.listed)}</span>
                    </span>
                    <input
                      name="price"
                      inputMode="numeric"
                      defaultValue={p.entered ?? ""}
                      placeholder={usd(p.listed)}
                      aria-label={`Price you see for the ${p.name}`}
                      className={`${input} mt-1`}
                    />
                  </label>
                  <SubmitButton className={btn.secondary} pendingText="…">
                    Update
                  </SubmitButton>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mt-10 border-t border-line">
        <Disclosure title="Why">
          <ol className="space-y-3">
            {v.arguments.map((a) => (
              <li key={a.criterion}>
                <p className="text-sm font-medium text-muted">{a.criterion}</p>
                <p>{a.why}</p>
              </li>
            ))}
          </ol>
        </Disclosure>

        <Disclosure title="The strongest case against">
          <p>{v.counter.text}</p>
          <p className="mt-3 text-muted">
            <span className="font-medium text-ink">Why it still wins: </span>
            {v.counter.whyItLoses}
          </p>
        </Disclosure>

        <Disclosure title="What would change my mind">
          <p>
            {v.flip ? (
              <>
                If {v.flip.ifText}: <strong className="font-medium">{v.flip.name}</strong>.
              </>
            ) : (
              "None of your answers alone would change this."
            )}
          </p>
          {v.priceFlip ? (
            <p className="mt-2">
              If you found the {v.priceFlip.name} for {usd(v.priceFlip.price)} or less, I&apos;d pick it.
            </p>
          ) : null}
        </Disclosure>

        {checklist.length ? (
          <Disclosure title={`Your checklist (${checklist.length})`}>
            <ul className="space-y-3">
              {checklist.map((c) => (
                <li key={c.text} className="flex gap-3">
                  <span aria-hidden className="mt-1.5 size-3 shrink-0 rounded-sm border border-accent" />
                  <span>{c.text}</span>
                </li>
              ))}
            </ul>
          </Disclosure>
        ) : null}

        <Disclosure title="Your answers">
          <ul className="divide-y divide-line">
            {[...earlier, ...own].map((a) => (
              <li key={a.questionId} className="flex items-baseline justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm text-muted">
                    {a.from ? `Step ${a.from}: ` : ""}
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
        </Disclosure>

        <Disclosure title="Sources">
          <Sources facts={allFacts} />
        </Disclosure>
      </div>

      <p className="mt-8">
        <Link href={`/d/${id}/${step.id}/work`} className={btn.quiet}>
          Show my work →
        </Link>
      </p>
    </div>
  );
}

/** When the answers leave fewer than two options (e.g. nothing fits the budget): say so plainly. */
export function NothingFits({
  id,
  step,
  message,
  firstQuestion,
}: {
  id: string;
  step: StepSpec;
  message: string;
  firstQuestion?: string;
}) {
  return (
    <div className={page}>
      <Link href={`/d/${id}`} className="text-sm font-medium text-muted hover:text-ink">
        ← Roadmap
      </Link>
      <p className={`${eyebrow} mt-10`}>Step {step.n} · {step.short}</p>
      <h1 className={`${h1} mt-2`}>Nothing fits yet.</h1>
      <p className="mt-3 text-lg leading-relaxed text-muted">{message}</p>
      {firstQuestion ? (
        <Link href={`/d/${id}/${step.id}?q=${firstQuestion}`} className={`${btn.primary} mt-8`}>
          Change my answers
        </Link>
      ) : null}
    </div>
  );
}
