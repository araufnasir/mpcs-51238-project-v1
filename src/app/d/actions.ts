"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { carChain } from "@/content/car/chain";
import { canOpen, emptyJourney, getStep, makeCtx, stepQuestions, visibleAnswers } from "@/lib/engine/engine";
import { sanitizeJourney } from "@/lib/engine/journey";
import type { Journey } from "@/lib/engine/types";
import { isUuid } from "@/lib/decision-data";
import { loadJourney } from "@/lib/journeys";
import { compareToAverage, parseListing } from "@/lib/listing";
import { validateListingUrl } from "@/lib/outbound";
import { LISTING_PATTERNS, listingAverage } from "@/content/car/steps/which";
import { getSupabase } from "@/lib/supabase";

// Every write runs as the signed-in Clerk user; RLS limits it to that user's rows.

const MAX_LINE = 200;

/** Home box: route the one-liner to the car chain, or say it isn't supported yet. */
export async function startFromLine(formData: FormData) {
  const line = String(formData.get("line") ?? "").trim().slice(0, MAX_LINE);
  if (!line) redirect("/");
  if (!carChain.matches(line)) redirect(`/?unsupported=1&q=${encodeURIComponent(line)}`);
  const { userId } = await auth();
  if (!userId) redirect(`/start?q=${encodeURIComponent(line)}`);
  await createJourney(line);
}

/** "Start the car decision" buttons (and /start after sign-in). */
export async function startCar(formData: FormData) {
  const raw = String(formData.get("line") ?? "").trim().slice(0, MAX_LINE);
  const line = raw && carChain.matches(raw) ? raw : "Should I get a car?";
  const { userId } = await auth();
  if (!userId) redirect(`/start?q=${encodeURIComponent(line)}`);
  await createJourney(line);
}

async function createJourney(title: string) {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("decisions")
    .insert({ title, data: emptyJourney() })
    .select("id")
    .single();
  if (error) throw new Error("Could not start a decision. Please try again.");
  redirect(`/d/${data.id}`);
}

async function save(id: string, journey: Journey) {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("decisions")
    .update({ data: sanitizeJourney(carChain, journey), updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (error || !data?.length) throw new Error("Could not save your answer. Please try again.");
  revalidatePath(`/d/${id}`, "layout");
  revalidatePath("/decisions");
}

/** One tap on an answer: save it, then go to the next question (or the verdict). */
export async function answer(formData: FormData) {
  const id = String(formData.get("id"));
  const stepId = String(formData.get("step"));
  const qid = String(formData.get("q"));
  const aid = String(formData.get("a"));
  if (!isUuid(id)) throw new Error("Bad request");
  const step = getStep(carChain, stepId);
  const { journey } = await loadJourney(id);
  if (!step || !canOpen(carChain, journey, step.id)) redirect(`/d/${id}`);
  const ctx = makeCtx(carChain, journey);
  const q = stepQuestions(step, ctx).find((x) => x.id === qid);
  if (!q || !visibleAnswers(q, ctx).some((a) => a.id === aid)) throw new Error("Bad request");
  await save(id, { ...journey, answers: { ...journey.answers, [qid]: aid } });
  redirect(`/d/${id}/${step.id}`);
}

/** "Go with X": record the choice for this step and return to the roadmap. */
export async function choose(formData: FormData) {
  const id = String(formData.get("id"));
  const stepId = String(formData.get("step"));
  const optionId = String(formData.get("option"));
  if (!isUuid(id)) throw new Error("Bad request");
  const step = getStep(carChain, stepId);
  const { journey } = await loadJourney(id);
  if (!step || !canOpen(carChain, journey, step.id)) redirect(`/d/${id}`);
  // Only options this step is actually showing for these answers (e.g. not another segment's model).
  if (!step.model(makeCtx(carChain, journey)).options.some((o) => o.id === optionId)) throw new Error("Bad request");
  const next = { ...journey, choices: { ...journey.choices, [step.id]: optionId } };
  await save(id, next);
  // e.g. "Explore buying a car anyway" goes straight on to step 2.
  const goTo = getStep(carChain, String(formData.get("next") ?? ""));
  if (goTo && canOpen(carChain, sanitizeJourney(carChain, next), goTo.id)) redirect(`/d/${id}/${goTo.id}`);
  redirect(`/d/${id}`);
}

export async function deleteJourney(formData: FormData) {
  const id = String(formData.get("id"));
  if (!isUuid(id)) return;
  const supabase = await getSupabase();
  const { error } = await supabase.from("decisions").delete().eq("id", id);
  if (error) throw new Error("Could not delete this decision. Please try again.");
  revalidatePath("/decisions");
}

/** "Enter the price you see" on the which-car step. Blank clears it back to the listed price. */
export async function setPrice(formData: FormData) {
  const id = String(formData.get("id"));
  const modelId = String(formData.get("model"));
  const raw = String(formData.get("price") ?? "").replace(/[$,\s]/g, "");
  if (!isUuid(id) || !carChain.priceable.includes(modelId)) throw new Error("Bad request");
  const { journey } = await loadJourney(id);
  if (!canOpen(carChain, journey, "which")) redirect(`/d/${id}`);
  const prices = Object.fromEntries(Object.entries(journey.prices).filter(([k]) => k !== modelId));
  if (raw !== "") {
    const price = Number(raw);
    if (!Number.isFinite(price) || price < 1000 || price > 500_000) redirect(`/d/${id}/which?price=invalid`);
    prices[modelId] = Math.round(price);
  }
  await save(id, { ...journey, prices });
  redirect(`/d/${id}/which`);
}

/**
 * "Relax this and see": apply the answer changes from a no-match screen, keep every other answer
 * and the rest of the journey, then go straight back to the step (it asks only newly relevant questions).
 */
export async function relax(formData: FormData) {
  const id = String(formData.get("id"));
  const stepId = String(formData.get("step"));
  if (!isUuid(id)) throw new Error("Bad request");
  const step = getStep(carChain, stepId);
  const { journey } = await loadJourney(id);
  if (!step || !canOpen(carChain, journey, step.id)) redirect(`/d/${id}`);
  const changes = formData.getAll("change").map(String).slice(0, 7);
  let next = journey;
  for (const change of changes) {
    const [qid, aid] = change.split("=");
    const q = step.questions.find((x) => x.id === qid);
    if (!q || !q.answers.some((a) => a.id === aid)) throw new Error("Bad request");
    next = { ...next, answers: { ...next.answers, [qid]: aid } };
  }
  await save(id, next);
  redirect(`/d/${id}/${step.id}`);
}

/**
 * Quick check of a pasted private-sale listing. The text is parsed here with plain code and then
 * dropped: only the extracted numbers and flags are saved (validated again by sanitizeJourney).
 */
export async function checkListing(formData: FormData) {
  const id = String(formData.get("id"));
  if (!isUuid(id)) throw new Error("Bad request");
  const { journey } = await loadJourney(id);
  if (!canOpen(carChain, journey, "buy")) redirect(`/d/${id}`);
  const result = parseListing(formData.get("listing"), LISTING_PATTERNS);
  if (!result.ok) redirect(`/d/${id}/listing?error=${result.error.startsWith("That's too long") ? "long" : "empty"}`);
  const facts = result.facts;
  if (facts.price !== undefined && facts.model && facts.year !== undefined) {
    const avg = listingAverage(facts.model, facts.year);
    if (avg && compareToAverage(facts.price, avg.value).farBelow) facts.flags = [...facts.flags, "far-below"];
  }
  await save(id, { ...journey, listing: facts });
  redirect(`/d/${id}/listing`);
}

/** "Your listing" on the plan: keep the URL only if it passes the outbound allowlist; blank clears it. */
export async function saveListingUrl(formData: FormData) {
  const id = String(formData.get("id"));
  if (!isUuid(id)) throw new Error("Bad request");
  const { journey } = await loadJourney(id);
  const raw = String(formData.get("url") ?? "");
  if (raw.trim() === "") {
    const rest = { ...journey };
    delete rest.listingUrl;
    await save(id, rest);
    redirect(`/d/${id}`);
  }
  const url = validateListingUrl(raw);
  if (!url) redirect(`/d/${id}?url=invalid`);
  await save(id, { ...journey, listingUrl: url });
  redirect(`/d/${id}`);
}
