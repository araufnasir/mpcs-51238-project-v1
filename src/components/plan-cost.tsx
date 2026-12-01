import Link from "next/link";
import type { ReactNode } from "react";
import { CountUp } from "@/components/count-up";
import { asOfLabel, Sources } from "@/components/sources";
import { carChain } from "@/content/car/chain";
import type { PlanCost } from "@/content/car/tco";
import { factsById } from "@/lib/engine/engine";
import { h2 } from "@/lib/ui";

/** Short cost block for the chosen car and path. Every number comes from tco.ts; dollar figures count up once. */
export function PlanCostBlock({ id, cost }: { id: string; cost: PlanCost }) {
  const p = cost.payment;
  const src = factsById(carChain, cost.price.factIds)[0];
  const asOf = src ? `, ${src.source.split(/[,(]/)[0].trim()}, ${asOfLabel(src.asOf)}` : "";
  const $ = (n: number) => <CountUp value={n} />;
  const lines: ReactNode[] = [
    <>Price: {$(cost.price.value)} ({cost.price.note.split(";")[0]}{asOf}).</>,
    ...(cost.awd
      ? [cost.awd.cost !== undefined ? <>{cost.awd.word} option: +{$(cost.awd.cost)}.</> : <>{cost.awd.word} available, price not verified.</>]
      : []),
    ...(p.kind === "loan"
      ? [
          <>
            Loan: {$(p.down)} down ({p.downLabel}), {$(p.amount)} borrowed at {p.apr}% ({p.aprLabel}) over {p.months} months.
          </>,
          <>
            About {$(p.monthly)} a month, {$(p.totalInterest)} in interest over the loan.
          </>,
        ]
      : p.kind === "lease"
        ? [<>Lease: about {$(p.monthly)} a month (the average lease payment), {$(p.total)} over {p.years} years.</>]
        : [<>Paid in cash: no loan or interest.</>]),
    ...(cost.reserve ? [<>Repair reserve kept aside: {$(cost.reserve)} (our assumption).</>] : []),
    <>
      Running it for 5 years: about {$(cost.fiveYear.total)} (fuel at {cost.fiveYear.miles.toLocaleString("en-US")} miles a year
      {cost.fiveYear.upkeep !== undefined ? ", insurance and upkeep" : ""}
      {cost.fiveYear.awd ? `, ${cost.awd?.word ?? "AWD"} option` : ""}).
    </>,
  ];
  return (
    <section className="mt-6 border-t border-line pt-5">
      <h2 className={h2}>Cost</h2>
      <ul className="mt-2 space-y-1.5 text-sm leading-relaxed">
        {lines.map((l, i) => (
          <li key={i}>{l}</li>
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
