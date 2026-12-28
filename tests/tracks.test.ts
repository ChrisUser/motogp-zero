import { describe, expect, it } from "vitest";
import tracks from "@/data/tracks.json";
import { matchTrack, pointAt, trackPath, type Track } from "@/lib/tracks";
import { findLoops, isClockwise, loopLength, startAt } from "../scripts/track-geometry.mjs";

const all = tracks as unknown as Track[];

/** Corner coordinates of a rectangle of about 1000 × 500 m near the equator */
const M = 1 / 111_195;
const p = (x: number, y: number): [number, number] => [y * M, x * M];

describe("stitching", () => {
  // The lap in two ways, a shortcut across it and a dead-end pit road
  const ways = [
    [p(0, 0), p(250, 0), p(500, 0), p(1000, 0), p(1000, 500)],
    [p(1000, 500), p(500, 500), p(250, 500), p(0, 500), p(0, 0)],
    [p(500, 0), p(500, 500)],
    [p(250, 0), p(300, 60)],
  ];

  it("finds the loop with the official length, not the shortcut", () => {
    const [loop] = findLoops(ways, 3000);
    // Square corners at way ends are fine: only junction angles are limited
    expect(loop.length).toBeCloseTo(3000, -1);
    expect(loop.points).toHaveLength(8);
  });

  it("finds nothing when no loop matches", () => {
    expect(findLoops(ways, 5000)).toEqual([]);
  });

  it("knows the direction and moves the start", () => {
    const loop = [p(0, 0), p(1000, 0), p(1000, 500), p(0, 500)];
    expect(isClockwise(loop)).toBe(false);
    expect(isClockwise([...loop].reverse())).toBe(true);
    const moved = startAt(loop, p(400, 20));
    expect(moved.offset).toBeCloseTo(20, 0);
    expect(loopLength(moved.points)).toBeCloseTo(3000, -1);
    expect(moved.points[1]).toEqual(loop[1]);
  });
});

describe("shipped outlines", () => {
  it.each(all.map((t) => [t.id, t] as const))("%s matches its official length", (_, track) => {
    const { distance } = trackPath(track.points);
    const length = distance[distance.length - 1];
    expect(Math.abs(length - track.lengthM) / track.lengthM).toBeLessThan(0.02);
  });

  it.each([
    ["Autódromo Internacional de Goiânia - Ayrton Senna", "goiania"],
    ["CREDITAS Autodrom Brno", "brno"],
    ["MotorLand Aragón", "aragon"],
    ["Lusail International Circuit", "lusail"],
    ["Circuito de Jerez - Ángel Nieto", "jerez"],
    ["Termas de Río Hondo", "termas"],
    ["Circuit Of The Americas", "cota"],
  ])("finds %s", (name, id) => expect(matchTrack(all, name)?.id).toBe(id));

  it("does not guess an unknown circuit", () => {
    expect(matchTrack(all, "Estoril Circuit")).toBeNull();
  });

  it("wraps around the lap", () => {
    const path = trackPath([[0, 0], [100, 0], [100, 100], [0, 100]]);
    expect(pointAt(path, 0.125)).toEqual([50, 0]);
    expect(pointAt(path, 1)).toEqual([0, 0]);
    expect(pointAt(path, -0.125)).toEqual([0, 50]);
  });
});
