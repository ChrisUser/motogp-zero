import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseRecording, type Recording } from "@/lib/laps";
import { isUuid } from "./allowlist";

const MAX_BYTES = 2 * 1024 * 1024;

const directory = () =>
  path.join(/* turbopackIgnore: true */ process.env.DATA_DIR || path.join(process.cwd(), "data"), "laps");

function fileFor(sessionId: string): string {
  if (!isUuid(sessionId)) throw new Error("Invalid session id");
  return path.join(directory(), `${sessionId.toLowerCase()}.json`);
}

export async function readRecording(sessionId: string): Promise<Recording | null> {
  const file = fileFor(sessionId);
  try {
    if ((await stat(file)).size > MAX_BYTES) return null;
    return parseRecording(JSON.parse(await readFile(file, "utf8")), sessionId.toLowerCase());
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") console.error("[laps] cannot read", file, error);
    return null;
  }
}

/** Written aside and renamed, so a crash never leaves half a file */
export async function writeRecording(recording: Recording): Promise<void> {
  const file = fileFor(recording.sessionId);
  const text = JSON.stringify(recording);
  if (text.length > MAX_BYTES) throw new Error("Recording too large");
  await mkdir(directory(), { recursive: true });
  await writeFile(`${file}.tmp`, text);
  await rename(`${file}.tmp`, file);
}
