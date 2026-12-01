import { notFound, redirect } from "next/navigation";
import { carChain } from "@/content/car/chain";
import { canOpen, getStep, makeCtx, nextQuestion, stepQuestions, verdict, visibleAnswers } from "@/lib/engine/engine";
import { loadJourney } from "@/lib/journeys";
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
  const requested = typeof sp.q === "string" ? asked.find((q) => q.id === sp.q) : undefined;
  const question = requested ?? nextQuestion(step, ctx);

  if (question) {
    const index = asked.findIndex((q) => q.id === question.id);
    const prev = index > 0 ? asked[index - 1] : undefined;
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
        chipOptions={question.chips?.options.filter((o) => !(question.chips?.hidden?.(ctx) ?? []).includes(o.id))}
      />
    );
  }

  const model = step.model(ctx);
  if (model.empty || model.options.length === 0) {
    return <NothingFits id={id} step={step} message={model.empty ?? "Nothing fits these answers."} firstQuestion={asked[0]?.id} />;
  }

  return (
    <VerdictScreen
      id={id}
      step={step}
      journey={journey}
      verdict={verdict(carChain, step, journey)}
      priceError={sp.price === "invalid"}
    />
  );
}

export async function generateMetadata({ params }: PageProps<"/d/[id]/[step]">) {
  const { step: stepId } = await params;
  const step = getStep(carChain, stepId);
  return { title: step ? `Step ${step.n}: ${step.short} · Which Way` : "Which Way" };
}

