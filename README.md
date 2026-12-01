# Which Way

A council-style advisor for big decisions. It covers one decision end to end: **getting a car**. You type one line and answer one-tap questions. You get a straight recommendation, the strongest case against it, and what would change it, all from sourced, dated facts.

**Live:** https://mpcs-51238-project-v1.vercel.app · Proposal: [PROPOSAL.md](PROPOSAL.md) · Plan: [docs/V2-PLAN.md](docs/V2-PLAN.md) · Changes since v1: [docs/WHAT-CHANGED.md](docs/WHAT-CHANGED.md)

## How a journey works
1. **Home:** "Deciding on a car?" One Start button (with an optional one-line box), car example chips, the five steps, and other decisions listed as "Not built yet". Any other topic gets "Which Way covers cars right now. Other decisions are next."
2. **Five steps** on a roadmap, each marked done, up now, or not needed:
   - **Whether:** get a car, or go without one.
   - **When:** now, within about 3 months, or wait.
   - **Which:** 22 models across sedans, hatchbacks, SUVs, trucks and minivans, plus older used cars under $10,000.
   - **Pay:** cash, a loan, or a lease.
   - **Buy:** dealer, online, certified pre-owned or a private seller, plus a checklist.
3. **One-tap questions,** one per screen, with no scores shown while you answer. A question is asked only if its answer could change the result. Answers carry forward between steps. The body-style question, the verdict and the plan show simple original drawings of each body style (and a bus for "no car").
   - **Motion:** short CSS-only motion that plays once and is off under `prefers-reduced-motion`.
4. **The verdict:**
   - the recommendation, with a one-line reason, marked **Clear lead** or **Close call**
   - the strongest counterargument, and why it still wins
   - what would change my mind
   - **"I'd rather choose something else":** your choice is recorded and carried forward
   - when nothing fits, the answers in the way and a one-tap fix
5. **Show my work:** a read-only page with the computed numbers and every source.
6. **Saved journeys:** listed under My decisions. From the plan, any done step can be reopened with your answers shown. Later answers aren't cleared, and an answer says "This changes your later steps" only when it would.
7. **Your plan:** when all five steps are done, you get one summary page. It shows each choice, a next action, and a **Cost** block: price, loan, a repair reserve for used cars, and 5 years of fuel, insurance and upkeep. **Find it** links search Cars.com, CarGurus, Autotrader, Facebook Marketplace or the maker's site for the chosen car. A link that opens a site's home page says so and what to type ("Open CarGurus, then search for: …"). You can also save the link of a listing you found.
   - **Can't find it?** (plan page and Step 5):
     - **Try the next best:** up to two runner-up cars, each with a one-line difference. Switching recomputes Steps 4 and 5, and the old pick shows as "was: ...".
     - **Widen the search:** the smallest relaxations of your own answers that add cars.
     - **Save for later:** the plan is saved as it is and shown in My decisions.
8. **Listing check** (private sales, optional): paste a listing's text. Plain code pulls out the price, year, mileage and model and flags red-flag wording (salvage, lien, wire, gift cards…). It then compares the price with the sourced average and lists questions for the seller.

## Data approach
- **$0 budget, and no AI calls in the app.**
- **Research done offline:** facts were researched before launch and stored as data in src/content/car/research/. Every fact has a source URL and an as-of date, and a separate checking pass reopened the URLs for most of them; the certified pre-owned rules were checked only by the researcher.
- **Numbers from plain code:** costs, loan payments, interest and 5-year totals are computed in `src/lib/engine/math.ts` and `src/content/car/tco.ts`.
- **Gaps listed:** anything unverified, failed or missing is in [docs/UNVERIFIED.md](docs/UNVERIFIED.md). The app never scores a criterion it lacks data for, and says so.
- **Content tests** (`npm test`) run over the real data. For example: every fact has a URL and date, and no shown car breaks your budget or a hard filter.
- **Stack:** Next.js 16, Tailwind 4, Clerk, Supabase (Postgres with row-level security), Vercel.

## Security
- **Row-level security (RLS):** policies check `user_id` (`auth.jwt()->>'sub'`) on select, insert, update and delete. `anon` has no access, and only the publishable key is used.
- **`sanitizeJourney`** runs on every read and every write. It keeps known ids only (`Object.hasOwn`) and checks numbers against fixed limits.
- **Outbound links and saved listing URLs** must be https and must match an **exact-hostname allowlist**: 13 hosts, no subdomain wildcards.
- **Pasted listing text** is never rendered, sent or stored. Only the extracted numbers and flags are saved.
- **No keys** are in the repo or its git history, and `.env*` is git-ignored.
- **Generic error messages:** no database errors or stack traces reach the screen.

**Reviews and fixes**
- **v1 prototype pollution (fixed in `eb950a0`):** a row written directly through the REST API with `"__proto__"` keys could pollute `Object.prototype`. Stored data is now read through own properties only, and v2's `sanitizeJourney` keeps that rule.
- **`/security-review`:**
  - `v2` (PR #14): no high-confidence findings.
  - `v2-alternatives` (PR #16, "Can't find it?" and reopening steps): no high-confidence findings.
  - Landing page (PR #15, reviewed after merge): no high-confidence findings. One low-severity fix in `82f717b`: journey titles now drop control, invisible and right-to-left characters and are cut by whole characters (before, a NUL made the save fail).
  - Polish (PR #18) and the override audit (PR #19), reviewed after merge: no high-confidence findings. They add no new inputs, server actions or dependencies, the illustrations are static SVG, and the "Change my answers" link is built from a validated journey id and step id.
- **Follow-up checks:**
  - ReDoS: the regexes that read user text were tested on 18 adversarial 5,000-character inputs; the worst case was 4.1 ms.
  - Secrets: searched across all commits on `main` and `v2`; none found.
  - Errors: no raw errors reach the client.
- **Fixed in `f0cf4fa`:**
  - `cross-spawn` (critical in `npm audit`, but dev-only, via eslint) was updated to 7.1.2.
  - The outbound allowlist was tightened from any subdomain to 13 exact hostnames. As a result, **links from `m.facebook.com` are now rejected** as saved listing links; use the `www.facebook.com` link.

## Run locally
1. Use Node.js 22.18+, then run `npm install`.
2. Create `.env.local` with `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. Add Clerk as a third-party auth provider in Supabase, then apply `supabase/migrations/*.sql`.
4. Run `npm run dev` (http://localhost:3000) and `npm test`.
   - **`globals.css` edits:** in `next dev` they aren't hot-reloaded (it goes through the `@tailwindcss/turbopack` loader), so restart the dev server after changing it. Motion lives in `src/app/motion.css`, which does hot-reload. Production builds aren't affected.

## Known limitations
- **No live inventory.** This is deliberate: no scraping and no stale data. Find it links open each site's own search, so the app can't tell whether a car is in stock; "Can't find it?" offers ways forward instead.
- **No price by mileage.** Used prices are averages by model and year.
- **Nothing under $5,000 is covered.** The older used cars we track average $6,500 to $9,700.
- **Illinois title and registration fees are unverified.** The app quotes none and points to ilsos.gov.
- **Certified pre-owned** rules couldn't be verified for every maker, so CPO is offered only for Kia and Ford.
- **Data gaps:** six SUVs lack a cargo figure, and seven cars lack a reliability rating. Those criteria aren't scored when those cars are on the shortlist.
- **Minivans:** AAA has no minivan category, so minivan 5-year cost is price plus fuel only.
- **Comfort and fun to drive** aren't scored; the verdict says to test-drive.
- **One chain only:** getting a car.

## What's next
- **Other chains:** a job offer, renting vs buying, paying down debt vs investing, grad school.
- **Filter by brand,** with a note when another brand scores higher on your priorities.
- **Ask for a comfortable monthly payment and down payment** instead of using averages.
- **A licensed inventory feed,** for better handling of out-of-stock recommendations: checking which cars are actually in stock near you.
- **More non-linear paths** from the plan, for example revisiting a single question without reopening its step.
