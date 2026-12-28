import { describe, expect, it, vi } from "vitest";
import { resolveRequest } from "@/lib/server/allowlist";
import { fetchWithRetry, TtlCache, upstreamBase, UpstreamError } from "@/lib/server/upstream";

const ID = "64959be5-20eb-4477-8a6d-ae6cad3463f8";
const resolve = (path: string, query = "") => resolveRequest(path.split("/"), new URLSearchParams(query));

describe("proxy allowlist", () => {
  it("accepts the requests the app makes", () => {
    expect(resolve("results/seasons")).toMatchObject({ ok: true, version: "v1", path: "results/seasons" });
    expect(resolve(`results/session/${ID}/classification`, "test=false")).toMatchObject({ ok: true });
    expect(resolve("results/world-standings", `type=rider&category=${ID}&season=${ID}`)).toMatchObject({
      ok: true, version: "v2", path: `results/world-standings?season=${ID}&category=${ID}&type=rider`,
    });
  });

  it.each([
    ["admin/users", ""],
    ["results/seasons/..", ""],
    ["../v2/secret", ""],
    ["results/session/..%2f..%2fx/classification", "test=false"],
    [`riders/${ID}/extra`, ""],
    ["riders/123", ""],
  ])("refuses unknown path %s", (path, query) => {
    expect(resolve(path, query)).toEqual({ ok: false, status: 404 });
  });

  it.each([
    ["results/events", ""],
    ["results/events", "seasonUuid=1"],
    ["results/events", `seasonUuid=${ID}&debug=1`],
    ["results/events", `seasonUuid=${ID}&seasonUuid=${ID}`],
    ["results/seasons", "x=1"],
    ["results/world-standings", `season=${ID}&category=${ID}&type=admin`],
  ])("refuses bad query %s?%s", (path, query) => {
    expect(resolve(path, query)).toEqual({ ok: false, status: 400 });
  });
});

describe("upstream base", () => {
  it("derives v2 next to the configured v1", () => {
    expect(upstreamBase("v2", "https://example.test/motogp/v1/")).toBe("https://example.test/motogp/v2");
    expect(upstreamBase("v1", "https://example.test/motogp/v1")).toBe("https://example.test/motogp/v1");
    expect(() => upstreamBase("v1", "file:///etc/passwd")).toThrow();
  });
});

describe("fetchWithRetry", () => {
  it("rides out failed name lookups, then gives up", async () => {
    const lookup = Object.assign(new TypeError("fetch failed"), { cause: { code: "ENOTFOUND" } });
    const fetchMock = vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(lookup).mockRejectedValueOnce(lookup).mockResolvedValue(new Response("ok"));
    expect(await (await fetchWithRetry("https://x.test", {}, { backoff: [1, 1] })).text()).toBe("ok");
    fetchMock.mockReset().mockRejectedValue(lookup);
    await expect(fetchWithRetry("https://x.test", {}, { backoff: [1] })).rejects.toThrow("fetch failed");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    fetchMock.mockRestore();
  });
});

describe("TtlCache", () => {
  it("shares requests in flight, expires and stays bounded", async () => {
    vi.useFakeTimers();
    const cache = new TtlCache<number>(2);
    const load = vi.fn(async () => 1);
    await Promise.all([cache.get("a", 10, load), cache.get("a", 10, load)]);
    expect(load).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(11_000);
    await cache.get("a", 10, load);
    expect(load).toHaveBeenCalledTimes(2);
    await cache.get("b", 10, load);
    await cache.get("c", 10, load);
    await cache.get("a", 10, load);
    expect(load).toHaveBeenCalledTimes(5);
    vi.useRealTimers();
  });

  it("does not remember failures", async () => {
    const cache = new TtlCache<number>(2);
    await expect(cache.get("a", 10, () => Promise.reject(new Error("x")))).rejects.toThrow();
    await expect(cache.get("a", 10, async () => 5)).resolves.toBe(5);
  });

  it("serves an expired value during an outage only when allowed", async () => {
    vi.useFakeTimers();
    const cache = new TtlCache<number>(5);
    await cache.get("a", 10, async () => 1);
    vi.advanceTimersByTime(60_000);
    const down = () => Promise.reject(new TypeError("fetch failed"));
    await expect(cache.get("a", 10, down, true)).resolves.toBe(1);
    await expect(cache.get("a", 10, down)).rejects.toThrow();
    await expect(cache.get("a", 10, () => Promise.reject(new UpstreamError(404)), true)).rejects.toThrow();
    await expect(cache.get("a", 10, () => Promise.reject(new UpstreamError(503)), true)).resolves.toBe(1);
    vi.useRealTimers();
  });
});
