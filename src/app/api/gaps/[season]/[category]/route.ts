import { NextResponse } from "next/server";
import { gapOf, type Gaps } from "@/lib/season";
import { isUuid } from "@/lib/server/allowlist";
import { describeError, fetchUpstreamJson, isOutage } from "@/lib/server/upstream";
import type { GrandPrix, Session } from "@/types/motogp";

const PARALLEL = 6;
const FINAL_TTL = 6 * 3600;

/** Events of a season where a category did not run, or whose race was cancelled */
export async function GET(_request: Request, { params }: { params: Promise<{ season: string; category: string }> }) {
  const { season, category } = await params;
  if (!isUuid(season) || !isUuid(category)) return NextResponse.json({ error: "Unsupported request" }, { status: 400 });
  try {
    const events = (await fetchUpstreamJson("v1", `results/events?seasonUuid=${season.toLowerCase()}`, 300)) as GrandPrix[];
    const queue = events.filter((e) => e.status === "FINISHED" && isUuid(e.id));
    const gaps: Gaps = {};
    const worker = async () => {
      for (let event = queue.shift(); event; event = queue.shift()) {
        const path = `results/sessions?eventUuid=${event.id}&categoryUuid=${category.toLowerCase()}`;
        const gap = gapOf((await fetchUpstreamJson("v1", path, FINAL_TTL)) as Session[]);
        if (gap) gaps[event.id] = gap;
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    return NextResponse.json(gaps, { headers: { "Cache-Control": "public, max-age=3600" } });
  } catch (error) {
    console.error("[gaps]", describeError(error));
    return NextResponse.json({ error: "Not available" }, { status: isOutage(error) ? 502 : 404 });
  }
}
