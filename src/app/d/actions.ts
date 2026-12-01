"use server";

import { auth } from "@clerk/nextjs/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { carChain } from "@/content/car/chain";
import { DEFAULT_LINE, routeLine } from "@/content/landing";
import { canOpen, emptyJourney, getStep, makeCtx, stepQuestions, visibleAnswers } from "@/lib/engine/engine";
import { sanitizeJourney } from "@/lib/engine/journey";
import { applyAnswer, applyChoice, applyRelax, park, swapTo } from "@/lib/engine/alternatives";
import type { Journey } from "@/lib/engine/types";
import { isUuid } from "@/lib/decision-data";
import { loadJourney } from "@/lib/journeys";
import { compareToAverage, parseListing } from "@/lib/listing";
import { validateListingUrl } from "@/lib/outbound";
import { LISTING_PATTERNS, listingAverage } from "@/content/car/steps/which";
import { getSupabase } from "@/lib/supabase";

// Every write runs as the signed-in Clerk user; RLS limits it to that user's rows.

/** Home box and example chips: an empty line or a car line starts the car journey; anything else isn't supported yet. */
export async function startFromLine(formData: FormData) {
  const route = routeLine(formData.get("line"));
  if (!route.ok) redirect(`/?unsupported=1&q=${encodeURIComponent(route.q)}`);
  const { userId } = await auth();
  if (!userId) redirect(`/start?q=${encodeURIComponent(route.title)}`);
  await createJourney(route.title);
}

/** "Start the car decision" buttons (and /start after sign-in). */
export async function startCar(formData: FormData) {
  const route = routeLine(formData.get("line"));
  const line = route.ok ? route.title : DEFAULT_LINE;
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
  // Later steps keep their choices unless this answer changes what they'd recommend (see settle).
  await save(id, applyAnswer(carChain, journey, qid, aid));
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
  const next = applyChoice(carChain, journey, step.id, optionId);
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
  const next = applyRelax(carChain, journey, step.id, formData.getAll("change").map(String));
  if (!next) throw new Error("Bad request");
  await save(id, next);
  // "Widen the search" on the plan page (or Step 5) comes back to the plan with the new shortlist.
  redirect(formData.get("back") === "plan" ? `/d/${id}` : `/d/${id}/${step.id}`);
}

/** "Try the next best": swap the Step 3 pick to a runner-up shown now; Steps 4 and 5 are recomputed. */
export async function swapCar(formData: FormData) {
  const id = String(formData.get("id"));
  if (!isUuid(id)) throw new Error("Bad request");
  const { journey } = await loadJourney(id);
  if (!canOpen(carChain, journey, "which")) redirect(`/d/${id}`);
  const next = swapTo(carChain, journey, String(formData.get("option")));
  if (!next) throw new Error("Bad request");
  await save(id, next);
  redirect(`/d/${id}`);
}

/** "Save for later": keep everything as it is, marked as saved for later (no reminders). */
export async function parkPlan(formData: FormData) {
  const id = String(formData.get("id"));
  if (!isUuid(id)) throw new Error("Bad request");
  const { journey } = await loadJourney(id);
  await save(id, park(journey));
  redirect(`/d/${id}`);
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
