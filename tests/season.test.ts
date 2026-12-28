import { expect, it } from "vitest";
import { gapOf, latestEvent, seasonChoice } from "@/lib/season";
import type { GrandPrix, Season } from "@/types/motogp";

const seasons = [2025, 2027, 2026].map((year) => ({ id: String(year), year })) as Season[];
const event = (date_start: string, status: string, test = false) => ({ id: date_start, date_start, status, test }) as GrandPrix;
const calendar = (started: string[]) => async (id: string) =>
  [event(`${id}-03-01`, started.includes(id) ? "CURRENT" : "NOT-STARTED"), event(`${id}-02-01`, "FINISHED", true)];
const at = async (date: string, started: string[]) => {
  const { initial, upcoming } = await seasonChoice(seasons, calendar(started), new Date(date));
  return [initial?.year, [...upcoming]];
};

it("keeps a season closed until its first Grand Prix starts, tests aside", async () => {
  expect(await at("2026-12-28", ["2026"])).toEqual([2026, [2027]]);
  expect(await at("2027-01-15", ["2026"])).toEqual([2026, [2027]]);
  expect(await at("2027-03-05", ["2026", "2027"])).toEqual([2027, []]);
});

it("does not close the current season when its calendar cannot be read", async () => {
  const { initial, upcoming } = await seasonChoice(seasons, () => Promise.reject(new Error()), new Date("2026-06-01"));
  expect([initial?.year, [...upcoming]]).toEqual([2026, [2027]]);
});

it("preselects the latest Grand Prix, not a test", () => {
  expect(latestEvent([event("2026-03-01", "FINISHED"), event("2026-05-01", "FINISHED"), event("2026-06-01", "FINISHED", true), event("2026-07-01", "NOT-STARTED")])?.id).toBe("2026-05-01");
});

it("tells a category that did not run from a cancelled race", () => {
  expect(gapOf([])).toBe("absent");
  expect(gapOf([{ type: "SPR", status: "FINISHED" }, { type: "RAC", status: "CANCELLED" }])).toBe("race-cancelled");
  expect(gapOf([{ type: "RAC1", status: "CANCELLED" }, { type: "RAC2", status: "FINISHED" }])).toBeNull();
  expect(gapOf([{ type: "FP", status: "FINISHED" }])).toBeNull();
});
