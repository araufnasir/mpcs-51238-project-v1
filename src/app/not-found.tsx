import Link from "next/link";
import { btn, eyebrow, h1, page } from "@/lib/ui";

export default function NotFound() {
  return (
    <div className={page}>
      <p className={eyebrow}>Not found</p>
      <h1 className={`${h1} mt-3`}>We couldn&apos;t find that.</h1>
      <p className="mt-4 text-lg text-muted">
        The decision may have been deleted, or it belongs to a different account.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/decisions" className={btn.primary}>
          My decisions
        </Link>
        <Link href="/" className={btn.secondary}>
          Start a new one
        </Link>
      </div>
    </div>
  );
}
