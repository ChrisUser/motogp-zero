/** Pure geometry used by build-tracks.mjs: stitches OSM ways into a closed lap. */

const RAD = Math.PI / 180;

/** Metres between two [lat, lon] points (flat-earth, fine at circuit scale) */
export function distance(a, b) {
  return (
    6371000 *
    Math.hypot((b[1] - a[1]) * RAD * Math.cos(((a[0] + b[0]) / 2) * RAD), (b[0] - a[0]) * RAD)
  );
}

function heading(a, b) {
  return Math.atan2((b[1] - a[1]) * Math.cos(a[0] * RAD), b[0] - a[0]);
}

/** Signed heading change at b, in radians. Positive = right-hander. */
export function turnAngle(a, b, c) {
  let t = heading(b, c) - heading(a, b);
  while (t > Math.PI) t -= 2 * Math.PI;
  while (t < -Math.PI) t += 2 * Math.PI;
  return t;
}

export function loopLength(points) {
  return points.reduce((sum, p, i) => sum + distance(p, points[(i + 1) % points.length]), 0);
}

export function isClockwise(points) {
  const n = points.length;
  let total = 0;
  for (let i = 0; i < n; i++) total += turnAngle(points[(i + n - 1) % n], points[i], points[(i + 1) % n]);
  return total > 0;
}

const key = (p) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`;

/**
 * Every closed loop in the way network whose length is within `tolerance` of
 * the official one, smoothest first. `ways` is an array of [lat, lon][].
 */
export function findLoops(ways, officialLength, tolerance = 0.02) {
  const coords = new Map();
  const adj = new Map();
  const link = (a, b, d) => {
    if (!adj.has(a)) adj.set(a, new Map());
    adj.get(a).set(b, d);
  };
  for (const way of ways) {
    for (let i = 1; i < way.length; i++) {
      const [a, b] = [key(way[i - 1]), key(way[i])];
      if (a === b) continue;
      coords.set(a, way[i - 1]).set(b, way[i]);
      const d = distance(way[i - 1], way[i]);
      link(a, b, d);
      link(b, a, d);
    }
  }
  // Dead ends (escape roads, paddock links) can never be part of a lap.
  for (let changed = true; changed; ) {
    changed = false;
    for (const [node, next] of [...adj]) {
      if (next.size >= 2) continue;
      for (const other of next.keys()) adj.get(other)?.delete(node);
      adj.delete(node);
      changed = true;
    }
  }

  const junctions = new Set([...adj].filter(([, next]) => next.size > 2).map(([n]) => n));
  const walk = (from, first) => {
    const path = [from, first];
    let length = adj.get(from).get(first);
    while (!junctions.has(path.at(-1)) && path.at(-1) !== from) {
      const [node, prev] = [path.at(-1), path.at(-2)];
      const next = [...adj.get(node).keys()].find((n) => n !== prev);
      if (!next) return null;
      length += adj.get(node).get(next);
      path.push(next);
    }
    return { path, length };
  };
  const angle = (a, b, c) => Math.abs(turnAngle(coords.get(a), coords.get(b), coords.get(c)));
  const loops = [];
  const accept = (path, length, sharpness) => {
    if (Math.abs(length - officialLength) / officialLength <= tolerance) {
      loops.push({ points: path.map((n) => coords.get(n)), length, sharpness });
    }
  };

  // Stand-alone rings without junctions
  const seen = new Set();
  for (const node of adj.keys()) {
    if (seen.has(node) || junctions.has(node)) continue;
    const ring = walk(node, adj.get(node).keys().next().value);
    if (!ring) continue;
    ring.path.forEach((n) => seen.add(n));
    if (ring.path.at(-1) === node) accept(ring.path.slice(0, -1), ring.length, 0);
  }

  const edges = new Map(
    [...junctions].map((j) => [j, [...adj.get(j).keys()].map((n) => walk(j, n)).filter(Boolean)]),
  );
  const MAX_ANGLE = 1; // a racing line never turns ~60° at a single junction
  let budget = 400_000;
  const search = (start, path, length, used, sharpness) => {
    for (const edge of edges.get(path.at(-1))) {
      if (--budget < 0 || length + edge.length > officialLength * (1 + tolerance)) continue;
      const bend = path.length > 1 ? angle(path.at(-2), path.at(-1), edge.path[1]) : 0;
      if (bend > MAX_ANGLE) continue;
      const end = edge.path.at(-1);
      if (end === start) {
        const lap = [...path, ...edge.path.slice(1, -1)];
        const closing = angle(edge.path.at(-2), start, lap[1]);
        if (closing <= MAX_ANGLE) accept(lap, length + edge.length, sharpness + bend + closing);
      } else if (!used.has(end)) {
        search(start, [...path, ...edge.path.slice(1)], length + edge.length, new Set(used).add(end), sharpness + bend);
      }
    }
  };
  for (const j of junctions) search(j, [j], 0, new Set([j]), 0);
  return loops.sort((a, b) => a.sharpness - b.sharpness);
}

/** Runs of the lap that barely change heading, longest first */
export function straights(points, maxBend = 0.14) {
  const n = points.length;
  const at = (i) => points[((i % n) + n) % n];
  const bends = points.map((_, i) => Math.abs(turnAngle(at(i - 1), at(i), at(i + 1))));
  const runs = [];
  for (let i = 0; i < n; i++) {
    let length = 0;
    let bend = 0;
    let j = i;
    while (j - i < n) {
      length += distance(at(j), at(j + 1));
      j++;
      bend += bends[j % n];
      if (bend > maxBend) break;
    }
    runs.push({ from: i, to: j, length });
  }
  runs.sort((a, b) => b.length - a.length);
  const kept = [];
  for (const run of runs) {
    const overlaps = kept.some((k) => {
      const inside = (i) => (((i - k.from) % n) + n) % n < k.to - k.from;
      return inside(run.from) || inside(run.to - 1);
    });
    if (!overlaps) kept.push(run);
  }
  return kept;
}

/** Re-start the loop at the point of the lap closest to `target`, inserting it. */
export function startAt(points, target) {
  let best = { d: Infinity };
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    const k = Math.cos(a[0] * RAD);
    const [dx, dy] = [(b[1] - a[1]) * k, b[0] - a[0]];
    const t = Math.max(0, Math.min(1, ((target[1] - a[1]) * k * dx + (target[0] - a[0]) * dy) / (dx * dx + dy * dy)));
    const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const d = distance(p, target);
    if (d < best.d) best = { d, i, p };
  });
  const after = best.i + 1;
  return { offset: best.d, points: [best.p, ...points.slice(after), ...points.slice(0, after)] };
}
