// Outbound links: built only for a fixed allowlist of domains, from validated model data, with every
// parameter encoded by URL/URLSearchParams. No affiliate or tracking parameters, ever.

/**
 * Exact hostnames we link to: only the hosts the links in content/car/find.ts actually use. No
 * subdomain wildcards, so redirectors on the same registrable domain (l.facebook.com, click.*, ...)
 * can never pass, either in a link we build or in a listing URL someone pastes.
 */
export const ALLOWED_HOSTS = [
  "www.cars.com",
  "www.cargurus.com",
  "www.autotrader.com",
  "www.facebook.com",
  "www.toyota.com",
  "automobiles.honda.com",
  "www.hyundaiusa.com",
  "www.mazdausa.com",
  "www.subaru.com",
  "www.kia.com",
  "www.ford.com",
  "www.chevrolet.com",
  "www.tesla.com",
] as const;

export const MAX_LISTING_URL = 500;

export function allowedHost(host: string): boolean {
  return (ALLOWED_HOSTS as readonly string[]).includes(host.toLowerCase());
}

/**
 * A listing URL the person pasted: kept only if it's https, on an allowed host, has no embedded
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
