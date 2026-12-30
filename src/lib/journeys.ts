import { supabase } from "@/integrations/supabase/client";
import { computeSavings, type Simulation } from "@/lib/sim/engine";
import type { ScenarioPlan } from "@/lib/sim/scenarios";

export interface JourneyInput {
  ambulanceId: string;
  startName: string;
  hospitalName: string;
  scenario: number;
  priority: string;
  hour: number;
  weather: string;
  routeLabel?: string;
}

export interface Journey {
  id: string;
  created_at: string;
  ambulance_id: string;
  start_name: string;
  hospital_name: string;
  scenario: number;
  priority: string;
  hour: number;
  weather: string;
  route_label: string | null;
  rerouted: boolean;
  distance_km: number;
  travel_sec: number;
  normal_sec: number;
  saved_sec: number;
  reduction_pct: number;
  stops: number;
  coordinated: number;
  avg_congestion: number;
}

/** Performance record for a finished run. Normal time = same route without corridor (fixed signals). */
export function buildJourney(
  inp: JourneyInput,
  sim: Pick<Simulation, "t" | "stops" | "coordinated">,
  plan: Pick<ScenarioPlan, "baseline" | "expected" | "rerouted"> & { distanceKm: number },
) {
  const travel = sim.t;
  const normal = inp.scenario === 1 ? travel : plan.baseline.timeSec;
  const { saved, percent } = computeSavings(normal, travel);
  return {
    ambulance_id: inp.ambulanceId.slice(0, 40),
    start_name: inp.startName,
    hospital_name: inp.hospitalName,
    scenario: inp.scenario,
    priority: inp.priority,
    hour: inp.hour,
    weather: inp.weather,
    route_label: inp.routeLabel ?? null,
    rerouted: plan.rerouted,
    distance_km: Number(plan.distanceKm.toFixed(2)),
    travel_sec: Math.round(travel),
    normal_sec: Math.round(normal),
    saved_sec: Math.round(saved),
    reduction_pct: Number(percent.toFixed(1)),
    stops: sim.stops,
    coordinated: sim.coordinated,
    avg_congestion: Number(plan.expected.avgCongestion.toFixed(3)),
  };
}

export async function saveJourney(row: ReturnType<typeof buildJourney>) {
  const { error } = await supabase.from("journeys").insert(row);
  if (error) throw error;
}

export async function listJourneys(): Promise<Journey[]> {
  const { data, error } = await supabase
    .from("journeys")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as unknown as Journey[];
}
