export type Point = [x: number, y: number];

export interface Track {
  id: string;
  /** Lower-case, accent-free fragments of the circuit name */
  match: string[];
  lengthM: number;
  /** Where the finish-line position comes from */
  finish: "osm" | "diagram" | "unverified";
  /** Closed lap in metres, from the finish line in the direction of travel */
  points: Point[];
}

const plain = (name: string) =>
  name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function matchTrack(tracks: Track[], circuitName: string): Track | null {
  const name = plain(circuitName);
  return tracks.find((t) => t.match.some((m) => name.includes(m))) ?? null;
}

export async function findTrack(circuitName: string): Promise<Track | null> {
  const { default: tracks } = await import("@/data/tracks.json");
  return matchTrack(tracks as unknown as Track[], circuitName);
}

export interface TrackPath {
  points: Point[];
  /** Distance from the start at each vertex; one extra entry closes the lap */
  distance: number[];
  bounds: { minX: number; minY: number; width: number; height: number };
}

export function trackPath(points: Point[]): TrackPath {
  const distance = [0];
  points.forEach(([x, y], i) => {
    const [nx, ny] = points[(i + 1) % points.length];
    distance.push(distance[i] + Math.hypot(nx - x, ny - y));
  });
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [minX, minY] = [Math.min(...xs), Math.min(...ys)];
  return { points, distance, bounds: { minX, minY, width: Math.max(...xs) - minX, height: Math.max(...ys) - minY } };
}

/** Point at a fraction of the lap; wraps around in both directions */
export function pointAt({ points, distance }: TrackPath, fraction: number): Point {
  const target = (((fraction % 1) + 1) % 1) * distance[points.length];
  let low = 0;
  let high = points.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (distance[middle] <= target) low = middle;
    else high = middle - 1;
  }
  const [a, b] = [points[low], points[(low + 1) % points.length]];
  const span = distance[low + 1] - distance[low];
  const t = span === 0 ? 0 : (target - distance[low]) / span;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}
