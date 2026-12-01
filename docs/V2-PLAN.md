# Which Way v2: plan

One chain, **getting a car**, in five steps, each with its own researched facts, plain-code math and answers carried forward:

1. **Whether**: buy, lease, or no car
2. **When**: now, soon, or wait
3. **Which**: 3 segments × 3 models, 5-year cost computed in code, with an "enter the price you see" field
4. **How to pay**: cash, loan, or lease
5. **How to buy**: dealer, online, or private seller, plus a checklist personalized by earlier answers

**Constraints:** $0 budget and no model calls in the app. Everything runs on branch `v2`; it reaches `main` through a PR that the owner merges after `/security-review`.

## Architecture (no API, no migration)

- **Routes**
  - `/`: one line of text. A keyword match (car, vehicle, lease, auto, SUV, EV…) starts the car chain. Anything else gets "Not supported yet" and a button to start the car decision.
  - `/d/[id]`: the roadmap of the five steps, each marked done, current, coming next, or not needed.
  - `/d/[id]/[step]`: one question per screen with no scores visible, then the verdict.
  - `/d/[id]/[step]/work`: a read-only "show my work" grid, computed with `compare.ts`.
  - `/decisions`: saved journeys. It shows only rows with `data.chain = "car"` and `data.version = 2`. v1 rows are hidden, not deleted.
- **Content:** `src/content/car/`.
  - Typed step specs: options, criteria, questions, answer effects, next steps.
  - Research files: facts and the dissenter's counterarguments.
  - Each fact has a claim, value, unit, URL, source, as-of date and check status. Sourced averages applied to the user are labelled **Assumption**.
- **Engine:** `src/lib/engine/`, pure functions with unit tests.
  - Answers fill a shared profile. Later steps reuse earlier answers and show "Using your answer from Step n".
  - Answers set the weights and adjust the ratings. `compare.ts` ranks the options.
  - **Verdict, built by code:**
    - **Recommendation:** the leading option.
    - **Arguments:** 2–3, from the criteria that add most to the leader's score, each with its sourced facts and dates.
    - **Counterargument:** the dissenter's case against the leader, plus why it loses (the computed margin).
    - **What would change my mind:** the single answer change that flips the leader, found by code.
    - **Confidence:** **Clear lead** or **Close call**, based on the user's answers. It's a close call when the top two are ≤ 5 points apart (`CLOSE_CALL_POINTS`).
    - **Next step:** written per option.
- **Step 3 math:** `tco.ts` computes 5-year cost from model price (researched MSRP, or the price the user enters) and fuel economy (EPA). Insurance, maintenance and depreciation are segment-level, sourced assumptions.
- **Saving:** the existing `decisions` table, with `data = {chain: "car", version: 2, answers, prices}`.
  - Verdicts are recomputed from answers, so nothing derived is stored.
  - No schema change: RLS and `getSupabase()` are unchanged.
  - `sanitizeJourney()` accepts only question and answer ids that exist in the spec (`Object.hasOwn`) and clamps prices.
- **Keep:** Clerk, RLS, `getSupabase()`, `compare.ts`, UUID validation.
- **Delete:** the v1 editor, add-option and add-criterion forms, live scoring, rating dropdowns, the car-example button and the unsaved-changes warning.
- **How steps connect:**
  - "No car" ends the chain with a next step for living car-free. Steps 2–5 show "Not needed".
  - "Lease" from Step 1 carries into Step 4.

## Content rules (unit tests)

- Every fact has an `https` URL and an as-of date. Every fact a step uses exists.
- Every question can change the leader: for some combination of the step's other answers and earlier choices, two of its answers lead to different leading options.
- A step ships only when all of its facts are `verified`. Otherwise it shows "coming next", and its unverified facts go on the owner's check list.

## Research (authoring time; data at runtime)

- **Researchers:** one per step, using web search. They write `src/content/car/research/<step>.ts`.
- **Dissenter:** writes the strongest case against each option, using only sourced facts.
- **Fact-checker:** reopens every URL and confirms each number. It marks each fact `verified` or `failed`, with a note.
- **Model:** these subagents run on Sonnet 5.5; building runs on Opus 5.5. No numbers are invented.

## Design (from the first slice)

- **Look:** warm paper background, serif headings, neutral sans body text, one green accent.
- **Layout:** one idea per screen, mobile first, large one-tap answers.

## Build order (each slice works end to end before the next starts)

1. Engine, screens and Step 1 (Whether)
2. Pay
3. Buy
4. When
5. Which
6. Loading, empty, error and "not supported" states; checks at 390 px and 1440 px, with fixes
7. Security pass, then the README and "What Changed"

## Issues (GitHub, in build order)

1. New users didn't understand the goal or the steps
2. The add-option and add-criterion boxes looked mandatory
3. A best match appeared after one weight was entered
4. Live-updating scores may bias input
5. Weight was confused with rating
6. Picking ratings from dropdowns was slow
7. Engine and Step 1 (Whether) end to end
8. Step 4: How to pay
9. Step 5: How to buy
10. Step 2: When
11. Step 3: Which
12. Ship: states, 390/1440 checks, security pass, README and "What Changed"
