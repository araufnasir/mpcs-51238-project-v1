import { notFound, redirect } from "next/navigation";
import { carChain } from "@/content/car/chain";
import { blockers, canOpen, getStep, makeCtx, nextQuestion, stepQuestions, verdict, visibleAnswers } from "@/lib/engine/engine";
import { loadJourney } from "@/lib/journeys";
import { answerChangesLater, nextBest, widenFixes } from "@/lib/engine/alternatives";
import { QuestionScreen } from "./question-screen";
import { NothingFits, VerdictScreen } from "./verdict-screen";

export default async function StepPage({ params, searchParams }: PageProps<"/d/[id]/[step]">) {
  const { id, step: stepId } = await params;
  const sp = await searchParams;
  const step = getStep(carChain, stepId);
  if (!step) notFound();
  const { journey } = await loadJourney(id);
  if (!canOpen(carChain, journey, step.id)) redirect(`/d/${id}`);

  const ctx = makeCtx(carChain, journey);
  const asked = stepQuestions(step, ctx);
  // ?q=<id> re-asks a question (Back, or "change" on the verdict); otherwise the first unanswered one.
  // A "Change ..." link always opens its question, even one the step would otherwise skip right now.
  const requested = typeof sp.q === "string" ? step.questions.find((q) => q.id === sp.q) : undefined;
  const question = requested ?? nextQuestion(step, ctx);

  if (question) {
    const index = Math.max(0, asked.findIndex((q) => q.id === question.id));
    const prev = index > 0 ? asked[index - 1] : undefined;
    // Only when a different answer would alter a later step's saved choice (reopened from the plan).
    const changesLater = new Set(
      visibleAnswers(question, ctx)
        .filter((a) => a.id !== ctx.answer(question.id) && answerChangesLater(carChain, journey, question.id, a.id))
        .map((a) => a.id),
    );
    return (
      <QuestionScreen
        id={id}
        step={step}
        question={question}
        index={index}
        total={asked.length}
        current={ctx.answered(question.id) ? ctx.answer(question.id) : undefined}
        backHref={prev ? `/d/${id}/${step.id}?q=${prev.id}` : `/d/${id}`}
        usingNote={step.usingNote?.(ctx)}
        answers={visibleAnswers(question, ctx)}
        note={question.note?.(ctx)}
        chipOptions={question.chips?.options.filter((o) => !(question.chips?.hidden?.(ctx) ?? []).includes(o.id))}
        changesLater={changesLater}
      />
    );
  }

  const model = step.model(ctx);
  if (model.empty || model.options.length === 0) {
    return <NothingFits id={id} step={step} message={model.empty} blocked={blockers(step, ctx)} />;
  }

  return (
    <VerdictScreen
      id={id}
      step={step}
      journey={journey}
      verdict={verdict(carChain, step, journey)}
      priceError={sp.price === "invalid"}
      review={sp.review === "1"}
      cantFind={
        step.id === "buy" && journey.choices.whether === "car" && journey.choices.which
          ? { next: nextBest(carChain, journey), fixes: widenFixes(carChain, journey) }
          : undefined
      }
    />
  );
}

export async function generateMetadata({ params }: PageProps<"/d/[id]/[step]">) {
  const { step: stepId } = await params;
  const step = getStep(carChain, stepId);
  return { title: step ? `Step ${step.n}: ${step.short} · Which Way` : "Which Way" };
}

