export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.RECORD_LIVE === "off") return;
  const { startRecorder } = await import("./lib/server/recorder");
  startRecorder();
}
