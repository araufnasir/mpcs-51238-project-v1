import { startCar, startFromLine } from "@/app/d/actions";
import { SubmitButton } from "@/components/submit-button";
import { btn, eyebrow, h1, input, page } from "@/lib/ui";

const EXAMPLES = ["Should I get a car?", "Lease or buy?", "Is it worth getting an EV?"];

export default async function Home({ searchParams }: PageProps<"/">) {
  const sp = await searchParams;
  const unsupported = sp.unsupported === "1";
  const q = typeof sp.q === "string" ? sp.q.slice(0, 200) : "";

  return (
    <div className={page}>
      <p className={eyebrow}>A decisive advisor</p>
      <h1 className={`${h1} mt-3`}>What are you deciding?</h1>
      <p className="mt-4 text-lg leading-relaxed text-muted">
        Say it in one line. Answer a few one-tap questions. Get a straight recommendation, with the
        sources behind it and the best argument against it.
      </p>

      <form action={startFromLine} className="mt-8 space-y-3">
        <label htmlFor="line" className="sr-only">
          Your decision, in one line
        </label>
        <input
          id="line"
          name="line"
          required
          maxLength={200}
          defaultValue={q}
          placeholder="e.g. Do I need a car, or is the train enough?"
          className={input}
          autoComplete="off"
        />
        <SubmitButton className={`${btn.primary} w-full sm:w-auto`} pendingText="Starting…">
          Start
        </SubmitButton>
      </form>

      {unsupported ? (
        <div role="status" className="mt-6 rounded-3xl border border-line bg-stone p-5">
          <p className="font-medium">We don&apos;t cover that one yet.</p>
          <p className="mt-1 text-muted">
            Which Way is starting with one decision done properly: getting a car, from whether you
            need one to how to buy it.
          </p>
          <form action={startCar} className="mt-4">
            <SubmitButton className={btn.secondary} pendingText="Starting…">
              Start the car decision
            </SubmitButton>
          </form>
        </div>
      ) : (
        <div className="mt-6 flex flex-wrap gap-2">
          {EXAMPLES.map((e) => (
            <form key={e} action={startFromLine}>
              <input type="hidden" name="line" value={e} />
              <button className="rounded-full border border-line px-4 py-2 text-sm text-muted hover:border-ink/30 hover:text-ink">
                {e}
              </button>
            </form>
          ))}
        </div>
      )}

      <ol className="mt-14 space-y-5 border-t border-line pt-8">
        {[
          ["One line", "Tell us what you're deciding. Right now that's getting a car."],
          ["A few taps", "Two to four plain questions per step, one at a time. No scores while you answer."],
          ["A straight answer", "A recommendation with sourced, dated facts, the strongest case against it, and what would change it."],
        ].map(([t, d], i) => (
          <li key={t} className="flex gap-4">
            <span className="font-serif text-2xl leading-none text-accent">{i + 1}</span>
            <div>
              <p className="font-medium">{t}</p>
              <p className="text-muted">{d}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
