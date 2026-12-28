import { NextResponse } from "next/server";
import { hasLaps } from "@/lib/laps";
import { isUuid } from "@/lib/server/allowlist";
import { getRecording } from "@/lib/server/recorder";

export async function GET(_request: Request, { params }: { params: Promise<{ session: string }> }) {
  const { session } = await params;
  if (!isUuid(session)) return NextResponse.json({ error: "Invalid session" }, { status: 400 });
  const found = await getRecording(session.toLowerCase());
  // null, not 404: "nothing recorded" is the normal answer for most sessions
  return NextResponse.json(found && hasLaps(found.recording) ? found.recording : null, {
    headers: { "Cache-Control": "no-store" },
  });
}
