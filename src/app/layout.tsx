import type { Metadata } from "next";
import { Geist, Newsreader } from "next/font/google";
import { ClerkProvider, Show, SignInButton, UserButton } from "@clerk/nextjs";
import Link from "next/link";
import "./globals.css";
import "./motion.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const newsreader = Newsreader({ variable: "--font-newsreader", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Which Way",
  description: "A decisive advisor for big decisions. Starting with getting a car.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <ClerkProvider>
      <html lang="en" className={`${geistSans.variable} ${newsreader.variable} h-full antialiased`}>
        <body className="flex min-h-full flex-col">
          <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-4">
            <Link href="/" className="font-serif text-xl font-medium tracking-tight">
              Which Way
            </Link>
            <nav className="flex items-center gap-4 text-sm">
              <Show when="signed-out">
                <SignInButton forceRedirectUrl="/decisions" signUpForceRedirectUrl="/decisions">
                  <button className="font-medium text-muted hover:text-ink">Sign in</button>
                </SignInButton>
              </Show>
              <Show when="signed-in">
                <Link href="/decisions" className="font-medium text-muted hover:text-ink">
                  My decisions
                </Link>
                <UserButton />
              </Show>
            </nav>
          </header>
          <main className="flex-1">{children}</main>
          <footer className="mx-auto w-full max-w-xl px-5 pb-8 pt-12 text-xs leading-relaxed text-muted">
            Which Way gives general information from public sources, not financial advice. Numbers are
            averages; check prices and rates for your own situation.
          </footer>
        </body>
      </html>
    </ClerkProvider>
  );
}
