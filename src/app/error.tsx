"use client";

import Link from "next/link";
import { btn, eyebrow, h1, page } from "@/lib/ui";

// Shown for unexpected errors (e.g. the database is unreachable). Nothing technical leaks to the screen.
export default function Error({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className={page}>
      <p className={eyebrow}>Something went wrong</p>
      <h1 className={`${h1} mt-3`}>We couldn&apos;t load this.</h1>
      <p className="mt-4 text-lg text-muted">
        Your answers so far are saved. Try again, and if it keeps happening, come back in a few minutes.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <button onClick={() => retry()} className={btn.primary}>
          Try again
        </button>
        <Link href="/decisions" className={btn.secondary}>
          My decisions
        </Link>
      </div>
    </div>
  );
}
