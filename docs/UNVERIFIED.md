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

## Looked for, not found (gaps the app works around)

- Average rideshare trip cost and monthly parking cost.
  - Step 1 says rides and rentals aren't priced.
- FTC CARS Rule status (vacated by the 5th Circuit, Jan 2025).
  - No page could be fetched, so the app doesn't mention it.
- Pre-purchase inspection cost and dealer doc fee averages.
  - No credible source was found.
