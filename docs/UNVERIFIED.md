# Facts to check by hand

Fact-checkers reopened every URL on 2026-11-30. Each item below either **failed**, or **passed but comes from a secondary source** worth a second look. Fact ids are in `src/content/car/research/<step>.ts`.

## Failed (not used by the app)

- **`buy` › `carmax-return-window-10-days`**
  - Source: a KBB article from April 2024.
  - CarMax's own FAQ returned 403, so the current terms (days and miles) are unconfirmed.

## Passed, from a secondary source

### Step 1: Whether (used in the monthly-cost math)

- **AAA cost components** (insurance $2,098, finance $1,184, license and fees $802, fuel 17.3¢/mi, maintenance 11.7¢/mi, total 86¢/mi)
  - Source: CarPro's write-up of AAA's 2026 study.
  - AAA's own release confirms only the total ($12,863), the 15,000 miles a year and depreciation ($4,422).
- **Commute times** (26.5 min driving vs 49.5 min transit, `commute-minutes-*`)
  - Source: an arXiv study's calculation from Census ACS tables, not a Census-published number.
- **`kbb-miles-per-driver`** (12,200 miles a year)
  - Source: KBB's own calculation from FHWA data.

### Step 2: When

- **`carmd-check-engine-repair-2025`** ($554)
  - Source: an Aftermarket Matters article on CarMD's 2026 index, not CarMD's own page.

### Step 3: Which (prices and fuel economy)

- **`model-3-msrp`** ($36,990)
  - Source: Motor1, **October 2025**. It's the most likely number to be out of date; check tesla.com.
- **`corolla-msrp`, `corolla-mpg`**
  - Source: a Toyota dealer blog quoting Toyota.
- **`elantra-msrp`**
  - Source: CarGurus. The price is derived: $23,870 minus the $1,245 destination charge.
- **`equinox-ev-msrp`**
  - Source: GM Authority. The price is derived: $37,195 minus the $1,800 destination charge.
- **`ioniq-5-msrp`**
  - Source: Consumer Auto.
- **`rav4-mpg`**
  - Source: Toyota's own estimate.
- **`rav4-destination`** ($1,595)
  - Source: a Toyota dealer blog quoting Toyota. Toyota's release doesn't give the amount.
- **`cx5-mpg`**
  - Source: fueleconomy.gov, the only 2026 listing, which is 4WD (26 mpg).
- **`seg-ev-*`**
  - Source: AAA's *electric compact SUV* column, which the app also applies to the Model 3 sedan.

- **Used prices** (`*-used-price`, 2023 models; the Equinox EV is 2024)
  - Source: CarGurus' nationwide average **asking** prices on 2026-11-30, excluding dealer fees. They are not transaction prices, and the mileage and trim mix aren't stated.
  - Each page shows a few slightly different averages (about 1% apart); we used the dated headline figure.
  - The Equinox EV page also includes some 2025 listings.
- **Used running costs**
  - No credible source was found for maintenance on older cars, so used cars use AAA's new-car insurance and maintenance averages. The app says to treat used totals as a floor (AAA: budget more for an older car).

### Step 3: model specs (`research/specs-*.ts`, 22 models)

- **Failed, so not used** (they stay in their files with notes):
  - `tacoma-payload` and `tacoma-tow`: KBB gives them for the 4WD XtraCab, but we price the RWD one.
  - `forester-tow`: the page gives 3,500 lbs without saying which trim.
  - `pilot-iihs`: IIHS's 2026 list doesn't include the Pilot, but its Pilot page shows a Top Safety Pick badge linked to 2025 criteria.
- **Gaps** (the criterion isn't scored whenever one of these cars is on the shortlist, and the verdict says so):
  - **Cargo behind the rear seats:** RAV4, CX-5, Forester, Equinox EV, Ioniq 5, Model Y. Only seats-folded totals could be fetched.
  - **RepairPal reliability:** Model 3, Model Y, Equinox EV, Ioniq 5, Telluride, Maverick, Carnival. RepairPal has no model rating for these.
  - **F-150 seats:** not stated on any fetched page, so it never passes the 6+ seats filter.
  - **AAA upkeep for minivans:** AAA has no minivan category, so minivan 5-year cost is price plus fuel only.
- **Rules applied, so you can check them:**
  - Every spec describes the base trim we price.
  - AWD counts only if that base trim has it. That leaves four: RAV4 Hybrid, CX-5, Forester, Equinox EV. Elsewhere it's a paid option, which the claims name.
  - IIHS 0 means "not on the 2026 Top Safety Pick list", not a failed test.
- **Weaker sources:** many specs come from KBB, Cars.com or dealer pages quoting the maker, because maker sites returned 403. The claims name the source.
  - **Prices that disagree:** Prius (Cars.com contradicts itself), Tacoma (two dealer figures), Odyssey, Sienna and Carnival (destination fees). Each disagreement is in the fact's checkNote.
  - **Model Y:** the price is from a third-party site (Jul 2026).
  - **Maverick:** the base hybrid is confirmed by two sources, contradicted by one.
- **Used cars** use the current model's EPA rating and RepairPal and IIHS data, so treat them as approximate.

### Step 3: cars under $10,000 (`research/budget-*.ts`)

- **Prices** are CarGurus' nationwide average asking prices for each model year (Dec 2026), not transaction prices.
  - The pages state no average mileage, so there is **no price by mileage band**. A pasted listing is compared by model and year only.
- **Failed, so not used:** `b-civic-awd` and `b-civic-seats`. The spec page showed only the coupe, not the sedan.
- **Camry 2010 and 2011 NHTSA stars:** gaps. 2010 is "Not Rated", and 2011 has two records with different ratings. Safety isn't scored when a Camry is on the shortlist.
- **NHTSA complaint and recall counts** come from NHTSA's public API on 2026-12-01. They're shown as numbers; the app doesn't call any year a "problem year" by its own threshold.
- **Seats for Prius, Mazda3, Fit and Elantra** come from AutoPadre, a third-party site.
- **"No AWD" for older FWD models** rests on NHTSA's vehicle description of one version ("FWD").
- **"AWD standard" for the 2011-2013 Subarus:** each fact's URL is NHTSA's listing, but the proof that AWD is standard is Subaru's press kits (2012 Forester and Impreza, 2013 Outback), cited in the check notes. Nothing for the 2011 Outback was fetched.
- **RAV4 2009-2010 seats, and NHTSA stars for the 2010 CR-V and 2009-2010 RAV4:** gaps (NHTSA says "Not Rated").

### Step 3: AWD/4WD as a paid option (`research/awd-options.ts`)

- **Costs** are differences between two Cars.com MSRPs on the same page, measured from the base trim the app prices. For example, Model 3 AWD is +$10,500, because AWD starts at the Premium trim.
- **Maverick and Mazda3 Hatchback:** "AWD available, price not verified". Maverick FWD and AWD are listed at the same price; Mazda3 AWD comes only on a different trim.
- **"No AWD option" (0)** for Civic, Accord, Civic Hatchback and others means Cars.com lists no AWD trim, and some pages show only some trims.
- **Used cars** with optional AWD are shown as "AWD available, price not verified", because used listings mix AWD and FWD.

### Repair reserve (our assumption)

- The app holds back **$1,000** of the budget for any used car. That's our choice, not a sourced figure. The reasons shown are sourced: CarMD's $554 average check-engine fix (2025) and AAA's $103/month upkeep budget.

### Step 4: Pay

- **KBB depreciation curve** (`dep-pct-year-1` to `-5`)
  - The page shows no publication date; asOf is "2026" from the page footer.

- **Edmunds figures** (84-month share, down payment, APR)
  - Source: a financialcontent.com copy of the Edmunds press release; the GlobeNewswire original returned 403.

- **Lease payment** (`experian-lease-payment`, $617 a month)
  - This is the national average lease payment, not a quote for your car, so it overstates leasing a cheaper car and understates a pricier one.
- **Down payment**
  - "About $5,500" is Edmunds' average new-car down payment (an assumption), offered as one answer.

### Step 5: Buy

- **Certified pre-owned** (`cpo-what-it-is`, `cpo-premium`)
  - Source: Cars.com, a marketplace, not an automaker or the FTC; automaker CPO pages returned 403.
  - The $1,206 premium is derived: Cars.com's two averages ($30,650 CPO vs $29,444 uncertified, Oct 2024), subtraction ours.
  - No automaker CPO warranty terms could be fetched, so the app makes no specific warranty claim.
- **`private-vs-dealer-price`**
  - Source: CarGurus (Mar 2025), a qualitative claim with no number.

- **`nhtsa-vehicles-recalled-2024`** (29.3 million vehicles)
  - Source: vehicle-safety.org citing NHTSA; NHTSA's own pages returned 403.

### Before you buy (`research/before-you-buy.ts`)

- **Inspection cost** ($132 to $200): Cars.com, citing RepairPal (Oct 2024).
- **Test-drive checklist:** Kelley Blue Book, an editorial source. No FTC test-drive guidance was found.
- **Illinois:** the RUT-50 private-party tax is verified from tax.illinois.gov.
  - The title fee, registration fee and title-transfer steps are **not verified**: ilsos.gov returned 403 to our fetch tool, and we didn't try to get around it. The app tells people to check ilsos.gov and quotes no fees.
- **NHTSA recall lookup by VIN:** nhtsa.gov returned 403, so the app doesn't cite it. The recall item points to NHTSA's site and quotes only the sourced 2024 recall total.

### Certified pre-owned eligibility (`research/cpo-rules.ts`)

- **Sourced from official pages:**
  - Kia: up to 6 years and 80,000 miles. The page also has an "or" wording; we used the stricter "and".
  - Ford Blue Advantage Gold: under 6 years and 80,000 miles.
  - The fact-checking was done by the same agent that found these facts, not a separate checker.
- **Not sourced, so CPO is never offered for these makes:** Toyota, Honda, Chevrolet, Tesla (official pages returned 403), and Hyundai, Mazda, Subaru (official pages state no age or mileage limits).
- **Typical mileage** for the check is the car's age × KBB's 12,200 miles a year, an estimate.

### "Find it" links (`src/content/car/find.ts`)

- **Cars.com filtered search:** verified on 2026-12-01 with a real example (Toyota Corolla 2011-2013 under $9,000).
  - We drop the ZIP parameter, because we don't collect location.
  - Only single-word model names use the filter. Others (CR-V, F-150, Model 3…) get Cars.com's plain search page plus what to type.
- **CarGurus and Autotrader:** no filter format could be verified (CarGurus uses opaque ids; Autotrader blocked the fetch), so both link to the plain site with what to type.
- **Facebook Marketplace:** the plain vehicles category page, offered for budgets of $10,000 or less.
- **New-car inventory pages:** verified for Hyundai, Subaru, Kia, Ford (dealer locator) and Mazda. Mazda's page showed a maintenance message when fetched.
  - Toyota, Honda, Chevrolet and Tesla returned 403, so those link to the maker's home page.
- **CPO search pages:** Kia and Ford only.

## Looked for, not found (gaps the app works around)

- Average rideshare trip cost and monthly parking cost.
  - Step 1 says rides and rentals aren't priced.
- FTC CARS Rule status (vacated by the 5th Circuit, Jan 2025).
  - No page could be fetched, so the app doesn't mention it.
- Pre-purchase inspection cost and dealer doc fee averages.
  - No credible source was found.
