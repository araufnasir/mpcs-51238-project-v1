"use client";

import { useFormStatus } from "react-dom";

/** Submit button that shows it's working, so a slow network never looks like a dead tap. */
export function SubmitButton({
  children,
  className,
  pendingText,
}: {
  children: React.ReactNode;
  className: string;
  pendingText?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={pending} aria-busy={pending}>
      {pending ? (pendingText ?? "One moment…") : children}
    </button>
  );
}
