import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HOSPITALS, START_LOCATIONS, placeById } from "@/lib/sim/data";
import { Simulation, type Priority } from "@/lib/sim/engine";
import type { Weather } from "@/lib/sim/ml";
import { fetchRoutes, type RouteCandidate } from "@/lib/sim/routing";
import { buildScenarios, type ScenarioId } from "@/lib/sim/scenarios";
import { buildJourney, saveJourney } from "@/lib/journeys";

export interface SetupConfig {
  ambulanceId: string;
  startId: string;
  hospitalId: string;
  priority: Priority;
  scenario: ScenarioId;
  hour: number;
  weather: Weather;
  speedX: number;
}
export type SimStatus = "idle" | "running" | "paused" | "arrived";

const DEFAULT: SetupConfig = {
  ambulanceId: "TN-108-AMB-0427",
  startId: "tambaram",
  hospitalId: "rgggh",
  priority: "critical",
  scenario: 2,
  hour: 9,
  weather: "clear",
  speedX: 20,
};

export function useSimulation() {
  const [cfg, setCfg] = useState<SetupConfig>(DEFAULT);
  const [routes, setRoutes] = useState<RouteCandidate[] | null>(null);
  const [status, setStatus] = useState<SimStatus>("idle");
  const [frame, setFrame] = useState(0);
  const simRef = useRef<Simulation | null>(null);
  const speedRef = useRef(cfg.speedX);
  speedRef.current = cfg.speedX;

  const start = placeById(START_LOCATIONS, cfg.startId);
  const hospital = placeById(HOSPITALS, cfg.hospitalId);

  useEffect(() => {
    let cancelled = false;
    setRoutes(null);
    void fetchRoutes(start.pos, hospital.pos).then((r) => !cancelled && setRoutes(r));
    return () => {
      cancelled = true;
    };
  }, [start.pos, hospital.pos]);

  const bundle = useMemo(
    () =>
      routes
        ? buildScenarios(routes, {
            key: `${cfg.startId}-${cfg.hospitalId}`,
            hour: cfg.hour,
            weather: cfg.weather,
            priority: cfg.priority,
          })
        : null,
    [routes, cfg.startId, cfg.hospitalId, cfg.hour, cfg.weather, cfg.priority],
  );
  const active = bundle?.byId[cfg.scenario] ?? null;

  useEffect(() => {
    simRef.current = active ? new Simulation(active.plan, { vehicles: true }) : null;
    setStatus("idle");
    setFrame((f) => f + 1);
  }, [active]);

  useEffect(() => {
    if (status !== "running") return;
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const loop = (now: number) => {
      const sim = simRef.current;
      if (!sim) return;
      const realDt = Math.min(0.1, (now - last) / 1000);
      last = now;
      let simDt = realDt * speedRef.current;
      while (simDt > 0 && !sim.arrived) {
        const s = Math.min(0.5, simDt);
        sim.step(s);
        simDt -= s;
      }
      acc += realDt;
      if (sim.arrived) {
        setStatus("arrived");
        setFrame((f) => f + 1);
        return;
      }
      if (acc > 0.066) {
        acc = 0;
        setFrame((f) => f + 1);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [status]);

  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [savedCount, setSavedCount] = useState(0);
  useEffect(() => {
    const sim = simRef.current;
    if (status !== "arrived" || !sim || !active || !routes) return;
    setSaveState("saving");
    const row = buildJourney(
      {
        ambulanceId: cfg.ambulanceId,
        startName: start.name,
        hospitalName: hospital.name,
        scenario: cfg.scenario,
        priority: cfg.priority,
        hour: cfg.hour,
        weather: cfg.weather,
        ...(routes[active.routeIndex]?.label !== undefined
          ? { routeLabel: routes[active.routeIndex]!.label }
          : {}),
      },
      sim,
      { ...active, distanceKm: active.plan.path.total / 1000 },
    );
    saveJourney(row).then(
      () => {
        setSaveState("saved");
        setSavedCount((n) => n + 1);
      },
      () => setSaveState("error"),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);
  useEffect(() => {
    if (status === "running") setSaveState("idle");
  }, [status]);

  const reset = useCallback(() => {
    if (active) simRef.current = new Simulation(active.plan, { vehicles: true });
    setStatus("idle");
    setFrame((f) => f + 1);
  }, [active]);

  const startSim = useCallback(() => {
    if (!active) return;
    if (status === "arrived" || !simRef.current)
      simRef.current = new Simulation(active.plan, { vehicles: true });
    setStatus("running");
  }, [active, status]);

  const update = useCallback(
    <K extends keyof SetupConfig>(k: K, v: SetupConfig[K]) => setCfg((c) => ({ ...c, [k]: v })),
    [],
  );

  return {
    cfg,
    update,
    start,
    hospital,
    routes,
    bundle,
    active,
    sim: simRef.current,
    status,
    frame,
    saveState,
    savedCount,
    locked: status === "running" || status === "paused",
    startSim,
    pause: () => setStatus("paused"),
    resume: () => setStatus("running"),
    reset,
  };
}
export type PaceSim = ReturnType<typeof useSimulation>;
