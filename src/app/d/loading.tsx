import { page } from "@/lib/ui";

// Calm placeholder while a journey screen loads: the shape of the next screen, no spinner.
export default function Loading() {
  return (
    <div className={page} aria-busy="true" aria-label="Loading">
      <div className="h-3 w-32 rounded-full bg-line" />
      <div className="mt-8 h-9 w-4/5 rounded-xl bg-line" />
      <div className="mt-3 h-9 w-3/5 rounded-xl bg-line" />
      <div className="mt-10 space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-14 rounded-2xl bg-stone" />
        ))}
      </div>
    </div>
  );
}
