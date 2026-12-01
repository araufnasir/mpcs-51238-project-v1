// Outbound links: built only for a fixed allowlist of domains, from validated model data, with every
// parameter encoded by URL/URLSearchParams. No affiliate or tracking parameters, ever.

/** Registrable domains we link to. A host matches if it is the domain or a subdomain of it. */
export const ALLOWED_DOMAINS = [
  "cargurus.com",
  "cars.com",
  "autotrader.com",
  "facebook.com",
  "toyota.com",
  "toyotacertified.com",
  "honda.com",
  "hondacertified.com",
  "hyundaiusa.com",
  "mazdausa.com",
  "subaru.com",
  "kia.com",
  "ford.com",
  "chevrolet.com",
  "tesla.com",
] as const;

export const MAX_LISTING_URL = 500;

export function allowedHost(host: string): boolean {
  const h = host.toLowerCase();
  return ALLOWED_DOMAINS.some((d) => h === d || h.endsWith(`.${d}`));
}

/**
 * A listing URL the person pasted: kept only if it's https, on an allowed domain, has no embedded
 * credentials, and is at most 500 characters. Returns the normalized URL, or null to reject it.
 */
export function validateListingUrl(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const raw = input.trim();
  if (raw === "" || raw.length > MAX_LISTING_URL) return null;
  // Control characters and whitespace inside a URL are never legitimate here.
  if (/[\u0000-\u001f\u007f\s]/.test(raw)) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (url.port && url.port !== "443") return null;
  if (!allowedHost(url.hostname)) return null;
  const out = url.toString();
  return out.length <= MAX_LISTING_URL ? out : null;
}

/** Build https://<host><path>?<params> safely; throws if the host isn't allowed. */
export function buildUrl(host: string, path: string, params: Record<string, string | number | undefined> = {}): string {
  if (!allowedHost(host)) throw new Error(`Host not allowed: ${host}`);
  if (!path.startsWith("/")) throw new Error("Path must start with /");
  const url = new URL(`https://${host}`);
  url.pathname = path; // URL encodes path characters
  for (const [k, v] of Object.entries(params)) if (v !== undefined) url.searchParams.set(k, String(v));
  if (url.hostname !== host || url.protocol !== "https:") throw new Error("URL changed host");
  return url.toString();
}
