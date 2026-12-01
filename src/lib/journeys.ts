import "server-only";
import { notFound } from "next/navigation";
import { carChain } from "@/content/car/chain";
import { isJourney, sanitizeJourney } from "@/lib/engine/journey";
import type { Journey } from "@/lib/engine/types";
import { isUuid } from "@/lib/decision-data";
import { getSupabase } from "@/lib/supabase";

export type JourneyRow = { id: string; title: string; updated_at: string; journey: Journey };

/** Loads one of the signed-in user's v2 journeys (RLS limits rows to the owner), or 404s. */
export async function loadJourney(id: string): Promise<JourneyRow> {
  if (!isUuid(id)) notFound();
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("decisions")
    .select("id, title, updated_at, data")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Could not load this decision. Please try again.");
  if (!data || !isJourney(data.data)) notFound();
  return { id: data.id, title: data.title, updated_at: data.updated_at, journey: sanitizeJourney(carChain, data.data) };
}

/** All of the user's v2 car journeys, newest first. v1 rows are hidden, not deleted. */
export async function listJourneys(): Promise<JourneyRow[]> {
  const supabase = await getSupabase();
  const { data, error } = await supabase
    .from("decisions")
    .select("id, title, updated_at, data")
    .eq("data->>chain", "car")
    .eq("data->>version", "2")
    .order("updated_at", { ascending: false });
  if (error) throw new Error("Could not load your decisions. Please try again.");
  return data.map((d) => ({ id: d.id, title: d.title, updated_at: d.updated_at, journey: sanitizeJourney(carChain, d.data) }));
}
