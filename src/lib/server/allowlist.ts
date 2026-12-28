/**
 * The only upstream requests the proxy will make. Everything else is refused:
 * the client never chooses a host, a path or an unknown parameter.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (value: string) => UUID.test(value);

type Rule = {
  /** ":id" segments must be UUIDs, anything else matches literally */
  path: string;
  version?: "v1" | "v2";
  query?: Record<string, (value: string) => boolean>;
  /** Seconds the answer may be reused */
  ttl: number;
};

const oneOf = (...values: string[]) => (value: string) => values.includes(value);

const RULES: Rule[] = [
  { path: "results/seasons", ttl: 3600 },
  { path: "results/events", query: { seasonUuid: isUuid }, ttl: 300 },
  { path: "results/categories", query: { seasonUuid: isUuid }, ttl: 3600 },
  { path: "results/sessions", query: { eventUuid: isUuid, categoryUuid: isUuid }, ttl: 30 },
  { path: "results/sessions/:id", ttl: 30 },
  { path: "results/session/:id/classification", query: { test: oneOf("true", "false") }, ttl: 15 },
  { path: "results/event/:id/category/:id/grid", ttl: 300 },
  {
    path: "results/world-standings",
    version: "v2",
    query: { season: isUuid, category: isUuid, type: oneOf("rider", "team", "constructor") },
    ttl: 300,
  },
  { path: "riders", ttl: 3600 },
  { path: "riders/:id", ttl: 3600 },
  { path: "timing-gateway/livetiming-lite", ttl: 2 },
];

export type Resolved =
  | { ok: true; version: "v1" | "v2"; path: string; ttl: number }
  | { ok: false; status: 400 | 404 };

export function resolveRequest(segments: string[], params: URLSearchParams): Resolved {
  const rule = RULES.find((r) => {
    const expected = r.path.split("/");
    return (
      expected.length === segments.length &&
      expected.every((part, i) => (part === ":id" ? isUuid(segments[i]) : part === segments[i]))
    );
  });
  if (!rule) return { ok: false, status: 404 };

  const query = rule.query ?? {};
  const given = [...params.keys()];
  const expected = Object.keys(query);
  if (given.length !== expected.length || !expected.every((k) => query[k](params.get(k) ?? ""))) {
    return { ok: false, status: 400 };
  }
  // Rebuilt from validated parts, in a fixed order, so it doubles as cache key
  const search = new URLSearchParams(expected.map((k) => [k, params.get(k)!.toLowerCase()])).toString();
  const path = segments.join("/").toLowerCase() + (search ? `?${search}` : "");
  return { ok: true, version: rule.version ?? "v1", path, ttl: rule.ttl };
}
