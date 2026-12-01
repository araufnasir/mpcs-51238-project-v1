import Link from "next/link";
import { choose, relax, setPrice } from "@/app/d/actions";
import { Disclosure } from "@/components/disclosure";
import { OverrideChoices, overrideNote } from "@/components/override-choices";
import { Sources } from "@/components/sources";
import { SubmitButton } from "@/components/submit-button";
import { UsingNote } from "@/components/using-note";
import { CantFindIt } from "@/components/cant-find-it";
import { BodyIcon } from "@/components/body-icon";
import { illustrationFor } from "@/content/car/illustration";
import type { CSSProperties } from "react";
import type { NextBest } from "@/lib/engine/alternatives";
import { carChain } from "@/content/car/chain";
import type { Fact } from "@/content/types";
import { carried, factsById, makeCtx, stepQuestions, type Blocked, type Fix, type Verdict } from "@/lib/engine/engine";
import { usd } from "@/lib/engine/math";
import type { Journey, StepSpec } from "@/lib/engine/types";
import { btn, card, eyebrow, h1, input, page } from "@/lib/ui";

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
  review,
  cantFind,
}: {
  id: string;
  step: StepSpec;
  journey: Journey;
  verdict: Verdict;
  priceError?: boolean;
  /** Reopened from the plan: open "Your answers" so any of them can be changed. */
  review?: boolean;
  /** Step 5: ways out if the car can't be found. */
  cantFind?: { next: NextBest[]; fixes: Fix[] };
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
  const art = illustrationFor(step.id, v.leader.optionId);
  // Arrival order: the recommendation, then why, then the badge, then the details (the case against).
  const rise = (i: number) => ({ className: "ww-card", style: { "--ww-i": i } as CSSProperties });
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

      <div {...rise(0)}>
        <p className={`${eyebrow} mt-10 text-accent`}>Our recommendation</p>
        <div className="mt-2 flex items-center gap-4">
          {art ? <BodyIcon kind={art} className="h-10 w-20 shrink-0 text-accent" /> : null}
          <h1 className={h1}>{v.leader.name}.</h1>
        </div>
      </div>
      <p {...rise(1)} className="ww-card mt-3 text-lg leading-relaxed text-muted">
        {v.summary}
      </p>
      <UsingNote id={id} note={step.usingNote?.(ctx)} />
      <p className="ww-card mt-4" style={{ "--ww-i": 2 } as CSSProperties}>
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
        changeHref={`/d/${id}/${step.id}?review=1`}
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

      <div {...rise(3)} className="ww-card mt-10 border-t border-line">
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

        <Disclosure title="Your answers" open={review}>
          {review ? (
            <p className="mb-2 text-sm text-muted">
              Change any answer. Your later steps stay as they are unless a change alters them.
            </p>
          ) : null}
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

      {cantFind ? (
        <CantFindIt
          id={id}
          pickName={carChain.steps.find((s) => s.id === "which")?.optionName?.(journey.choices.which ?? "") ?? "car"}
          next={cantFind.next}
          fixes={cantFind.fixes}
          waiting={!!journey.waiting}
        />
      ) : null}

      {step.id === "buy" && v.ranked.some((r) => r.optionId === "private") ? (
        <p className="mt-8">
          <Link href={`/d/${id}/listing`} className={btn.quiet}>
            Buying privately? Paste a listing for a quick check →
          </Link>
        </p>
      ) : null}

      <p className="mt-8">
        <Link href={`/d/${id}/${step.id}/work`} className={btn.quiet}>
          Show my work →
        </Link>
      </p>
    </div>
  );
}

/**
 * No match: name the answers in the way and give each fix its own way out. "Relax this and see" applies
 * the change and keeps everything else; "Change ..." opens that exact question with the answer selected.
 */
export function NothingFits({
  id,
  step,
  message,
  blocked,
}: {
  id: string;
  step: StepSpec;
  message?: string;
  blocked: Blocked | null;
}) {
  return (
    <div className={page}>
      <Link href={`/d/${id}`} className="text-sm font-medium text-muted hover:text-ink">
        ← Roadmap
      </Link>
      <p className={`${eyebrow} mt-10`}>Step {step.n} · {step.short}</p>
      <h1 className={`${h1} mt-2`}>{blocked?.headline ?? "Nothing fits yet."}</h1>
      {!blocked?.fixes.length && message ? <p className="mt-3 text-lg leading-relaxed text-muted">{message}</p> : null}
      <ul className="mt-8 space-y-4" data-blockers>
        {blocked?.fixes.map((f, i) => (
          <li key={f.sentence} className={card}>
            <p className="text-lg leading-relaxed">{f.sentence}</p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <form action={relax}>
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="step" value={step.id} />
                {f.changes.map((c) => (
                  <input key={c.questionId} type="hidden" name="change" value={`${c.questionId}=${c.answerId}`} />
                ))}
                <SubmitButton className={i === 0 ? btn.primary : btn.secondary} pendingText="Updating…">
                  Relax this and see
                </SubmitButton>
              </form>
              {f.changes.map((c) => (
                <Link key={c.questionId} href={`/d/${id}/${step.id}?q=${c.questionId}`} className={btn.quiet}>
                  Change {c.short}
                </Link>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
