import { saveListingUrl } from "@/app/d/actions";
import { SubmitButton } from "@/components/submit-button";
import { FIND_DISCLAIMER, type FindLink } from "@/content/car/find";
import { usd } from "@/lib/engine/math";
import { flagLabel, type ListingFacts } from "@/lib/listing";
import { btn, h2, input } from "@/lib/ui";

/** Outbound search links (built from validated data only) and the optional "Your listing" URL. */
export function FindIt({
  id,
  links,
  listingUrl,
  listing,
  urlError,
}: {
  id: string;
  links: FindLink[];
  listingUrl?: string;
  listing?: ListingFacts;
  urlError?: boolean;
}) {
  return (
    <section className="mt-6 border-t border-line pt-5">
      <h2 className={h2}>Find it</h2>
      <p className="mt-1 text-sm text-muted">{FIND_DISCLAIMER}</p>
      <ul className="mt-3 space-y-2 text-sm">
        {links.map((l) => (
          <li key={l.label}>
            <a href={l.href} target="_blank" rel="noopener noreferrer" className="font-medium underline decoration-line underline-offset-4 hover:text-accent">
              {l.label} ↗
            </a>
            {l.hint ? <span className="text-muted">{l.kind === "search" ? ", " : " · "}{l.hint}</span> : null}
          </li>
        ))}
      </ul>

      <form action={saveListingUrl} className="mt-5">
        <input type="hidden" name="id" value={id} />
        <label className="block text-sm font-medium" htmlFor="listing-url">
          Your listing <span className="font-normal text-muted">(optional)</span>
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="listing-url"
            name="url"
            type="url"
            inputMode="url"
            maxLength={500}
            defaultValue={listingUrl ?? ""}
            placeholder="https://www.cars.com/vehicledetail/…"
            className={input}
          />
          <SubmitButton className={btn.secondary} pendingText="…">
            Save
          </SubmitButton>
        </div>
        {urlError ? (
          <p role="alert" className="mt-2 text-sm">
            We only save https links from Cars.com, CarGurus, Autotrader, Facebook or a carmaker&apos;s site.
          </p>
        ) : null}
      </form>
      {listingUrl ? (
        <p className="mt-3 text-sm">
          <a href={listingUrl} target="_blank" rel="noopener noreferrer" className="underline decoration-line underline-offset-4">
            Open your listing ↗
          </a>
          {listing
            ? ` · ${listing.price !== undefined ? `asking ${usd(listing.price)}` : "no price found"}${listing.flags.length ? ` · ${listing.flags.map(flagLabel).join(", ")}` : " · no warning words found"}`
            : null}
        </p>
      ) : null}
    </section>
  );
}
