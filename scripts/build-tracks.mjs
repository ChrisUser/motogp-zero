/**
 * Regenerates src/data/tracks.json from OpenStreetMap.
 *
 *   node scripts/build-tracks.mjs            # one Overpass request
 *   node scripts/build-tracks.mjs --cache f  # reuse a saved Overpass response
 *
 * Lengths and direction (from left/right corner counts) are the official ones.
 * `finish` is either an OSM start/finish node, or a point along the main
 * straight read off the official circuit diagram, last corner → turn 1. With
 * neither, the lap starts at an arbitrary point and is marked "unverified".
 * Output © OpenStreetMap contributors, ODbL.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { distance, findLoops, isClockwise, loopLength, startAt } from "./track-geometry.mjs";

const osm = (lat, lon) => ({ source: "osm", point: [lat, lon] });
const diagram = (from, to, at) => ({
  source: "diagram",
  point: [from[0] + (to[0] - from[0]) * at, from[1] + (to[1] - from[1]) * at],
});

/** `pick`: stitched length to choose when the network allows several layouts */
const CIRCUITS = [
  { id: "buriram", match: ["chang"], at: [14.9579, 103.0848], length: 4554, clockwise: true, finish: diagram([14.9575, 103.0869], [14.9596, 103.0823], 0.25) },
  { id: "goiania", match: ["goiania"], at: [-16.7191, -49.1921], length: 3835, clockwise: true, finish: diagram([-16.7221, -49.1903], [-16.7157, -49.1968], 0.36) },
  { id: "cota", match: ["americas"], at: [30.1327, -97.6404], length: 5513, clockwise: false, finish: osm(30.1335348, -97.6422464) },
  { id: "jerez", match: ["jerez"], at: [36.7104, -6.0329], length: 4423, clockwise: true, finish: diagram([36.7073, -6.0313], [36.7123, -6.0339], 0.5) },
  { id: "lemans", match: ["le mans"], at: [47.9567, 0.2074], length: 4185, clockwise: true, finish: osm(47.9498718, 0.2075404) },
  { id: "catalunya", match: ["catalunya", "barcelona"], at: [41.5694, 2.2578], length: 4657, clockwise: true, pick: 4661, finish: osm(41.570986, 2.2620254) },
  { id: "mugello", match: ["mugello"], at: [43.9961, 11.3711], length: 5245, clockwise: true, finish: diagram([43.9942, 11.3694], [44.0, 11.3732], 0.4) },
  { id: "balaton", match: ["balaton"], at: [47.0074, 18.1976], length: 4075, clockwise: false, pick: 4091, finish: diagram([47.0093, 18.2024], [47.0047, 18.1989], 0.34) },
  { id: "brno", match: ["brno"], at: [49.2036, 16.4441], length: 5403, clockwise: true, finish: diagram([49.2021, 16.4483], [49.2044, 16.4399], 0.4) },
  { id: "assen", match: ["assen"], at: [52.9583, 6.5223], length: 4542, clockwise: true, finish: diagram([52.9616, 6.5227], [52.9646, 6.5287], 0.25) },
  { id: "sachsenring", match: ["sachsenring"], at: [50.7898, 12.6954], length: 3671, clockwise: false, finish: diagram([50.7899, 12.6837], [50.7932, 12.6915], 0.28) },
  { id: "silverstone", match: ["silverstone"], at: [52.0693, -1.0214], length: 5900, clockwise: true, pick: 5890, finish: osm(52.0682609, -1.0234867) },
  { id: "aragon", match: ["aragon"], at: [41.0803, -0.2044], length: 5077, clockwise: false, pick: 5068, finish: osm(41.0782894, -0.1978147) },
  { id: "misano", match: ["misano"], at: [43.9614, 12.686], length: 4226, clockwise: true, pick: 4218, finish: osm(43.9621766, 12.6842075) },
  { id: "redbullring", match: ["red bull ring", "spielberg"], at: [47.2197, 14.7651], length: 4348, clockwise: true, pick: 4329, finish: osm(47.2202964, 14.7667292) },
  { id: "motegi", match: ["motegi"], at: [36.532, 140.2254], length: 4801, clockwise: true, finish: diagram([36.5302, 140.2286], [36.5349, 140.2255], 0.55) },
  { id: "mandalika", match: ["mandalika"], at: [-8.8958, 116.3039], length: 4301, clockwise: true, finish: diagram([-8.8962, 116.3016], [-8.8945, 116.308], 0.17) },
  { id: "phillipisland", match: ["phillip island"], at: [-38.5035, 145.235], length: 4448, clockwise: false, finish: diagram([-38.4993, 145.2307], [-38.5063, 145.2337], 0.45) },
  { id: "sepang", match: ["sepang"], at: [2.761, 101.7369], length: 5543, clockwise: true, finish: osm(2.7607601, 101.7383513) },
  { id: "lusail", match: ["lusail", "losail"], at: [25.4863, 51.4529], length: 5380, clockwise: true, finish: osm(25.4890496, 51.4497373) },
  { id: "algarve", match: ["algarve"], at: [37.2315, -8.6302], length: 4592, clockwise: true, pick: 4648, finish: osm(37.2298018, -8.6299791) },
  { id: "valencia", match: ["ricardo tormo", "valencia"], at: [39.4848, -0.6265], length: 4005, clockwise: false, pick: 4000, finish: diagram([39.4825, -0.633], [39.4861, -0.6264], 0.43) },
  { id: "termas", match: ["termas"], at: [-27.5061, -64.915], length: 4806, clockwise: true, finish: null },
  { id: "buddh", match: ["buddh"], at: [28.3487, 77.5331], length: 5010, clockwise: true, finish: null },
];

const RADIUS = 3500;
const NOT_THE_TRACK = /pit ?lane|pit ?exit|pit ?entry|boxen|kart|cart|circuit ?pit/i;

async function loadWays() {
  const cache = process.argv.includes("--cache") ? process.argv[process.argv.indexOf("--cache") + 1] : null;
  if (cache && existsSync(cache)) return JSON.parse(readFileSync(cache, "utf8")).elements;
  const around = CIRCUITS.map((c) => `way["highway"="raceway"](around:${RADIUS},${c.at});`).join("");
  const response = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "circuit-outline-builder/1.0" },
    body: new URLSearchParams({ data: `[out:json][timeout:50];(${around});out tags geom;` }),
  });
  if (!response.ok) throw new Error(`Overpass answered ${response.status}`);
  const text = await response.text();
  if (cache) writeFileSync(cache, text);
  return JSON.parse(text).elements;
}

/** Local metres, x east / y south, so the client can draw without projecting */
function project(points) {
  const [lat0, lon0] = points[0];
  const k = Math.cos((lat0 * Math.PI) / 180);
  const m = (6371000 * Math.PI) / 180;
  return points.map(([lat, lon]) => [Math.round((lon - lon0) * k * m), Math.round((lat0 - lat) * m)]);
}

const elements = (await loadWays()).filter((e) => e.type === "way" && e.geometry?.length > 1);
const tracks = [];
for (const c of CIRCUITS) {
  const ways = elements
    .filter((w) => !NOT_THE_TRACK.test(w.tags?.name ?? "") && !["pit_lane", "escape"].includes(w.tags?.raceway))
    .map((w) => w.geometry.map((g) => [g.lat, g.lon]))
    .filter((g) => g.some((p) => distance(p, c.at) < RADIUS));
  const loops = findLoops(ways, c.length);
  if (loops.length === 0) {
    console.warn(`✗ ${c.id}: no loop of ${c.length} m among ${ways.length} ways, skipped`);
    continue;
  }
  const loop = c.pick
    ? loops.reduce((a, b) => (Math.abs(b.length - c.pick) < Math.abs(a.length - c.pick) ? b : a))
    : loops[0];
  let points = isClockwise(loop.points) === c.clockwise ? loop.points : [...loop.points].reverse();
  const finish = c.finish ?? { source: "unverified", point: points[0] };
  const { points: lap, offset } = startAt(points, finish.point);
  points = lap;
  if (offset > 40) console.warn(`! ${c.id}: finish is ${offset.toFixed(0)} m off the outline`);
  const length = loopLength(points);
  console.log(
    `✓ ${c.id.padEnd(14)} ${length.toFixed(0)} m (official ${c.length}, ${(((length - c.length) / c.length) * 100).toFixed(1)}%), finish: ${finish.source}`,
  );
  tracks.push({ id: c.id, match: c.match, lengthM: c.length, finish: finish.source, points: project(points) });
}
writeFileSync(new URL("../src/data/tracks.json", import.meta.url), JSON.stringify(tracks) + "\n");
