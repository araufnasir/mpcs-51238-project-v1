import { startCar } from "@/app/d/actions";
import { SubmitButton } from "@/components/submit-button";
import { btn, eyebrow, h1, page } from "@/lib/ui";

// Landing spot after sign-in from the home box: one tap creates the journey.
export default async function StartPage({ searchParams }: PageProps<"/start">) {
  const sp = await searchParams;
  const line = typeof sp.q === "string" ? sp.q.slice(0, 200) : "Should I get a car?";
  return (
    <div className={page}>
      <p className={eyebrow}>You&apos;re signed in</p>
      <h1 className={`${h1} mt-3`}>&ldquo;{line}&rdquo;</h1>
      <p className="mt-4 text-lg text-muted">
        We&apos;ll take this in five short steps, starting with whether you need a car at all.
        Your answers are saved as you go.
      </p>
      <form action={startCar} className="mt-8">
        <input type="hidden" name="line" value={line} />
        <SubmitButton className={btn.primary} pendingText="Starting…">
          Start step 1
        </SubmitButton>
      </form>
    </div>
  );
}
