/** Convert lat/lon coordinates to canvas-space x/y, normalised to fit within given width/height */
export function geoToCanvas(
  coords: [number, number][],
  width: number,
  height: number,
  padding = 40,
): { x: number; y: number }[] {
  if (coords.length === 0) return [];

  const lats = coords.map((c) => c[0]);
  const lons = coords.map((c) => c[1]);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);

  const latRange = maxLat - minLat || 1;
  const lonRange = maxLon - minLon || 1;

  const drawW = width - padding * 2;
  const drawH = height - padding * 2;

  // Maintain aspect ratio
  const scaleX = drawW / lonRange;
  const scaleY = drawH / latRange;
  const scale = Math.min(scaleX, scaleY);

  const offsetX = padding + (drawW - lonRange * scale) / 2;
  const offsetY = padding + (drawH - latRange * scale) / 2;

  return coords.map(([lat, lon]) => ({
    x: offsetX + (lon - minLon) * scale,
    // Flip Y since canvas Y goes down but lat goes up
    y: offsetY + (maxLat - lat) * scale,
  }));
}

/** Calculate the total path length of a track outline */
export function pathLength(points: { x: number; y: number }[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    len += Math.sqrt(dx * dx + dy * dy);
  }
  return len;
}

/** Get the point at a given fraction (0-1) along the path */
export function pointAtFraction(
  points: { x: number; y: number }[],
  fraction: number,
): { x: number; y: number } {
  if (points.length === 0) return { x: 0, y: 0 };
  if (points.length === 1) return points[0];

  const total = pathLength(points);
  const target = fraction * total;
  let walked = 0;

  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    const segLen = Math.sqrt(dx * dx + dy * dy);

    if (walked + segLen >= target) {
      const t = segLen === 0 ? 0 : (target - walked) / segLen;
      return {
        x: points[i - 1].x + dx * t,
        y: points[i - 1].y + dy * t,
      };
    }
    walked += segLen;
  }

  return points[points.length - 1];
}
