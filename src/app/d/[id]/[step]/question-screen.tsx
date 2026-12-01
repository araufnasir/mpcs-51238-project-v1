import Link from "next/link";
import { answer } from "@/app/d/actions";
import { ChipPicker } from "@/components/chip-picker";
import { SubmitButton } from "@/components/submit-button";
import { UsingNote } from "@/components/using-note";
import type { StepId } from "@/content/types";
import type { QuestionSpec, StepSpec } from "@/lib/engine/types";
import { eyebrow, h1, page } from "@/lib/ui";
import { BodyIcon } from "@/components/body-icon";
import { bodyAnswerIllustration } from "@/content/car/illustration";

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
  answers,
  chipOptions,
  note,
  changesLater,
}: {
  id: string;
  step: StepSpec;
  question: QuestionSpec;
  index: number;
  total: number;
  current?: string;
  backHref: string;
  usingNote?: { label: string; fromStep: StepId; questionId: string };
  /** Answers allowed right now (some chips can be hidden). */
  answers: QuestionSpec["answers"];
  chipOptions?: { id: string; label: string }[];
  note?: string;
  /** Answers that would alter a later step's saved choice. */
  changesLater?: Set<string>;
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

      {/* Keyed by question so each new question slides in (CSS only; off under reduced motion). */}
      <div key={question.id} className="ww-slide">
        <UsingNote id={id} note={usingNote} />
        {note ? <p className="mt-6 rounded-2xl bg-stone px-4 py-3 text-sm">{note}</p> : null}

        <h1 className={`${h1} mt-10`}>{question.prompt}</h1>
        {question.help ? <p className="mt-3 text-lg text-muted">{question.help}</p> : null}

        {question.chips && changesLater?.size ? (
          <p className="mt-4 text-sm text-muted">
            Some changes here change your later steps; we&apos;ll update them when you save.
          </p>
        ) : null}

        {question.chips && chipOptions ? (
          <ChipPicker
            action={answer}
            hidden={{ id, step: step.id, q: question.id }}
            options={chipOptions}
            pick={question.chips.pick}
            initial={current}
          />
        ) : (
          <div className="mt-8 space-y-3">
            {answers.map((a) => (
              <form key={a.id} action={answer}>
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="step" value={step.id} />
                <input type="hidden" name="q" value={question.id} />
                <input type="hidden" name="a" value={a.id} />
                <SubmitButton
                  pendingText="Saving…"
                  className={`flex min-h-14 w-full items-center justify-between rounded-2xl border px-5 py-3 text-left text-lg transition disabled:opacity-60 ${
                    current === a.id ? "border-accent bg-accent-soft" : "border-line bg-white hover:border-ink/30"
                  }`}
                >
                  <span className="flex items-center gap-4">
                    {question.id === "body" && bodyAnswerIllustration(a.id) ? (
                      <BodyIcon kind={bodyAnswerIllustration(a.id)!} className="h-8 w-16 shrink-0 text-accent" />
                    ) : null}
                    <span>
                      {a.label}
                      {changesLater?.has(a.id) ? (
                        <span className="block text-sm text-muted">This changes your later steps</span>
                      ) : null}
                    </span>
                  </span>
                  {current === a.id ? <span className="text-sm text-accent">Your answer</span> : null}
                </SubmitButton>
              </form>
            ))}
          </div>
        )}

        <p className="mt-8 text-sm text-muted">
          {index === 0 ? step.goal + " " : ""}
          {question.chips ? "Saved when you tap Continue." : "Your answer is saved as soon as you tap."}
        </p>
      </div>
    </div>
  );
}
