import Link from "next/link";
import { asOfLabel, Sources } from "@/components/sources";
import { carChain } from "@/content/car/chain";
import type { PlanCost } from "@/content/car/tco";
import { factsById } from "@/lib/engine/engine";
import { usd } from "@/lib/engine/math";
import { h2 } from "@/lib/ui";

/** Short cost block for the chosen car and path. Every number comes from tco.ts. */
export function PlanCostBlock({ id, cost }: { id: string; cost: PlanCost }) {
  const p = cost.payment;
  const src = factsById(carChain, cost.price.factIds)[0];
  const asOf = src ? `, ${src.source.split(/[,(]/)[0].trim()}, ${asOfLabel(src.asOf)}` : "";
  const lines: string[] = [
    `Price: ${usd(cost.price.value)} (${cost.price.note.split(";")[0]}${asOf}).`,
    ...(cost.awd ? [cost.awd.cost !== undefined ? `${cost.awd.word} option: +${usd(cost.awd.cost)}.` : `${cost.awd.word} available, price not verified.`] : []),
    ...(p.kind === "loan"
      ? [
          `Loan: ${usd(p.down)} down (${p.downLabel}), ${usd(p.amount)} borrowed at ${p.apr}% (${p.aprLabel}) over ${p.months} months.`,
          `About ${usd(p.monthly)} a month, ${usd(p.totalInterest)} in interest over the loan.`,
        ]
      : p.kind === "lease"
        ? [`Lease: about ${usd(p.monthly)} a month (the average lease payment), ${usd(p.total)} over ${p.years} years.`]
        : ["Paid in cash: no loan or interest."]),
    ...(cost.reserve ? [`Repair reserve kept aside: ${usd(cost.reserve)} (our assumption).`] : []),
    `Running it for 5 years: about ${usd(cost.fiveYear.total)} (fuel at ${cost.fiveYear.miles.toLocaleString("en-US")} miles a year${cost.fiveYear.upkeep !== undefined ? ", insurance and upkeep" : ""}${cost.fiveYear.awd ? `, ${cost.awd?.word ?? "AWD"} option` : ""}).`,
  ];
  return (
    <section className="mt-6 border-t border-line pt-5">
      <h2 className={h2}>Cost</h2>
      <ul className="mt-2 space-y-1.5 text-sm leading-relaxed">
        {lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      <Sources facts={factsById(carChain, cost.factIds)} />
      <p className="mt-3 text-sm text-muted">
        Estimates from sourced averages; get real quotes before you sign.{" "}
        <Link href={`/d/${id}/which/work`} className="underline decoration-line underline-offset-4 hover:text-ink">
          Show my work
        </Link>
      </p>
    </section>
  );
}
