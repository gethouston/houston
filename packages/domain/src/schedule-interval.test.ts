import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Routine } from "@houston/protocol";
import { describe, expect, test } from "vitest";
import { createRoutine } from "./routines";
import { dueAt, nextRun, validateSchedule } from "./schedule";
import {
  canonicalSchedule,
  type IntervalScheduleUnit,
  intervalSchedule,
  parseIntervalSchedule,
} from "./schedule-interval";

interface Fixtures {
  canonical: { every: number; unit: IntervalScheduleUnit; schedule: string }[];
  parse: {
    schedule: string;
    interval: { every: number; unit: IntervalScheduleUnit } | null;
  }[];
  canonicalize: { schedule: string; canonical: string }[];
  next: { schedule: string; after: string; next: string | null }[];
}

const fixturePath = (rel: string) =>
  fileURLToPath(new URL(rel, import.meta.url));
const OWN = fixturePath("./schedule-interval.fixtures.json");
// The ui/routines twin of the parser and canonicalizer reads this table too.
const UI_TWIN = fixturePath(
  "../../../ui/routines/tests/schedule-interval.fixtures.json",
);
const fixtures = JSON.parse(readFileSync(OWN, "utf8")) as Fixtures;

const at = (iso: string) => new Date(iso);

test("the ui/routines copy of the fixture table is identical", () => {
  expect(readFileSync(UI_TWIN, "utf8")).toBe(readFileSync(OWN, "utf8"));
});

describe("intervalSchedule canonicalizes every fixture row", () => {
  test.each(fixtures.canonical)("$every $unit -> $schedule", (row) => {
    expect(intervalSchedule(row.every, row.unit)).toBe(row.schedule);
  });
});

describe("parseIntervalSchedule reads every fixture row", () => {
  test.each(fixtures.parse)("'$schedule'", (row) => {
    const parsed = parseIntervalSchedule(row.schedule);
    expect(parsed && { every: parsed.every, unit: parsed.unit }).toEqual(
      row.interval,
    );
  });
});

describe("canonicalSchedule rewrites every fixture row", () => {
  test.each(fixtures.canonicalize)("'$schedule' -> '$canonical'", (row) => {
    expect(canonicalSchedule(row.schedule)).toBe(row.canonical);
  });
});

describe("nextRun follows the epoch grid in every fixture row", () => {
  test.each(fixtures.next)("$schedule after $after", (row) => {
    // A zone never moves the grid, pre-epoch instants included.
    for (const tz of ["UTC", "Asia/Kolkata", null]) {
      expect(
        nextRun(row.schedule, tz, at(row.after))?.toISOString() ?? null,
      ).toBe(row.next);
    }
  });
});

test("validateSchedule accepts intervals and names what is wrong otherwise", () => {
  expect(validateSchedule("@every 16m")).toBeNull();
  expect(validateSchedule("@every 5h", "America/Bogota")).toBeNull();
  expect(validateSchedule("@every 1h30m")).toMatch(/90m, not 1h30m/);
  expect(validateSchedule("@every 0m")).toMatch(/one whole number/);
  expect(validateSchedule("@every soon")).toMatch(/one whole number/);
  expect(validateSchedule("@every 10081m")).toMatch(/at most 7 days/);
  expect(validateSchedule("@every 169h")).toMatch(/at most 7 days/);
});

test("dueAt fires an interval routine once per window, at the grid instant", () => {
  const routine: Routine = createRoutine(
    { name: "R", prompt: "p", schedule: "@every 16m" },
    "r1",
    "2026-06-12T12:00:00.000Z",
  );
  const since = at("2026-06-12T13:03:30.000Z");
  expect(
    dueAt(routine, since, at("2026-06-12T13:04:10.000Z"), "UTC")?.toISOString(),
  ).toBe("2026-06-12T13:04:00.000Z");
  expect(dueAt(routine, since, at("2026-06-12T13:03:59.000Z"), "UTC")).toBe(
    null,
  );
});
