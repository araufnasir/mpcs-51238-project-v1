# What changed from v1 to v2

v1 (up to `2ca44d8`) was a weighted scoring grid. v2 (`1127814` to `f0cf4fa`) merged as PR #14 (`9a8b6d8`), followed by PRs #15 (landing page), #16 ("Can't find it?"), #17 (docs and fixes), #18 (polish) and #19 (override audit). Each change is marked **feedback** (instructor feedback on v1, issues #2 to #7, or the TA's on v2), **bug** (found while testing) or **design**.

## The v1 feedback, and the redesign — `1127814`, `8f9ecbd`, `610a392`, `fe8ddd7`, `7db0ec9`
- **A generic scoring grid** (#3) → one chain, getting a car, in five steps on a roadmap (#2), from sourced, dated, fact-checked research (gaps in `docs/UNVERIFIED.md`); numbers in plain code, no AI calls.
- **Too many questions** (#6, #7) → one-tap questions, one per screen.
- **The user did the app's job** (#4, #5) → no scores while answering; the verdict appears whole, calm by default (`425d6be`).

## Bugs found and fixed
- **Step 1 mixed two decisions** (`5ee93b7`): now car vs no car; buy vs lease is Step 4.
- **Depreciation overstated** (`3bf5548`): now price × KBB's curve.
- **Override lost** (`508de36`): visible again under the main button.
- **Step 3 dominated by cost** (`32c4ea6`): needs are hard filters, your top two priorities count most; close calls fell to about 1 in 5.
- **No-match dead end** (`4b6d0c0`): names the answers in the way, with a one-tap fix.
- **CPO for a 2013 car** (`f61ef5c`): CPO needs the maker's sourced rules (Kia, Ford).
- **Prototype pollution** (`eb950a0`, v1): own properties only, kept by `sanitizeJourney`.
- **Repeated next-best line** (`2cee34e`): it now says the difference once ("Lower 5-year cost: about $X …").

## Features added, and what we chose not to do
- Budget and new vs used (`d0956c1`, `6e2273e`); "Your plan" (`fef1247`); priorities and hard filters, 22 models (`32c4ea6`); older used cars with a $1,000 repair reserve, paid AWD, a before-you-buy list and the listing check (`55f3af9`); cost block, Find it links and a saved listing link (`f61ef5c`).
- **Not done on purpose:** no scraping or live listings; no getting around a blocked fetch (a 403 leaves the fact unverified); no unverified fee quotes.

## Landing page (design) — PR #15, `a0402b8`
- **Why:** the home page asked "What are you deciding?", but only cars exist.
- **What changed:** "Deciding on a car?", one Start button, car chips that each start a working journey, a five-steps strip, and "Coming next" marked "Not built yet". Other topics get "Which Way covers cars right now."

## "Can't find it?" and reopening steps (feedback) — PR #16, `ff5d882`, `20629c6`
- **Why:** the TA's feedback that the journey was too linear, with nowhere to go if the recommended car was out of stock.
- **"Can't find it?"** on the plan and in Step 5: try the next best (up to two runner-ups; the old pick shows as "was: ..."), widen the search (smallest relaxations of your answers, budget last), or save for later (`20629c6`, renamed so it doesn't promise reminders).
- **Reopening steps:** any done step reopens from the plan without clearing later answers; "This changes your later steps" shows only when it would.

## Polish (design) — PR #18, `b0a74de`, `cff77a9`
- **Link labels:** a "Find it" link that opens a site's home page says so before you tap it: "Open CarGurus, then search for: Hyundai Elantra, 2023, …". No URL or allowlist changes.
- **Seven illustrations:** original line drawings (five body styles, "no preference", a bus for "no car"), about 600 bytes each with alt text, in the Step 3 body-style question, the verdict and the plan.
- **Motion:** CSS only, played once, off under `prefers-reduced-motion`; cost figures count up while the real figure stays in the server HTML. Loading placeholders no longer pulse.
- **Bug** (`cff77a9`): nothing animated on localhost because `next dev` kept serving a stale stylesheet: `globals.css` edits, compiled by the `@tailwindcss/turbopack` loader, weren't recompiled. Motion moved to `motion.css`, which the loader skips, so it hot-reloads. Dev-only. 74 tests.

## Override audit (accessibility) — PR #19, `33d131f`
- **Why:** checking "I'd rather choose something else" on every verdict at 390 px. The link was a 20 px tap target; it's now 44 px on all five steps.
- **One option:** the override used to vanish when only one option fit; it now says so and links back to change an answer. Keyboard and touch verified. 76 tests.

## Security
- **First pass** (`d3f952d`): no raw database errors, no `dangerouslySetInnerHTML`, Supabase advisor clean.
- **`/security-review`, no high-confidence findings:** `v2` (PR #14), `v2-alternatives` (PR #16), the landing page (PR #15, after merge), and polish plus the override audit (PRs #18 and #19, after merge: no new inputs, server actions or dependencies; static SVG; the "Change my answers" link is built from a validated id and step).
- **Fixes:** `f0cf4fa`, `cross-spawn` (critical, dev-only) updated and the outbound allowlist cut to 13 exact hostnames; `82f717b`, journey titles drop control, invisible and bidi characters (low severity).
- **Checks on `v2`:** ReDoS worst case 4.1 ms; no secrets in `main` or `v2` history; no raw errors reach the client.
