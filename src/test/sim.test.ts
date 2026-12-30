import { describe, expect, it } from "vitest";
import { buildPlan, computeSavings, Simulation, CYCLE, fixedLights } from "../lib/sim/engine";
import type { LatLng } from "../lib/sim/geo";

const pts: LatLng[] = Array.from(
  { length: 30 },
  (_, i) => [12.92 + i * 0.005, 80.1 + i * 0.005] as LatLng,
);
const opts = {
  seed: "t",
  hour: 9,
  weather: "clear" as const,
  traffic: "normal" as const,
  heavyShare: 0,
  priority: "high" as const,
};

describe("PACE rules", () => {
  it("time saved and percentage follow the given formula", () => {
    expect(computeSavings(1200, 900)).toEqual({ saved: 300, percent: 25 });
  });
  it("fixed cycle never shows two greens", () => {
    for (let t = 0; t < CYCLE; t += 0.5) {
      const l = fixedLights(t, 0);
      expect(l.route === "green" && l.cross === "green").toBe(false);
    }
  });
  it("green corridor is faster, coordinates every signal, and never conflicts", () => {
    const normal = Simulation.runHeadless(buildPlan(pts, { ...opts, mode: "fixed" }));
    const plan = buildPlan(pts, { ...opts, mode: "corridor" });
    const s = new Simulation(plan);
    while (!s.arrived) s.step(0.5);
    expect(s.t).toBeLessThan(normal.timeSec);
    expect(s.coordinated).toBe(plan.signals.length);
    expect(s.safetyViolations).toBe(0);
  });
});

import { buildJourney } from "@/lib/journeys";
describe("saved journey results", () => {
  const inp = {
    ambulanceId: "A",
    startName: "S",
    hospitalName: "H",
    scenario: 2,
    priority: "critical",
    hour: 9,
    weather: "clear",
  };
  const plan = {
    baseline: { timeSec: 1200 } as never,
    expected: { avgCongestion: 0.4 } as never,
    rerouted: false,
    distanceKm: 20,
  };
  it("time saved = normal − corridor and % = saved / normal × 100", () => {
    const r = buildJourney(inp, { t: 900, stops: 0, coordinated: 8 }, plan);
    expect(r.saved_sec).toBe(300);
    expect(r.reduction_pct).toBe(25);
  });
  it("scenario 1 has no saving", () => {
    const r = buildJourney({ ...inp, scenario: 1 }, { t: 1500, stops: 4, coordinated: 0 }, plan);
    expect(r.saved_sec).toBe(0);
  });
});
