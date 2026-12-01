import Link from "next/link";
import { parkPlan, relax, swapCar } from "@/app/d/actions";
import { SubmitButton } from "@/components/submit-button";
import type { NextBest } from "@/lib/engine/alternatives";
import type { Fix } from "@/lib/engine/engine";
import { btn, eyebrow } from "@/lib/ui";

/**
 * Three ways out when the recommended car isn't in stock: the next best cars on your shortlist, a wider
 * search (the same relaxations as the no-match fixes), or wait and keep the plan. Each comes back to the plan.
 */
export function CantFindIt({
  id,
  pickName,
  next,
  fixes,
  waiting,
}: {
  id: string;
  pickName: string;
  next: NextBest[];
  fixes: Fix[];
  waiting: boolean;
}) {
  return (
    <section className="mt-8 border-t border-line pt-6" aria-labelledby="cant-find" data-cant-find>
      <h2 id="cant-find" className="font-serif text-xl font-medium">
        Can&apos;t find it?
      </h2>
      <p className="mt-1 text-sm text-muted">
        If you can&apos;t find a {pickName} near you, here are three ways forward. Your other answers stay as they are.
      </p>

      {next.length ? (
        <div className="mt-5">
          <p className={eyebrow}>Try the next best</p>
          <ul className="mt-3 space-y-3">
            {next.map((n) => (
              <li key={n.optionId} className="rounded-2xl border border-line bg-white/60 p-4">
                <p className="font-medium">{n.name}</p>
                {n.line ? <p className="mt-1 text-sm text-muted">{n.line}</p> : null}
                <form action={swapCar} className="mt-3">
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="option" value={n.optionId} />
                  <SubmitButton className={btn.secondary} pendingText="Updating…">
                    Switch to this car
                  </SubmitButton>
                </form>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {fixes.length ? (
        <div className="mt-6">
          <p className={eyebrow}>Widen the search</p>
          <ul className="mt-3 space-y-3">
            {fixes.map((f) => (
              <li key={f.sentence} className="rounded-2xl border border-line bg-white/60 p-4">
                <p>{f.sentence}</p>
                <form action={relax} className="mt-3">
                  <input type="hidden" name="id" value={id} />
                  <input type="hidden" name="step" value="which" />
                  <input type="hidden" name="back" value="plan" />
                  {f.changes.map((c) => (
                    <input key={c.questionId} type="hidden" name="change" value={`${c.questionId}=${c.answerId}`} />
                  ))}
                  <SubmitButton className={btn.secondary} pendingText="Updating…">
                    Relax this and see
                  </SubmitButton>
                </form>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="mt-6">
        <p className={eyebrow}>Not now</p>
        {waiting ? (
          <p className="mt-3 text-sm">
            You&apos;re waiting, and this plan is kept as it is.{" "}
            <Link href="/decisions" className={btn.quiet}>
              My decisions
            </Link>
          </p>
        ) : (
          <form action={parkPlan} className="mt-3">
            <input type="hidden" name="id" value={id} />
            <SubmitButton className={btn.secondary} pendingText="Saving…">
              Wait and keep this plan
            </SubmitButton>
          </form>
        )}
      </div>
    </section>
  );
}
