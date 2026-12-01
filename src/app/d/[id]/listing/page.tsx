import Link from "next/link";
import { redirect } from "next/navigation";
import { checkListing } from "@/app/d/actions";
import { SubmitButton } from "@/components/submit-button";
import { Sources } from "@/components/sources";
import { carChain } from "@/content/car/chain";
import { listingAverage, modelName } from "@/content/car/steps/which";
import { canOpen, factsById } from "@/lib/engine/engine";
import { usd } from "@/lib/engine/math";
import { compareToAverage, FAR_BELOW, flagLabel, MAX_LISTING, sellerQuestions, WITHIN } from "@/lib/listing";
import { loadJourney } from "@/lib/journeys";
import { btn, card, eyebrow, h1, h2, page } from "@/lib/ui";

export const metadata = { title: "Check a listing · Which Way" };

// Private-sale path only. The pasted text is never shown back, stored or sent anywhere:
// this page only ever renders numbers and fixed labels extracted by plain code.
export default async function ListingPage({ params, searchParams }: PageProps<"/d/[id]/listing">) {
  const { id } = await params;
  const sp = await searchParams;
  const { journey } = await loadJourney(id);
  if (!canOpen(carChain, journey, "buy")) redirect(`/d/${id}`);
  const l = journey.listing;
  const avg = l?.model && l.year !== undefined ? listingAverage(l.model, l.year) : undefined;
  const cmp = avg && l?.price !== undefined ? compareToAverage(l.price, avg.value) : undefined;
  const error = sp.error === "long" ? `That's too long: paste up to ${MAX_LISTING.toLocaleString("en-US")} characters.` : sp.error ? "Paste the listing text first." : null;

  return (
    <div className={page}>
      <Link href={`/d/${id}/buy`} className="text-sm font-medium text-muted hover:text-ink">
        ← Back to step 5
      </Link>
      <p className={`${eyebrow} mt-10`}>Buying privately</p>
      <h1 className={`${h1} mt-2`}>Check a listing</h1>
      <p className="mt-3 leading-relaxed text-muted">
        Paste the listing text. We pull out the price, year and mileage and look for warning signs. We don&apos;t keep the text.
      </p>

      <form action={checkListing} className="mt-6 space-y-3">
        <input type="hidden" name="id" value={id} />
        <label htmlFor="listing" className="sr-only">Listing text</label>
        <textarea
          id="listing"
          name="listing"
          required
          maxLength={MAX_LISTING}
          rows={6}
          placeholder="e.g. 2012 Toyota Corolla LE, 128,000 miles, clean title, $6,800"
          className="w-full rounded-2xl border border-line bg-white px-4 py-3 text-base outline-none focus:border-accent"
        />
        {error ? <p role="alert" className="text-sm">{error}</p> : null}
        <SubmitButton className={btn.primary} pendingText="Checking…">
          Check it
        </SubmitButton>
      </form>

      {l ? (
        <section className={`${card} mt-8`} aria-live="polite">
          <h2 className={h2}>What we found</h2>
          <ul className="mt-3 space-y-1 text-sm">
            <li>Car: {l.model ? modelName(l.model) : "not recognized"}{l.year ? `, ${l.year}` : ""}</li>
            <li>Asking price: {l.price !== undefined ? usd(l.price) : "not found"}</li>
            <li>Mileage: {l.mileage !== undefined ? `${l.mileage.toLocaleString("en-US")} miles` : "not found"}</li>
          </ul>
          <p className="mt-4">
            {cmp && avg
              ? `That's ${cmp.result === "within" ? "within" : cmp.result} the usual range: ${avg.label} is ${usd(avg.value)}.`
              : "We don't have a sourced price for this model and year, so there's no price comparison."}
          </p>
          {avg ? <Sources facts={factsById(carChain, avg.factIds)} /> : null}
          {l.flags.length ? (
            <>
              <p className="mt-4 font-medium">Warning signs</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
                {l.flags.map((f) => (
                  <li key={f}>{flagLabel(f)}</li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-4 text-sm text-muted">No warning words found.</p>
          )}
          <p className="mt-4 font-medium">Ask the seller</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
            {sellerQuestions(l.flags).map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
          <p className="mt-5 border-t border-line pt-4 text-sm text-muted">
            This is a quick check, not a replacement for an inspection. &ldquo;Within&rdquo; means within {Math.round(WITHIN * 100)}% of
            the average; more than {Math.round(FAR_BELOW * 100)}% below is flagged. Those cut-offs are our rule of thumb.
          </p>
        </section>
      ) : null}
    </div>
  );
}
