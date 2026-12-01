# Which Way

A decisive advisor for big decisions, starting with one, done end to end: **getting a car**. You type one line and answer a few one-tap questions. You get a straight recommendation, with sourced, dated facts, the strongest case against it, and what would change it.

**Live:** https://mpcs-51238-project-v1.vercel.app · Proposal: [PROPOSAL.md](PROPOSAL.md) · Plan: [docs/V2-PLAN.md](docs/V2-PLAN.md)

## The journey
1. **Home:** say what you're deciding. Car-related lines start the car chain; anything else gets "not supported yet".
2. **Roadmap:** five steps, each marked done, up now, or not needed (e.g. "no car" ends the chain).
   - **Whether:** get a car, or go without one (transit, rideshare or car-share)
   - **When:** now, within ~3 months, or wait
   - **Which:** 22 models across sedans, hatchbacks, SUVs, trucks and minivans, new or about 3 years old, filtered by your needs and budget and ranked by your top two priorities
   - **Pay:** buy with cash, buy with a loan, or lease
   - **Buy:** dealer, online, or private seller, plus your checklist
3. **Questions:** 2–4 per step, one per screen, one tap each, with no scores shown. Each is asked where it's first needed and carried forward: Step 3's mileage and new-vs-used feed Steps 4 and 5, and Step 4's choice shapes Step 5's checklist.
4. **Verdict**, all at once:
   - the recommendation, with **Clear lead** or **Close call** (always a close call when your answers point both ways)
   - "I'd rather choose something else"; "No car" also offers "Explore buying a car anyway"
   - 2–3 reasons with source links and dates
   - the strongest case against it, and why it still wins
   - what would change my mind
   - a next step
   - Step 3 also lets you **enter the price you see**.
5. **Show my work:** a read-only comparison: how much each thing matters to you, how well each option does, the computed numbers, and every source.

## How it works
- **No AI at runtime.**
  - Research was done before launch by web-search subagents and stored as data in `src/content/car/research/`.
  - A dissenter wrote the case against each option. A fact-checker reopened every URL and confirmed each number.
  - Facts that failed or rest on secondary sources are listed in [docs/UNVERIFIED.md](docs/UNVERIFIED.md).
- **All numbers come from plain code.** Monthly costs, loan payments, interest and 5-year cost are computed in `src/lib/engine/math.ts`. Scoring is the v1 weighted average in `src/lib/compare.ts`.
- **The engine** (`src/lib/engine/`) turns a step spec and your answers into a verdict. "What would change my mind" is found by re-scoring with each other answer.
- **Content tests run over the real data** (`npm test`):
  - every fact has a URL and a date
  - shipped steps cite only verified facts
  - every question can change the recommendation; a question that can't is removed
- **Stack:** Next.js 16, Tailwind 4, Clerk, Supabase (Postgres with RLS), Vercel.

## Security
- **RLS:** every row is checked against the Clerk user (`auth.jwt()->>'sub'`); `anon` has no grants. Only the publishable key is used; there is no service key.
- **Saved data:** answers are validated against the spec (`sanitizeJourney`: known ids only, `Object.hasOwn`, prices clamped). Server actions also check that the step is open and the option is shown.
- **Secrets:** `.env*` is git-ignored and denied to AI agents. The Supabase security advisor reports no findings.

## Run locally
1. Use Node.js 22.18+, then run `npm install`.
2. Create `.env.local` with `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. Add Clerk as a third-party auth provider in Supabase, then apply `supabase/migrations/*.sql`.
4. Run `npm run dev` (http://localhost:3000) and `npm test`.

## What changed from v1
| v1 problem (issue) | v2 |
|---|---|
| New users didn't get the goal or the steps (#2) | One-line home box, a five-step roadmap, and a goal line on each step |
| Add-option/criterion boxes looked mandatory (#3) | Editor removed; options and criteria come from researched content |
| "Best match" after one weight (#4) | No result until a step's questions are done |
| Live scores may bias input (#5) | No scores while answering; the verdict appears whole |
| Weight vs rating confusion (#6) | You never set either. Show my work labels them "how much it matters to you" and "how well it does" |
| Dropdown ratings were slow (#7) | One question per screen, one tap, saved instantly |
| Blank grid, no research | Five researched steps, every fact sourced and dated |
| 1–5 gut ratings only | Real dollars computed in code, including the price you're quoted |

**Kept from v1:** Clerk, RLS, `getSupabase()`, `compare.ts`, UUID validation.

**Hidden, not deleted:** v1 decisions stay in the database but don't appear in My decisions.

## Known limitations
- **National averages:** costs are US averages (AAA, Experian, EIA), with no location input. Insurance and maintenance in Step 3 are averages for each type of car.
- **Rides and parking:** rideshare and parking costs aren't priced; no reliable average was found.
- **Stale prices:** some prices come from dealer or press pages. The Model 3 price dates from Oct 2025 (see [docs/UNVERIFIED.md](docs/UNVERIFIED.md)).
- **One chain:** only getting a car is supported. Clerk runs on development keys.
