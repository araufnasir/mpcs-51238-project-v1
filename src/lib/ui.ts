// Shared Tailwind class strings so screens stay consistent.

export const page = "mx-auto w-full max-w-xl px-5 py-10 sm:py-16";

export const btn = {
  primary:
    "inline-flex min-h-12 items-center justify-center rounded-full bg-accent px-6 text-base font-medium text-paper transition duration-150 ease-out hover:bg-accent/90 active:scale-[0.98] disabled:opacity-60 motion-reduce:transition-none motion-reduce:active:scale-100",
  secondary:
    "inline-flex min-h-12 items-center justify-center rounded-full border border-line bg-paper px-6 text-base font-medium text-ink transition duration-150 ease-out hover:border-ink/30 active:scale-[0.98] disabled:opacity-60 motion-reduce:transition-none motion-reduce:active:scale-100",
  quiet: "text-sm font-medium text-muted underline decoration-line underline-offset-4 transition-colors duration-150 hover:text-ink motion-reduce:transition-none",
  danger: "rounded-full px-3 py-1.5 text-sm text-muted hover:bg-red-50 hover:text-red-700",
};

export const input =
  "w-full rounded-2xl border border-line bg-white px-4 py-3.5 text-base text-ink placeholder:text-muted/70 outline-none focus:border-accent";

export const eyebrow = "text-xs font-medium uppercase tracking-[0.14em] text-muted";
export const h1 = "font-serif text-[2rem] leading-[1.15] font-medium tracking-tight sm:text-[2.5rem]";
export const h2 = "font-serif text-xl font-medium";
export const card = "rounded-3xl border border-line bg-white/60 p-5 sm:p-6";
