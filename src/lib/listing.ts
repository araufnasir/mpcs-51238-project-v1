// Quick check of a pasted private-sale listing. Plain code only: no AI, no network calls.
// The text is untrusted: it is never rendered (we only ever show the numbers and flags we extract),
// never sent anywhere, and never stored. Only the extracted, clamped values are saved.

export const MAX_LISTING = 5000;

export const LISTING_FLAGS = [
  "salvage",
  "rebuilt",
  "lien",
  "no-title",
  "pressure",
  "deposit",
  "gift-card",
  "wire",
  "no-viewing",
  "far-below",
] as const;
export type ListingFlag = (typeof LISTING_FLAGS)[number];

export type ListingFacts = {
  price?: number;
  year?: number;
  mileage?: number;
  model?: string; // a known model id, if the text names one
  flags: ListingFlag[];
};

export const LIMITS = {
  price: { min: 100, max: 200_000 },
  year: { min: 1980, max: 2027 },
  mileage: { min: 0, max: 500_000 },
} as const;

/** A number inside its limits, rounded; anything else is dropped (never clamped to a made-up edge). */
export function inRange(n: unknown, key: keyof typeof LIMITS): number | undefined {
  if (typeof n !== "number" || !Number.isFinite(n)) return undefined;
  const { min, max } = LIMITS[key];
  return n >= min && n <= max ? Math.round(n) : undefined;
}

const WORDS: [Exclude<ListingFlag, "far-below">, RegExp][] = [
  ["salvage", /\bsalvage(d)?\b/i],
  ["rebuilt", /\b(rebuilt|reconstructed|rebuild title)\b/i],
  ["lien", /\blien(s|holder)?\b/i],
  ["no-title", /\b(no title|without (a )?title|title (is )?(missing|lost)|lost title|don'?t have the title|title pending)\b/i],
  ["pressure", /\b(must go today|today only|gone today|first come,? first serve|won'?t last|act fast|need (it )?gone|must sell today)\b/i],
  ["deposit", /\b(deposit|hold it for you|reserve it)\b/i],
  ["gift-card", /\b(gift ?cards?|itunes card|steam card|google play card)\b/i],
  ["wire", /\b(wire (transfer|the money|me)|western union|moneygram|bank wire)\b/i],
  [
    "no-viewing",
    /\b(can'?t meet|cannot meet|no viewings?|not available to (see|view)|ship(ping)? only|i'?m (overseas|deployed|out of (the )?(country|town))|will ship it|escrow)\b/i,
  ],
];

const toNumber = (s: string) => Number(s.replace(/,/g, ""));

export type ParseResult = { ok: true; facts: ListingFacts } | { ok: false; error: string };

/**
 * Extract asking price, year, mileage, a model and red-flag wording from pasted text.
 * `models` maps model ids to a word pattern, e.g. { corolla: /\bcorolla\b/i }.
 */
export function parseListing(text: unknown, models: Record<string, RegExp> = {}): ParseResult {
  if (typeof text !== "string" || text.trim() === "") return { ok: false, error: "Paste the listing text first." };
  if (text.length > MAX_LISTING) return { ok: false, error: `That's too long: paste up to ${MAX_LISTING.toLocaleString("en-US")} characters.` };

  // Work on plain text only: tags and entities are treated as characters, never interpreted.
  const t = text.replace(/\s+/g, " ");

  // Mileage first, so "120,000 miles" isn't mistaken for a price.
  let mileage: number | undefined;
  const mi = t.match(/(\d{1,3}(?:,\d{3})+|\d{1,6})(\.\d)?\s*(k)?\s*(miles|mi\b|mileage|odometer)/i) ??
    t.match(/(?:mileage|odometer|miles)\s*[:\-]?\s*(\d{1,3}(?:,\d{3})+|\d{1,6})(\.\d)?\s*(k)?/i);
  if (mi) mileage = inRange((toNumber(mi[1]) + (mi[2] ? Number(mi[2]) : 0)) * (mi[3] ? 1000 : 1), "mileage");

  let price: number | undefined;
  const pr =
    t.match(/\$\s?(\d{1,3}(?:,\d{3})+|\d{3,6})(\.\d{1,2})?(?!\s*(k\b|miles|mi\b))/i) ??
    t.match(/\$\s?(\d{1,3}(?:\.\d)?)\s*k\b/i) ??
    t.match(/\b(?:asking|price|obo|firm)\b\s*[:\-]?\s*\$?\s?(\d{1,3}(?:,\d{3})+|\d{3,6})/i);
  if (pr) {
    const raw = pr[0].toLowerCase().includes("k") && !/,/.test(pr[1]) && Number(pr[1]) < 1000 ? Number(pr[1]) * 1000 : toNumber(pr[1]);
    price = inRange(raw, "price");
  }

  const yr = t.match(/\b(19[89]\d|20[0-2]\d)\b/);
  const year = yr ? inRange(Number(yr[1]), "year") : undefined;

  const model = Object.entries(models).find(([, re]) => re.test(t))?.[0];
  const flags = WORDS.filter(([, re]) => re.test(t)).map(([f]) => f);
  return { ok: true, facts: { price, year, mileage, model, flags } };
}

export type Comparison = "below" | "within" | "above";

/** Our stated rule: within 15% of the sourced average is "within"; more than 30% below is a red flag. */
export const WITHIN = 0.15;
export const FAR_BELOW = 0.3;

export function compareToAverage(price: number, average: number): { result: Comparison; farBelow: boolean } {
  const ratio = price / average;
  return {
    result: ratio < 1 - WITHIN ? "below" : ratio > 1 + WITHIN ? "above" : "within",
    farBelow: ratio < 1 - FAR_BELOW,
  };
}

const FLAG_TEXT: Record<ListingFlag, { label: string; ask: string }> = {
  salvage: { label: "Says salvage", ask: "Is the title branded salvage? Can I see it?" },
  rebuilt: { label: "Says rebuilt", ask: "What was the damage, and who rebuilt it? Do you have the repair records?" },
  lien: { label: "Mentions a lien", ask: "Is there a loan on the car? How will the lien be released before I pay?" },
  "no-title": { label: "No title in hand", ask: "Is the title in your name and in your hands today?" },
  pressure: { label: "Pressure to decide fast", ask: "Can I take a day to have it inspected before deciding?" },
  deposit: { label: "Asks for a deposit", ask: "Can I see the car before paying anything?" },
  "gift-card": { label: "Mentions gift cards", ask: "Gift cards aren't a way to pay for a car. Can we pay at my bank instead?" },
  wire: { label: "Mentions a wire transfer", ask: "Can we meet at my bank and pay there, instead of wiring money?" },
  "no-viewing": { label: "Seller can't meet in person", ask: "When can I see and test-drive it in person?" },
  "far-below": { label: "Price far below the usual range", ask: "Why is it priced so far below similar cars?" },
};

export function flagLabel(f: ListingFlag) {
  return FLAG_TEXT[f].label;
}

/** Questions to ask the seller: one per flag, then the ones worth asking every private seller. */
export function sellerQuestions(flags: ListingFlag[]): string[] {
  const always = [
    "Can my mechanic inspect it before I buy?",
    "Is the title in your name, with no liens?",
    "Has it been in an accident or a flood?",
    "Can we meet at my bank to pay and sign the title?",
  ];
  const specific = flags.map((f) => FLAG_TEXT[f].ask);
  return [...new Set([...specific, ...always])].slice(0, 6);
}
