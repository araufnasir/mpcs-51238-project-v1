import Link from "next/link";
import { answer } from "@/app/d/actions";
import { SubmitButton } from "@/components/submit-button";
import { UsingNote } from "@/components/using-note";
import type { StepId } from "@/content/types";
import type { QuestionSpec, StepSpec } from "@/lib/engine/types";
import { eyebrow, h1, page } from "@/lib/ui";

/** One question per screen, answered in one tap. No scores anywhere. */
export function QuestionScreen({
  id,
  step,
  question,
  index,
  total,
  current,
  backHref,
  usingNote,
}: {
  id: string;
  step: StepSpec;
  question: QuestionSpec;
  index: number;
  total: number;
  current?: string;
  backHref: string;
  usingNote?: { label: string; fromStep: StepId; questionId: string };
}) {
  return (
    <div className={page}>
      <div className="flex items-center justify-between">
        <Link href={backHref} className="text-sm font-medium text-muted hover:text-ink">
          ← Back
        </Link>
        <p className={eyebrow}>
          Step {step.n} of 5 · {step.short}
        </p>
      </div>

      <div className="mt-6 flex gap-1.5" aria-label={`Question ${index + 1} of ${total}`}>
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`h-1 flex-1 rounded-full ${i <= index ? "bg-accent" : "bg-line"}`} />
        ))}
      </div>

      <UsingNote id={id} note={usingNote} />

      <h1 className={`${h1} mt-10`}>{question.prompt}</h1>
      {question.help ? <p className="mt-3 text-lg text-muted">{question.help}</p> : null}

      <div className="mt-8 space-y-3">
        {question.answers.map((a) => (
          <form key={a.id} action={answer}>
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="step" value={step.id} />
            <input type="hidden" name="q" value={question.id} />
            <input type="hidden" name="a" value={a.id} />
            <SubmitButton
              pendingText="Saving…"
              className={`flex min-h-14 w-full items-center justify-between rounded-2xl border px-5 py-3 text-left text-lg transition disabled:opacity-60 ${
                current === a.id
                  ? "border-accent bg-accent-soft"
                  : "border-line bg-white hover:border-ink/30"
              }`}
            >
              <span>{a.label}</span>
              {current === a.id ? <span className="text-sm text-accent">Your answer</span> : null}
            </SubmitButton>
          </form>
        ))}
      </div>

      <p className="mt-8 text-sm text-muted">
        {index === 0 ? step.goal + " " : ""}
        Your answer is saved as soon as you tap.
      </p>
    </div>
  );
}
