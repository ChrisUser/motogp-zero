import { NextRequest, NextResponse } from "next/server";
import { resolveRequest } from "@/lib/server/allowlist";
import { describeError, fetchUpstreamJson, UpstreamError } from "@/lib/server/upstream";

export async function GET(request: NextRequest, { params }: { params: Promise<{ endpoint: string[] }> }) {
  const { endpoint } = await params;
  const target = resolveRequest(endpoint, request.nextUrl.searchParams);
  if (!target.ok) {
    return NextResponse.json({ error: "Unsupported request" }, { status: target.status });
  }
  try {
    const data = await fetchUpstreamJson(target.version, target.path, target.ttl);
    return NextResponse.json(data, { headers: { "Cache-Control": `public, max-age=${target.ttl}` } });
  } catch (error) {
    if (error instanceof UpstreamError && error.status >= 400 && error.status < 500 && error.status !== 429) {
      return NextResponse.json({ error: "Not available" }, { status: 404 });
    }
    console.error("[motogp]", target.path, describeError(error));
    return NextResponse.json({ error: "MotoGP data is unreachable" }, { status: 502 });
  }
}
