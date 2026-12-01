import type { Fact } from "@/content/types";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-04-22" -> "Apr 2026", "2024" -> "2024". */
export function asOfLabel(asOf: string): string {
  const [y, m] = asOf.split("-");
  return m ? `${MONTHS[Number(m) - 1]} ${y}` : y;
}

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "source";
  }
}

/** Small source links under a claim: publisher, date, and "Assumption" when it's an average applied to you. */
export function Sources({ facts }: { facts: Fact[] }) {
  if (facts.length === 0) return null;
  const unique = [...new Map(facts.map((f) => [f.url, f])).values()];
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5">
      {unique.map((f) => (
        <li key={f.url}>
          <a
            href={f.url}
            target="_blank"
            rel="noopener noreferrer"
            title={f.claim}
            className="inline-flex items-center gap-1 rounded-full bg-stone px-2.5 py-1 text-xs text-muted hover:text-ink"
          >
            {f.source.split(/[,(]/)[0].trim() || host(f.url)} · {asOfLabel(f.asOf)}
            {f.kind === "assumption" ? <span className="text-accent">· average</span> : null}
          </a>
        </li>
      ))}
    </ul>
  );
}
