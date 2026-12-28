export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { installDnsFallback } = await import("./lib/server/dns");
  const { upstreamBase } = await import("./lib/server/upstream");
  installDnsFallback([new URL(upstreamBase("v1")).hostname, "photos.motogp.com"]);
  if (process.env.RECORD_LIVE === "off") return;
  const { startRecorder } = await import("./lib/server/recorder");
  startRecorder();
}
