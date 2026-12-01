import Link from "next/link";
import { carChain } from "@/content/car/chain";
import { makeCtx, roadmap, type StepStatus } from "@/lib/engine/engine";
import { loadJourney } from "@/lib/journeys";
import { btn, eyebrow, h1, page } from "@/lib/ui";

export const metadata = { title: "Your roadmap · Which Way" };

const LABEL: Record<StepStatus, string> = {
  done: "Done",
  current: "Up now",
  locked: "After the step above",
  "not-needed": "Not needed",
  "coming-next": "Coming next",
};

export default async function Roadmap({ params }: PageProps<"/d/[id]">) {
  const { id } = await params;
  const { title, journey } = await loadJourney(id);
  const rows = roadmap(carChain, journey);
  const ctx = makeCtx(carChain, journey);
  const current = rows.find((r) => r.status === "current");
  const anyDone = rows.some((r) => r.status === "done");
  const finished = !current && anyDone;
  const noCar = journey.choices.whether === "nocar";

  return (
    <div className={page}>
      <p className={eyebrow}>Your roadmap</p>
      <h1 className={`${h1} mt-3`}>&ldquo;{title}&rdquo;</h1>
      <p className="mt-4 text-lg leading-relaxed text-muted">
        {finished
          ? noCar
            ? "You've decided to go without a car. The other steps aren't needed."
            : "You've made every decision that's ready. More steps are coming next."
          : "Getting a car is really five decisions. We'll take them one at a time, and each answer carries into the next."}
      </p>

      <ol className="mt-8 space-y-3">
        {rows.map(({ step, status, choice }) => {
          const open = status === "done" || status === "current";
          const choiceName = choice
            ? step.model(ctx).options.find((o) => o.id === choice)?.name
            : undefined;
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
                {status === "done" ? "✓" : step.n}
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
            </div>
          );
          return (
            <li key={step.id}>
              {open ? (
                <Link href={`/d/${id}/${step.id}`} aria-label={`Step ${step.n}: ${step.title} (${LABEL[status]})`}>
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
