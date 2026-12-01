# What changed from v1 to v2

v1 (up to `2ca44d8` on `main`) was a weighted scoring grid. v2 is the branch `v2`, `1127814` through `f0cf4fa`. Each change below says why it was made: **feedback** (instructor feedback on v1, issues #2 to #7), **bug** (found while testing) or **design** (our decision).

## The v1 feedback
- **A generic scoring grid.** v1 handed you a blank grid of options and criteria to fill in (#3).
- **Too many questions.** You rated every option on every criterion from dropdowns (#7), and weights were confused with ratings (#6).
- **The user did the app's job.** You supplied the options, the criteria and the ratings. The app only did the arithmetic. It also showed a "best match" after a single weight (#4), and its live scores could bias your answers (#5).

## The redesign (feedback) — `1127814`, `8f9ecbd`, `610a392`, `fe8ddd7`, `7db0ec9`
- **Decision chains:** one chain, getting a car, in five steps (whether, when, which, pay, buy) on a roadmap (#2). The v1 editor and rating dropdowns were removed.
- **Sourced research data:** facts researched offline, each with a URL and as-of date, and fact-checked. Failures and gaps are in `docs/UNVERIFIED.md`. All numbers are computed in plain code, with no AI calls in the app.
- **No scores while answering:** one-tap questions, one per screen. The verdict appears whole, with the case against it and what would change it.
- **Calmer verdicts (design), `425d6be`:** details are one tap away.
- **Loading and error states (design), `d3f952d`:** loading, error and not-found pages, plus fixes for 390 px and 1440 px screens.

## Bugs found and fixed
- **Step 1 mixed two decisions** — `5ee93b7`. "Do I need a car" and "buy vs lease" were one step. Cost couldn't tell buying from leasing, so an unsourced "upkeep" rating and keep time decided it. Step 1 now decides only car vs no car; buy vs lease moved to Step 4.
- **Depreciation overstated** — `3bf5548`. AAA's $4,422 a year is an average for a $39,376 car, so it overstated value lost on cheaper cars (56% in 3 years for a $23,870 car). Depreciation now uses price × KBB's depreciation curve.
- **Override lost** — `508de36`. After the calm-verdict change, "I'd rather choose something else" had moved inside a closed panel. It's back as a visible link under the main button.
- **Step 3 dominated by cost** — `32c4ea6`. Step 3 ranked by 5-year cost (`7db0ec9`, `d0956c1`), so nearly every result was a close call. Your needs are now hard filters and your top two priorities count most. Sticker price counts least, since budget is already a hard limit. Close calls fell from nearly all to about 1 in 5.
- **The no-match dead end** — `4b6d0c0`. When no car fit, "Change my answers" opened the budget question, which usually couldn't fix it, so people looped. The result now names the answers in the way and offers a one-tap fix.
- **Certified pre-owned offered for a 2013 car** — `f61ef5c`. Step 5 offered CPO for a 2013 Elantra. CPO now needs the maker's sourced age and mileage rules (Kia and Ford only).
- **Prototype pollution** — `eb950a0` (v1). A row written directly through the REST API with `"__proto__"` keys could pollute `Object.prototype`. Stored data is now read via own properties only, and v2's `sanitizeJourney` keeps that rule (`1127814`).

## Features added
- **Budget and new vs used in Step 3; Step 5 reuses that answer** — `d0956c1`, `6e2273e`.
- **"Your plan" when every step is decided** — `fef1247`.
- **Priorities and hard filters** — `32c4ea6`. Needs (6+ seats, AWD, towing) filter cars out; your top two priorities set the weights. Step 3 now tracks 22 models.
- **Lower-budget tier** — `55f3af9`. Budget bands down to under $5,000, older used cars from $6,500 to $9,700, and a $1,000 repair reserve held back for used cars.
- **AWD as a paid option** — `55f3af9`. "AWD for snow" counts as met when AWD costs extra, with the cost shown and included in the 5-year total, or labelled "price not verified".
- **Before-you-buy list** — `55f3af9`. Inspection cost, test-drive checks, safe payment, no deposit before seeing the car, and the Illinois private-sale tax.
- **Listing check** — `55f3af9`. Paste a listing's text. Plain code extracts the price, year, mileage, model and red flags. The text itself is never rendered, sent or stored.
- **Cost block, Find it links and saved listing link** — `f61ef5c`. The plan shows the price, loan and 5-year costs. It links to car searches on allowlisted sites, and you can save a listing URL (https on the allowlist only).

## Decisions not to do things
- **No scraping and no live listings.** Find it links open each site's own search, and the app says it doesn't track listings. Used prices are dated averages.
- **No getting around a blocked fetch** (no spoofed user-agent). When ilsos.gov, maker sites and others returned 403, the fact was marked unverified instead.
- **No unverified fee quotes.** Illinois title and registration fees couldn't be verified, so the app quotes none and points to ilsos.gov (`55f3af9`).

## Security pass
- **First pass** — `d3f952d`. Signed-out users go to sign-in instead of failing an RLS insert. A saved choice must be one the step is showing. No raw database errors reach the screen, and there is no `dangerouslySetInnerHTML`. The Supabase security advisor reported no findings.
- **`/security-review` of the v2 branch:** no high-confidence findings.
- **Follow-up checks:**
  - ReDoS: 18 adversarial inputs, worst case 4.1 ms.
  - Secrets: searched all commits on `main` and `v2`; none found.
  - Errors: no raw errors reach the client.
- **Fixes** — `f0cf4fa`:
  - `cross-spawn` (critical, dev-only, via eslint) updated to 7.1.2.
  - The outbound allowlist was tightened to 13 exact hostnames, so `m.facebook.com` listing links are now rejected.
