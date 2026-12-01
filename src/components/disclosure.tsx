/** A closed-by-default section: one tap opens it. Native <details>, so it works without JavaScript. */
export function Disclosure({ title, children, open }: { title: string; children: React.ReactNode; open?: boolean }) {
  return (
    <details className="group border-b border-line" open={open}>
      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 font-serif text-lg [&::-webkit-details-marker]:hidden">
        {title}
        <span aria-hidden className="text-xl text-muted transition group-open:rotate-45">
          +
        </span>
      </summary>
      <div className="pb-5 leading-relaxed">{children}</div>
    </details>
  );
}
