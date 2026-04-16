import { NextRequest, NextResponse } from "next/server";

const UPSTREAM =
  process.env.MOTOGP_API_BASE_URL ??
  "https://api.motogp.pulselive.com/motogp/v1";

/** Cache durations per path prefix */
function getCacheDuration(path: string): number {
  if (path.includes("livetiming-lite")) return 1;
  if (path.includes("/classification")) return 10;
  if (path.includes("/sessions")) return 10;
  if (path.includes("/events") || path.includes("/categories") || path.includes("/standings")) return 60;
  if (path.includes("/seasons") || path.includes("/riders")) return 300;
  return 60;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ endpoint: string[] }> },
) {
  const { endpoint } = await params;
  const path = endpoint.join("/");
  const search = request.nextUrl.searchParams.toString();
  const upstreamUrl = `${UPSTREAM}/${path}${search ? `?${search}` : ""}`;

  if (process.env.NODE_ENV === "development") {
    console.log(`[motogp-proxy] ${upstreamUrl}`);
  }

  try {
    const upstream = await fetch(upstreamUrl, {
      headers: {
        Accept: "application/json",
        "User-Agent": "MotoGPZero/1.0",
      },
    });

    if (!upstream.ok) {
      if (upstream.status >= 500) {
        return NextResponse.json(
          { error: "Upstream API error" },
          { status: 502 },
        );
      }
      return NextResponse.json(
        { error: `Upstream returned ${upstream.status}` },
        { status: upstream.status },
      );
    }

    const data = await upstream.json();
    const maxAge = getCacheDuration(path);

    return NextResponse.json(data, {
      headers: {
        "Cache-Control":
          maxAge === 1
            ? "max-age=0, s-maxage=1"
            : `max-age=${maxAge}, s-maxage=${maxAge}`,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to reach upstream API" },
      { status: 502 },
    );
  }
}
