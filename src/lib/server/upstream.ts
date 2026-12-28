/** Server-side access to the MotoGP services: base URLs, timeouts, cache. */

const DEFAULT_BASE = "https://api.motogp.pulselive.com/motogp/v1";

/** MOTOGP_API_BASE_URL points at v1; v2 is its sibling on the same host. */
export function upstreamBase(version: "v1" | "v2", configured = process.env.MOTOGP_API_BASE_URL): string {
  const url = new URL(configured || DEFAULT_BASE);
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Unsupported upstream protocol");
  const path = url.pathname.replace(/\/+$/, "").replace(/\/v\d+$/, "");
  return `${url.origin}${path}/${version}`;
}

export class UpstreamError extends Error {
  constructor(public status: number) {
    super(`Upstream answered ${status}`);
  }
}

/** The upstream is down or unreachable, as opposed to refusing the request */
export const isOutage = (error: unknown) => !(error instanceof UpstreamError) || error.status >= 500;

/** One line for the log: outages repeat, and stack traces say nothing about them */
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const cause = error.cause as { code?: string } | undefined;
  return cause?.code ? `${error.message} (${cause.code})` : error.message;
}

/** Name lookups can fail for a few seconds at a time: spread the attempts */
const BACKOFF_MS = [300, 1500, 3000];

/** fetch with a timeout, trying again only when the network itself fails */
export async function fetchWithRetry(
  url: string,
  init: RequestInit = {},
  { timeoutMs = 10_000, backoff = BACKOFF_MS }: { timeoutMs?: number; backoff?: number[] } = {},
): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
    } catch (error) {
      const timedOut = error instanceof DOMException && error.name === "TimeoutError";
      if (attempt >= backoff.length || timedOut) throw error;
      await new Promise((resolve) => setTimeout(resolve, backoff[attempt]));
    }
  }
}

const MAX_STALE_MS = 24 * 3_600_000;

/** Bounded TTL cache that also shares requests already in flight */
export class TtlCache<T> {
  private entries = new Map<string, { value: T; expires: number }>();
  private pending = new Map<string, Promise<T>>();

  constructor(private maxEntries: number) {}

  /** With `staleIfError`, an expired value beats no value during an outage */
  async get(key: string, ttlSeconds: number, load: () => Promise<T>, staleIfError = false): Promise<T> {
    const hit = this.entries.get(key);
    if (hit && hit.expires > Date.now()) return hit.value;

    let request = this.pending.get(key);
    if (!request) {
      request = load()
        .then((value) => {
          this.entries.delete(key);
          this.entries.set(key, { value, expires: Date.now() + ttlSeconds * 1000 });
          // Maps iterate in insertion order: the first key is the oldest
          while (this.entries.size > this.maxEntries) this.entries.delete(this.entries.keys().next().value!);
          return value;
        })
        .finally(() => this.pending.delete(key));
      this.pending.set(key, request);
    }
    try {
      return await request;
    } catch (error) {
      if (staleIfError && hit && isOutage(error) && Date.now() - hit.expires < MAX_STALE_MS) return hit.value;
      throw error;
    }
  }
}

const jsonCache = new TtlCache<unknown>(300);
export const LIVE_PATH = "timing-gateway/livetiming-lite";

export function fetchUpstreamJson(version: "v1" | "v2", path: string, ttl: number): Promise<unknown> {
  // An old live reading would pass for the current one: fail quickly instead
  const live = path === LIVE_PATH;
  return jsonCache.get(
    `${version}/${path}`,
    ttl,
    async () => {
      const response = await fetchWithRetry(
        `${upstreamBase(version)}/${path}`,
        { headers: { Accept: "application/json", "User-Agent": "MotoGPZero/1.0" } },
        live ? { timeoutMs: 5000, backoff: [500] } : {},
      );
      if (!response.ok) throw new UpstreamError(response.status);
      return response.json();
    },
    !live,
  );
}
