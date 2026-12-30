import {
  avgCongestion,
  buildPlan,
  Simulation,
  type Plan,
  type Priority,
  type RunResult,
} from "./engine";
import type { Weather } from "./ml";
import type { RouteCandidate } from "./routing";

export type ScenarioId = 1 | 2 | 3;
export const SCENARIOS: Record<ScenarioId, { name: string; description: string }> = {
  1: {
    name: "Scenario 1 · Normal traffic",
    description: "No coordination. Signals run their fixed cycles and the ambulance waits at reds.",
  },
  2: {
    name: "Scenario 2 · AI green corridor",
    description:
      "AI predicts congestion and each junction turns green before the ambulance arrives.",
  },
  3: {
    name: "Scenario 3 · Heavy traffic emergency",
    description:
      "Heavy congestion at many junctions. AI compares routes, may re-route, and coordinates signals.",
  },
};

export interface ScenarioInputs {
  key: string;
  hour: number;
  weather: Weather;
  priority: Priority;
}
export interface CandidateEval {
  routeIndex: number;
  label: string;
  distanceKm: number;
  predictedSec: number;
  avgCongestion: number;
  heavySegments: number;
  signals: number;
}
export interface ScenarioPlan {
  id: ScenarioId;
  plan: Plan;
  routeIndex: number;
  expected: RunResult;
  baseline: RunResult; // same route & traffic, no corridor
  candidates: CandidateEval[];
  rerouted: boolean;
}
export interface ScenarioBundle {
  byId: Record<ScenarioId, ScenarioPlan>;
  comparison: { label: string; timeSec: number; kind: "normal" | "corridor" }[];
}

export function buildScenarios(routes: RouteCandidate[], inp: ScenarioInputs): ScenarioBundle {
  const make = (id: ScenarioId): ScenarioPlan => {
    const heavy = id === 3;
    const mode = id === 1 ? "fixed" : "corridor";
    const plans = routes.map((r, i) =>
      buildPlan(r.points, {
        seed: `${inp.key}|${i}`,
        hour: inp.hour,
        weather: inp.weather,
        traffic: heavy ? "heavy" : "normal",
        heavyShare: i === 0 ? 0.75 : 0.25,
        mode,
        priority: inp.priority,
      }),
    );
    const runs = plans.map((p) => Simulation.runHeadless(p));
    const candidates = plans.map((p, i) => ({
      routeIndex: i,
      label: routes[i]!.label,
      distanceKm: p.path.total / 1000,
      predictedSec: runs[i]!.timeSec,
      avgCongestion: avgCongestion(p),
      heavySegments: p.segments.filter((s) => s.prediction.level === "heavy").length,
      signals: p.signals.length,
    }));
    let idx = 0;
    if (heavy) runs.forEach((r, i) => r.timeSec < runs[idx]!.timeSec && (idx = i));
    const plan = plans[idx]!;
    const baseline =
      mode === "fixed" ? runs[idx]! : Simulation.runHeadless({ ...plans[0]!, mode: "fixed" });
    return {
      id,
      plan,
      routeIndex: idx,
      expected: runs[idx]!,
      baseline,
      candidates,
      rerouted: idx !== 0,
    };
  };
  const byId = { 1: make(1), 2: make(2), 3: make(3) };
  return {
    byId,
    comparison: [
      { label: "S1 Normal", timeSec: byId[1].expected.timeSec, kind: "normal" },
      { label: "S2 Green corridor", timeSec: byId[2].expected.timeSec, kind: "corridor" },
      { label: "S3 Heavy · no AI", timeSec: byId[3].baseline.timeSec, kind: "normal" },
      { label: "S3 Heavy · AI corridor", timeSec: byId[3].expected.timeSec, kind: "corridor" },
    ],
  };
}

export function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m ${String(r).padStart(2, "0")}s`;
}
