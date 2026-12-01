import Link from "next/link";
import type { StepId } from "@/content/types";

const STEP_N: Record<StepId, number> = { whether: 1, when: 2, which: 3, pay: 4, buy: 5 };

/** "Using your Step 3 answer: used (change)", so carried-forward answers are never hidden. */
export function UsingNote({
  id,
  note,
}: {
  id: string;
  note?: { label: string; fromStep: StepId; questionId: string };
}) {
  if (!note) return null;
  return (
    <p className="mt-6 text-sm text-muted">
      Using your Step {STEP_N[note.fromStep]} answer: <span className="font-medium text-ink">{note.label}</span>{" "}
      (
      <Link href={`/d/${id}/${note.fromStep}?q=${note.questionId}`} className="underline decoration-line underline-offset-4 hover:text-ink">
        change
      </Link>
      )
    </p>
  );
}
