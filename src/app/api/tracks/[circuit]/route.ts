import { NextRequest, NextResponse } from "next/server";
import { CIRCUIT_COORDS } from "@/lib/constants";

const OVERPASS_URL = "https://overpass-api.de/api/interpreter";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ circuit: string }> },
) {
  const { circuit } = await params;
  const coords = CIRCUIT_COORDS[circuit];

  if (!coords) {
    return NextResponse.json(
      { error: `Unknown circuit: ${circuit}` },
      { status: 404 },
    );
  }

  const query = `[out:json][timeout:25];way["highway"="raceway"](around:3000,${coords.lat},${coords.lon});out geom;`;

  try {
    const res = await fetch(OVERPASS_URL, {
      method: "POST",
      body: `data=${encodeURIComponent(query)}`,
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: "Overpass API error" },
        { status: 502 },
      );
    }

    const data = await res.json();

    // Pick the longest way (most likely the main circuit - per C-003)
    const ways = (data.elements ?? []).filter(
      (el: { type: string }) => el.type === "way",
    );

    if (ways.length === 0) {
      return NextResponse.json({ error: "No track data found" }, { status: 404 });
    }

    const longest = ways.reduce(
      (
        best: { geometry: { lat: number; lon: number }[] },
        way: { geometry: { lat: number; lon: number }[] },
      ) => (way.geometry?.length > (best.geometry?.length ?? 0) ? way : best),
      ways[0],
    );

    const coordinates = (longest.geometry ?? []).map(
      (p: { lat: number; lon: number }) => [p.lat, p.lon],
    );

    return NextResponse.json(
      { circuit, coordinates },
      {
        headers: {
          "Cache-Control": "max-age=86400, s-maxage=86400",
        },
      },
    );
  } catch {
    return NextResponse.json(
      { error: "Failed to fetch track data" },
      { status: 502 },
    );
  }
}
