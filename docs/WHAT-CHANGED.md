# What changed from v1 to v2

v1 (up to `2ca44d8`) was a weighted scoring grid. v2 (`1127814` to `f0cf4fa`) merged as PR #14 (`9a8b6d8`), followed by PR #15 (landing page) and PR #16 ("Can't find it?"). Each change is marked **feedback** (instructor feedback on v1, issues #2 to #7, or the TA's on v2), **bug** (found while testing) or **design**.

## The v1 feedback, and the redesign — `1127814`, `8f9ecbd`, `610a392`, `fe8ddd7`, `7db0ec9`
- **A generic scoring grid** to fill in (#3) → one decision chain, getting a car, in five steps on a roadmap (#2), built from sourced, dated, fact-checked research (gaps in `docs/UNVERIFIED.md`), with numbers computed in plain code and no AI calls.
- **Too many questions:** dropdown ratings for every option and criterion (#7), weights confused with ratings (#6) → one-tap questions, one per screen.
- **The user did the app's job:** a "best match" after one weight (#4), live scores that could bias answers (#5) → no scores while answering; the verdict appears whole, calm by default (design, `425d6be`).

## Bugs found and fixed
- **Step 1 mixed two decisions** — `5ee93b7`: Step 1 is now car vs no car; buy vs lease moved to Step 4.
- **Depreciation overstated** — `3bf5548`: AAA's $4,422 a year is for a $39,376 car; now price × KBB's curve.
- **Override lost** — `508de36`: "I'd rather choose something else" was hidden in a closed panel; it's visible again.
- **Step 3 dominated by cost** — `32c4ea6`: ranking by 5-year cost alone made nearly every result a close call. Needs are now hard filters and your top two priorities count most; close calls fell to about 1 in 5.
- **No-match dead end** — `4b6d0c0`: the result now names the answers in the way and offers a one-tap fix.
- **CPO offered for a 2013 car** — `f61ef5c`: CPO now needs the maker's sourced age and mileage rules (Kia and Ford only).
- **Prototype pollution** — `eb950a0` (v1): stored data is read via own properties only, a rule `sanitizeJourney` keeps.

## Features added, and what we chose not to do
- Budget and new vs used (`d0956c1`, `6e2273e`); "Your plan" (`fef1247`); priorities and hard filters, 22 models (`32c4ea6`).
- Older used cars ($6,500 to $9,700) with a $1,000 repair reserve, paid AWD, a before-you-buy list and the listing check (`55f3af9`); the cost block, Find it links and a saved listing link (`f61ef5c`).
- **Decisions not to do things:** no scraping and no live listings; no getting around a blocked fetch (no spoofed user-agent: a 403 leaves the fact unverified); no unverified fee quotes (`55f3af9`).

## Landing page (design) — PR #15, `a0402b8`
- **Why:** the home page asked "What are you deciding?", as if any decision were supported, but only cars exist.
- **What changed:** "Deciding on a car?", one Start button, car chips that each start a working journey, a five-steps strip, and "Coming next" marked "Not built yet" with no links or sign-ups. Other topics get "Which Way covers cars right now. Other decisions are next." 4 new tests (58 in total).

## "Can't find it?" and reopening steps (feedback) — PR #16, `ff5d882`, `20629c6`
- **Why:** the TA's feedback that the journey was too linear, and that someone who couldn't find the recommended car in stock had nowhere to go.
- **"Can't find it?"** on the plan and in Step 5, reusing engine code:
  - **Try the next best:** up to two Step 3 runner-ups; switching keeps every answer, recomputes Steps 4 and 5, and shows the old pick as "was: ...".
  - **Widen the search:** the smallest relaxations of your own answers that add cars (budget last).
  - **Save for later** (`20629c6`, renamed from "Wait and keep this plan" so it doesn't promise reminders): saved as it is and tagged "Saved for later" in My decisions.
- **Reopening steps:** any done step reopens from the plan without clearing later answers. A later step follows its new recommendation only if you'd taken the old one or your choice is gone; "This changes your later steps" shows only when it would.
- **Validation:** swaps accept only a runner-up shown now; new fields are validated in `sanitizeJourney`. 65 tests.
- **Bug, fixed in `2cee34e`:** a next-best line repeated itself ("Better on total cost over 5 years: Cheapest here over 5 years…"). It now reads like "Lower 5-year cost: about $X in price and fuel. Behind on fuel efficiency.", with a test that no phrase repeats (66 tests).

## Security
- **First pass** — `d3f952d`: no raw database errors, no `dangerouslySetInnerHTML`, Supabase advisor clean.
- **Reviews:** no high-confidence findings for `v2` (PR #14), `v2-alternatives` (PR #16) or the landing page (PR #15, reviewed after merge: keyword match under 0.4 ms on 26 adversarial inputs up to 100,000 characters). Low-severity fix `82f717b`: titles drop control, invisible and bidi characters and are cut by whole characters (a NUL had made the save fail); 69 tests.
- **Follow-up checks on `v2`:** ReDoS worst case 4.1 ms; no secrets in `main` or `v2` history; no raw errors reach the client.
- **Fixed in `f0cf4fa`:** `cross-spawn` (critical, dev-only) updated to 7.1.2; the outbound allowlist is now 13 exact hostnames, so `m.facebook.com` links are rejected.
