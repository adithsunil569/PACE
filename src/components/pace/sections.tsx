import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PaceSim } from "@/hooks/use-simulation";
import { MapView } from "./MapView";
import {
  Card,
  JourneyProgress,
  RegistrationForm,
  SimControls,
  Stat,
  TrafficLight,
  levelTone,
  useLive,
} from "./common";
import { fmtDuration, SCENARIOS } from "@/lib/sim/scenarios";
import { FEATURE_NAMES, getModel, predict, WEATHER_LABEL, type Weather } from "@/lib/sim/ml";
import { CYCLE, PREEMPT_LEAD_SEC } from "@/lib/sim/engine";
import { SavedJourneys } from "./SavedJourneys";

const levelColor = {
  low: "var(--signal-green)",
  moderate: "var(--signal-yellow)",
  heavy: "var(--signal-red)",
};
const tip = {
  contentStyle: {
    background: "var(--popover)",
    border: "1px solid var(--border)",
    borderRadius: 8,
    color: "var(--foreground)",
  },
};
const axis = { stroke: "var(--muted-foreground)", fontSize: 11 };

function LiveMap({
  s,
  vehicles,
  alts,
  tall,
}: {
  s: PaceSim;
  vehicles?: boolean;
  alts?: boolean;
  tall?: boolean;
}) {
  const alternatives = useMemo(
    () =>
      alts && s.routes
        ? s.routes.filter((_, i) => i !== s.active?.routeIndex).map((r) => r.points)
        : undefined,
    [alts, s.routes, s.active],
  );
  return (
    <MapView
      plan={s.active?.plan ?? null}
      sim={s.sim}
      frame={s.frame}
      start={s.start.pos}
      hospital={s.hospital}
      {...(alternatives ? { alternatives } : {})}
      showVehicles={!!vehicles}
      className={cn(
        "w-full overflow-hidden rounded-xl border",
        tall ? "h-[340px] sm:h-[460px] lg:h-[560px]" : "h-[300px] sm:h-[360px] lg:h-[440px]",
      )}
    />
  );
}

function Legend() {
  return (
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      <span className="flex items-center gap-1.5">
        <i className="h-1.5 w-5 rounded bg-signal-green" /> Low traffic
      </span>
      <span className="flex items-center gap-1.5">
        <i className="h-1.5 w-5 rounded bg-signal-yellow" /> Moderate
      </span>
      <span className="flex items-center gap-1.5">
        <i className="h-1.5 w-5 rounded bg-signal-red" /> Heavy
      </span>
      <span>
        🚑 Ambulance · <b className="text-signal-red">H</b> Hospital · ▣ Signal
      </span>
    </div>
  );
}

function Kpis({ s }: { s: PaceSim }) {
  const l = useLive(s);
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
      <Stat label="Ambulance ID" value={s.cfg.ambulanceId || "—"} />
      <Stat
        label="Priority"
        value={<span className="capitalize">{s.cfg.priority}</span>}
        tone={
          s.cfg.priority === "critical" ? "bad" : s.cfg.priority === "high" ? "warn" : "primary"
        }
      />
      <Stat
        label="Current location"
        value={`${l.pos[0].toFixed(4)}, ${l.pos[1].toFixed(4)}`}
        hint={l.next ? `Approaching ${l.next.sig.name}` : "Final stretch"}
      />
      <Stat label="Destination" value={s.hospital.name} />
      <Stat label="Speed" value={`${l.speedKmh.toFixed(0)} km/h`} tone="primary" />
      <Stat label="Distance remaining" value={`${(l.remaining / 1000).toFixed(2)} km`} />
      <Stat label="Estimated arrival" value={fmtDuration(l.eta)} hint="simulated time" />
      <Stat
        label="Congestion here"
        value={
          <span className="capitalize">
            {l.seg?.prediction.level ?? s.active?.plan.segments[0]?.prediction.level ?? "—"}
          </span>
        }
        tone={levelTone(l.seg?.prediction.level ?? s.active?.plan.segments[0]?.prediction.level)}
      />
      <Stat
        label="Signals coordinated"
        value={`${l.sim?.coordinated ?? 0} / ${s.active?.plan.signals.length ?? 0}`}
        tone="good"
      />
      <Stat
        label="Time saved"
        value={s.cfg.scenario === 1 ? "No corridor" : fmtDuration(l.savings.saved)}
        hint={
          s.cfg.scenario === 1
            ? "Scenario 1 baseline"
            : `${l.savings.percent.toFixed(1)}% vs normal${s.status === "arrived" ? "" : " · projected"}`
        }
        tone="good"
      />
    </div>
  );
}

function SignalStrip({ s }: { s: PaceSim }) {
  const sim = s.sim;
  if (!sim) return null;
  return (
    <div className="flex gap-3 overflow-x-auto pb-1">
      {sim.plan.signals.map((sig, i) => {
        const L = sim.lights(i);
        const passed = sim.rt[i]?.passed;
        return (
          <div
            key={sig.id}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-xl border bg-surface p-2",
              passed && "opacity-50",
            )}
          >
            <TrafficLight state={L.route} size="sm" />
            <div className="text-xs">
              <div className="font-semibold">{sig.id}</div>
              <div className="text-muted-foreground capitalize">{passed ? "passed" : L.phase}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function Overview({ s }: { s: PaceSim }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
        <Card title="Ambulance registration" subtitle="Emergency details for this dispatch">
          <RegistrationForm s={s} />
        </Card>
        <Card
          title="Live green corridor"
          subtitle={SCENARIOS[s.cfg.scenario].name}
          action={<StatusBadge s={s} />}
        >
          <LiveMap s={s} />
          <Legend />
          <div className="mt-4 space-y-4">
            <SimControls s={s} />
            <JourneyProgress s={s} />
          </div>
        </Card>
      </div>
      <Kpis s={s} />
      <Card title="Signal status along route" subtitle="Corridor direction lamp for each junction">
        <SignalStrip s={s} />
      </Card>
      <WorkflowCard s={s} />
    </div>
  );
}

function StatusBadge({ s }: { s: PaceSim }) {
  const map = {
    idle: ["Ready", "bg-secondary"],
    running: ["Live", "bg-signal-green text-primary-foreground"],
    paused: ["Paused", "bg-signal-yellow text-primary-foreground"],
    arrived: ["Arrived", "bg-primary text-primary-foreground"],
  } as const;
  const [t, c] = map[s.status];
  return (
    <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", c)}>{t}</span>
  );
}

function WorkflowCard({ s }: { s: PaceSim }) {
  const sim = s.sim;
  const steps = [
    "Registration",
    "Location selection",
    "Route generation",
    "GPS tracking",
    "AI prediction",
    "Signal coordination",
    "Green corridor",
    "Reached hospital",
    "Performance analysis",
  ];
  const reached = !s.active
    ? 2
    : s.status === "idle"
      ? 5
      : s.status === "arrived"
        ? 9
        : (sim?.coordinated ?? 0) > 0
          ? 7
          : 6;
  return (
    <Card title="Emergency workflow">
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-9">
        {steps.map((st, i) => (
          <li
            key={st}
            className={cn(
              "rounded-lg border p-2 text-xs",
              i < reached ? "border-primary/50 bg-primary/10" : "text-muted-foreground",
            )}
          >
            <span className="font-mono text-[10px]">{String(i + 1).padStart(2, "0")}</span>
            <div className="font-medium">{st}</div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

export function Tracking({ s }: { s: PaceSim }) {
  const l = useLive(s);
  const samples = s.sim?.samples ?? [];
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
      <Card
        title="GPS tracking"
        subtitle="Simulated GPS fix every simulation step"
        action={<StatusBadge s={s} />}
      >
        <LiveMap s={s} tall />
        <div className="mt-4 space-y-4">
          <SimControls s={s} />
          <JourneyProgress s={s} />
        </div>
      </Card>
      <div className="space-y-4">
        <Card title="Telemetry">
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Latitude" value={l.pos[0].toFixed(5)} />
            <Stat label="Longitude" value={l.pos[1].toFixed(5)} />
            <Stat label="Speed" value={`${l.speedKmh.toFixed(0)} km/h`} tone="primary" />
            <Stat label="Heading" value={`${(s.sim?.position().bearing ?? 0).toFixed(0)}°`} />
            <Stat label="Travelled" value={`${(l.dist / 1000).toFixed(2)} km`} />
            <Stat label="Remaining" value={`${(l.remaining / 1000).toFixed(2)} km`} />
            <Stat label="ETA" value={fmtDuration(l.eta)} />
            <Stat
              label="Stops at red"
              value={s.sim?.stops ?? 0}
              tone={(s.sim?.stops ?? 0) > 0 ? "bad" : "good"}
            />
          </div>
        </Card>
        <Card title="Next traffic signal">
          {l.next && l.nextLight ? (
            <div className="flex items-center gap-4">
              <TrafficLight state={l.nextLight.route} label="Corridor" />
              <TrafficLight state={l.nextLight.cross} label="Cross" />
              <div className="min-w-0 text-sm">
                <div className="truncate font-semibold">{l.next.sig.name}</div>
                <div className="text-muted-foreground">
                  {Math.max(0, l.next.distance).toFixed(0)} m ahead
                </div>
                <div className="text-muted-foreground">
                  ETA {fmtDuration(l.next.distance / Math.max(l.sim?.targetSpeed() ?? 1, 1))}
                </div>
                <div className="capitalize text-primary">{l.nextLight.phase}</div>
              </div>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No more signals before the hospital.</p>
          )}
        </Card>
        <Card title="Speed profile">
          <div className="h-40">
            <ResponsiveContainer>
              <LineChart
                data={samples.map((x) => ({ t: Math.round(x.t / 60), v: Math.round(x.speedKmh) }))}
              >
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis dataKey="t" {...axis} unit="m" />
                <YAxis {...axis} width={30} />
                <Tooltip {...tip} />
                <Line
                  dataKey="v"
                  name="km/h"
                  stroke="var(--chart-1)"
                  dot={false}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </div>
  );
}

export function RouteOpt({ s }: { s: PaceSim }) {
  const a = s.active;
  const src = s.routes?.[0]?.source;
  return (
    <div className="space-y-4">
      <Card
        title="Route optimisation"
        subtitle={
          src === "approx"
            ? "Road service unreachable: showing an approximate route"
            : "Road geometry from OpenStreetMap (OSRM). Dashed lines are alternatives."
        }
      >
        <LiveMap s={s} alts />
        <Legend />
      </Card>
      <Card
        title="Candidate routes"
        subtitle={`Evaluated with the AI model under ${SCENARIOS[s.cfg.scenario].name.toLowerCase()}`}
      >
        {!a ? (
          <p className="text-sm text-muted-foreground">Generating routes…</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="py-2">Route</th>
                  <th>Distance</th>
                  <th>Signals</th>
                  <th>Avg congestion</th>
                  <th>Heavy segments</th>
                  <th>Predicted time</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {a.candidates.map((c) => (
                  <tr
                    key={c.routeIndex}
                    className={cn("border-t", c.routeIndex === a.routeIndex && "bg-primary/10")}
                  >
                    <td className="py-2 font-medium">{c.label}</td>
                    <td>{c.distanceKm.toFixed(1)} km</td>
                    <td>{c.signals}</td>
                    <td>{(c.avgCongestion * 100).toFixed(0)}%</td>
                    <td>{c.heavySegments}</td>
                    <td className="tabular-nums">{fmtDuration(c.predictedSec)}</td>
                    <td>
                      {c.routeIndex === a.routeIndex && (
                        <span className="rounded bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
                          Selected
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-muted-foreground">
              {s.cfg.scenario === 3
                ? a.rerouted
                  ? "AI found the primary route heavily congested and re-routed to a faster alternative."
                  : "AI compared all routes; the primary route remains fastest even under heavy traffic."
                : "The fastest road route is used. Scenario 3 lets the AI re-route around congestion."}
            </p>
          </div>
        )}
      </Card>
    </div>
  );
}

export function Prediction({ s }: { s: PaceSim }) {
  const model = getModel();
  const [f, setF] = useState({
    vehiclesPerKm: 80,
    avgSpeedKmh: 28,
    density: 0.55,
    hour: 9,
    historical: 0.7,
    weather: "clear" as Weather,
  });
  const p = predict(f);
  const segs = s.active?.plan.segments ?? [];
  const slider = (
    key: "vehiclesPerKm" | "avgSpeedKmh" | "density" | "historical" | "hour",
    label: string,
    min: number,
    max: number,
    step: number,
  ) => (
    <div>
      <label
        htmlFor={`f-${key}`}
        className="mb-1 flex justify-between text-xs text-muted-foreground"
      >
        <span>{label}</span>
        <span className="tabular-nums text-foreground">{f[key]}</span>
      </label>
      <input
        id={`f-${key}`}
        type="range"
        min={min}
        max={max}
        step={step}
        value={f[key]}
        onChange={(e) => setF({ ...f, [key]: Number(e.target.value) })}
        className="w-full accent-primary"
      />
    </div>
  );
  return (
    <div className="space-y-4">
      <Card
        title="Predicted congestion per road segment"
        subtitle="Model output for the active route (simulated sensor inputs)"
      >
        <div className="h-60">
          <ResponsiveContainer>
            <BarChart
              data={segs.map((g) => ({
                name: `S${g.index + 1}`,
                score: Math.round(g.prediction.score * 100),
                level: g.prediction.level,
              }))}
            >
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="name" {...axis} />
              <YAxis {...axis} width={30} unit="%" domain={[0, 100]} />
              <Tooltip {...tip} />
              <Bar
                dataKey="score"
                name="Congestion %"
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              >
                {segs.map((g) => (
                  <Cell key={g.index} fill={levelColor[g.prediction.level]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-xs">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-1.5">Seg</th>
                <th>Vehicles/km</th>
                <th>Avg speed</th>
                <th>Density</th>
                <th>Historical</th>
                <th>Level</th>
                <th>Clearance</th>
                <th>Ambulance time</th>
              </tr>
            </thead>
            <tbody>
              {segs.map((g) => (
                <tr key={g.index} className="border-t">
                  <td className="py-1.5">S{g.index + 1}</td>
                  <td>{g.features.vehiclesPerKm}</td>
                  <td>{g.features.avgSpeedKmh.toFixed(0)} km/h</td>
                  <td>{(g.features.density * 100).toFixed(0)}%</td>
                  <td>{g.features.historical.toFixed(2)}</td>
                  <td
                    className={cn(
                      "font-semibold capitalize",
                      g.prediction.level === "heavy"
                        ? "text-signal-red"
                        : g.prediction.level === "moderate"
                          ? "text-signal-yellow"
                          : "text-signal-green",
                    )}
                  >
                    {g.prediction.level}
                  </td>
                  <td>{g.prediction.clearanceSec}s</td>
                  <td>
                    {fmtDuration((g.to - g.from) / (s.sim?.targetSpeed((g.from + g.to) / 2) ?? 10))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Try the predictor" subtitle="Change the inputs to see the model respond">
          <div className="grid gap-3 sm:grid-cols-2">
            {slider("vehiclesPerKm", "Vehicles on road (per km)", 0, 160, 1)}
            {slider("avgSpeedKmh", "Average speed (km/h)", 5, 60, 1)}
            {slider("density", "Road density", 0, 1, 0.01)}
            {slider("hour", "Time of day (h)", 0, 23, 1)}
            {slider("historical", "Historical pattern index", 0, 1, 0.01)}
            <div>
              <label htmlFor="f-weather" className="mb-1 block text-xs text-muted-foreground">
                Weather
              </label>
              <select
                id="f-weather"
                value={f.weather}
                onChange={(e) => setF({ ...f, weather: e.target.value as Weather })}
                className="w-full rounded-lg border bg-surface px-3 py-2 text-sm"
              >
                {(Object.keys(WEATHER_LABEL) as Weather[]).map((w) => (
                  <option key={w} value={w}>
                    {WEATHER_LABEL[w]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat
              label="Congestion"
              value={<span className="capitalize">{p.level}</span>}
              tone={levelTone(p.level)}
              hint={`${(p.score * 100).toFixed(0)}% score`}
            />
            <Stat label="Clearance time" value={`${p.clearanceSec}s`} />
            <Stat label="Traffic speed" value={`${p.expectedSpeedKmh.toFixed(0)} km/h`} />
            <Stat
              label="Ambulance / km"
              value={fmtDuration(1000 / ((62 * (1 - 0.28 * p.score)) / 3.6))}
              hint="with corridor"
            />
          </div>
        </Card>
        <Card
          title="Model card"
          subtitle="Logistic regression trained in the browser by gradient descent"
        >
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Training rows" value={model.trainRows} />
            <Stat label="Test MAE" value={model.testMae.toFixed(3)} tone="good" />
            <Stat
              label="Level accuracy"
              value={`${(model.testAccuracy * 100).toFixed(0)}%`}
              tone="good"
            />
          </div>
          <div className="mt-4 h-52">
            <ResponsiveContainer>
              <BarChart
                layout="vertical"
                data={FEATURE_NAMES.map((n, i) => ({
                  n,
                  w: Number((model.weights[i] ?? 0).toFixed(2)),
                }))}
                margin={{ left: 20 }}
              >
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis type="number" {...axis} />
                <YAxis type="category" dataKey="n" {...axis} width={110} />
                <Tooltip {...tip} />
                <Bar dataKey="w" name="Weight" isAnimationActive={false}>
                  {FEATURE_NAMES.map((n, i) => (
                    <Cell
                      key={n}
                      fill={(model.weights[i] ?? 0) >= 0 ? "var(--chart-4)" : "var(--chart-2)"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Trained on a synthetic sample dataset. The Python backend (backend/ folder) mirrors this
            with scikit-learn and a Flask /api/predict endpoint, so a model trained on real data can
            replace it.
          </p>
        </Card>
      </div>
    </div>
  );
}

export function Signals({ s }: { s: PaceSim }) {
  const sim = s.sim;
  const l = useLive(s);
  const steps = [
    "Detect approaching ambulance",
    "Identify next junction",
    "Estimate arrival time",
    "Send green request",
    "Switch corridor to GREEN",
    "Hold conflicting movements RED",
    "Pre-clear the following junction",
    "Restore normal cycle after passing",
  ];
  const phase = l.nextLight?.phase;
  const activeStep =
    s.status === "idle" || s.cfg.scenario === 1
      ? -1
      : phase === "requested"
        ? 3
        : phase === "preempt"
          ? 5
          : 2;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card
          title="Coordination process"
          subtitle={
            s.cfg.scenario === 1
              ? "Scenario 1: coordination is off, signals run fixed cycles"
              : `Requests are sent about ${PREEMPT_LEAD_SEC}s before arrival`
          }
        >
          <ol className="grid gap-2 sm:grid-cols-2">
            {steps.map((st, i) => (
              <li
                key={st}
                className={cn(
                  "flex items-center gap-2 rounded-lg border p-2.5 text-sm",
                  i <= activeStep
                    ? "border-signal-green/50 bg-signal-green/10"
                    : "text-muted-foreground",
                )}
              >
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-secondary font-mono text-xs">
                  {i + 1}
                </span>
                {st}
              </li>
            ))}
          </ol>
          <div className="mt-4">
            <SimControls s={s} />
          </div>
        </Card>
        <Card title="Safety monitor">
          <div className="flex items-center gap-3">
            <ShieldCheck
              className={cn(
                "h-10 w-10",
                (sim?.safetyViolations ?? 0) === 0 ? "text-signal-green" : "text-signal-red",
              )}
            />
            <div className="text-sm">
              <div className="font-semibold">
                {(sim?.safetyViolations ?? 0) === 0
                  ? "No conflicting greens"
                  : `${sim?.safetyViolations} conflicts detected`}
              </div>
              <p className="text-muted-foreground">
                Every switch passes through yellow and an all-red interval before the opposite
                direction turns green.
              </p>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Fixed cycle: {CYCLE}s (40 green, 4 yellow, 2 all-red per direction). After the ambulance
            passes, cross traffic gets a 20s flush before the normal cycle resumes.
          </p>
        </Card>
      </div>
      <Card
        title="Junctions on route"
        subtitle="Corridor = ambulance direction · Cross = conflicting traffic"
      >
        {!sim ? (
          <p className="text-sm text-muted-foreground">Generating route…</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {sim.plan.signals.map((sig, i) => {
              const L = sim.lights(i);
              const rt = sim.rt[i];
              const dist = sig.d - sim.dist;
              return (
                <div
                  key={sig.id}
                  className={cn(
                    "flex items-center gap-3 rounded-xl border bg-surface p-3",
                    l.next?.index === i && "ring-2 ring-primary",
                  )}
                >
                  <TrafficLight state={L.route} label="Corridor" />
                  <TrafficLight state={L.cross} label="Cross" />
                  <div className="min-w-0 text-xs">
                    <div className="truncate text-sm font-semibold">{sig.name}</div>
                    <div className="text-muted-foreground">
                      {rt?.passed ? "Passed" : `${(dist / 1000).toFixed(2)} km ahead`}
                    </div>
                    <div
                      className={cn(
                        "mt-1 inline-block rounded px-1.5 py-0.5 font-semibold capitalize",
                        L.phase === "preempt"
                          ? "bg-signal-green/20 text-signal-green"
                          : L.phase === "requested"
                            ? "bg-signal-yellow/20 text-signal-yellow"
                            : L.phase === "recovery"
                              ? "bg-primary/20 text-primary"
                              : "bg-secondary text-muted-foreground",
                      )}
                    >
                      {L.phase === "preempt"
                        ? "Corridor green"
                        : L.phase === "requested"
                          ? "Request received"
                          : L.phase === "recovery"
                            ? "Restoring"
                            : "Normal cycle"}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
      <EventLog s={s} />
    </div>
  );
}

function EventLog({ s }: { s: PaceSim }) {
  const ev = (s.sim?.events ?? []).slice(-14).reverse();
  return (
    <Card
      title="Signal controller log"
      subtitle="Simulated messages between ambulance unit and junction controllers"
    >
      {ev.length === 0 ? (
        <p className="text-sm text-muted-foreground">No events yet. Start the simulation.</p>
      ) : (
        <ul className="space-y-1 font-mono text-xs">
          {ev.map((e, i) => (
            <li key={`${e.t}-${i}`} className="flex gap-3">
              <span className="shrink-0 text-muted-foreground">{fmtDuration(e.t)}</span>
              <span
                className={cn(
                  e.kind === "green" && "text-signal-green",
                  e.kind === "stop" && "text-signal-red",
                  e.kind === "request" && "text-signal-yellow",
                  e.kind === "arrive" && "text-primary",
                )}
              >
                {e.text}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function TrafficSim({ s }: { s: PaceSim }) {
  const sim = s.sim;
  const v = sim?.vehicles ?? [];
  const stopped = v.filter((x) => x.speed < 0.5).length;
  const aside = v.filter((x) => x.aside).length;
  const avg = v.length ? (v.reduce((a, x) => a + x.speed, 0) / v.length) * 3.6 : 0;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card
          title="Browser traffic simulation"
          subtitle="Grey dots = normal vehicles · yellow = vehicles yielding to the ambulance"
        >
          <LiveMap s={s} vehicles tall />
          <div className="mt-4">
            <SimControls s={s} />
          </div>
        </Card>
        <div className="space-y-4">
          <Card title="Live traffic">
            <div className="grid grid-cols-2 gap-3">
              <Stat label="Normal vehicles" value={v.length} />
              <Stat label="Emergency vehicles" value={1} tone="bad" />
              <Stat label="Junctions" value={sim?.plan.signals.length ?? 0} />
              <Stat
                label="Traffic profile"
                value={<span className="capitalize">{sim?.plan.traffic ?? "—"}</span>}
                tone={sim?.plan.traffic === "heavy" ? "bad" : "good"}
              />
              <Stat label="Stopped at red" value={stopped} tone="warn" />
              <Stat label="Yielding" value={aside} tone="warn" />
              <Stat label="Avg vehicle speed" value={`${avg.toFixed(0)} km/h`} />
              <Stat label="Sim clock" value={fmtDuration(sim?.t ?? 0)} />
            </div>
          </Card>
          <Card title="SUMO integration" subtitle="For advanced microscopic simulation">
            <p className="text-xs text-muted-foreground">
              SUMO cannot run in the browser, so this view uses a built-in simulator. The backend/
              folder contains a TraCI controller that runs the same corridor logic against a SUMO
              network of Chennai:
            </p>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-background p-2 font-mono text-[11px]">{`traci.start(["sumo-gui","-c","chennai.sumocfg"])
nxt = traci.vehicle.getNextTLS("AMB1")
traci.trafficlight.setRedYellowGreenState(
    tls_id, corridor_state)`}</pre>
          </Card>
        </div>
      </div>
      <Card title="Road density by segment">
        <div className="h-48">
          <ResponsiveContainer>
            <BarChart
              data={(sim?.plan.segments ?? []).map((g) => ({
                n: `S${g.index + 1}`,
                d: Math.round(g.features.density * 100),
                level: g.prediction.level,
              }))}
            >
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="n" {...axis} />
              <YAxis {...axis} width={30} unit="%" />
              <Tooltip {...tip} />
              <Bar dataKey="d" name="Density %" isAnimationActive={false} radius={[4, 4, 0, 0]}>
                {(sim?.plan.segments ?? []).map((g) => (
                  <Cell key={g.index} fill={levelColor[g.prediction.level]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}

export function Performance({ s }: { s: PaceSim }) {
  const b = s.bundle;
  const l = useLive(s);
  if (!b)
    return (
      <Card title="Performance analysis">
        <p className="text-sm text-muted-foreground">Generating routes…</p>
      </Card>
    );
  const normal = s.cfg.scenario === 3 ? b.byId[3].baseline.timeSec : b.byId[1].expected.timeSec;
  const corridorPred =
    s.cfg.scenario === 3 ? b.byId[3].expected.timeSec : b.byId[2].expected.timeSec;
  const corridor =
    s.status === "arrived" && s.cfg.scenario !== 1 ? (s.sim?.t ?? corridorPred) : corridorPred;
  const saved = normal - corridor;
  const pct = normal > 0 ? (saved / normal) * 100 : 0;
  const coord =
    s.cfg.scenario === 3 ? b.byId[3].expected.coordinated : b.byId[2].expected.coordinated;
  const avgC = (s.active?.expected.avgCongestion ?? 0) * 100;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Without green corridor" value={fmtDuration(normal)} tone="bad" />
        <Stat
          label="With green corridor"
          value={fmtDuration(corridor)}
          tone="good"
          hint={s.status === "arrived" && s.cfg.scenario !== 1 ? "measured this run" : "predicted"}
        />
        <Stat label="Time saved" value={fmtDuration(saved)} tone="good" />
        <Stat label="Reduction" value={`${pct.toFixed(1)}%`} tone="primary" />
        <Stat label="Signals coordinated" value={coord} />
        <Stat
          label="Avg congestion"
          value={`${avgC.toFixed(0)}%`}
          tone={levelTone(avgC > 65 ? "heavy" : avgC > 35 ? "moderate" : "low")}
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card
          title="Scenario comparison"
          subtitle="Total ambulance travel time, same start and hospital"
        >
          <div className="h-72">
            <ResponsiveContainer>
              <BarChart
                data={b.comparison.map((c) => ({ ...c, min: Number((c.timeSec / 60).toFixed(1)) }))}
              >
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis dataKey="label" {...axis} interval={0} />
                <YAxis {...axis} width={36} unit="m" />
                <Tooltip {...tip} />
                <Bar dataKey="min" name="Minutes" radius={[6, 6, 0, 0]} isAnimationActive={false}>
                  {b.comparison.map((c) => (
                    <Cell
                      key={c.label}
                      fill={c.kind === "corridor" ? "var(--signal-green)" : "var(--signal-red)"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card title="Formulae">
          <div className="space-y-3 font-mono text-sm">
            <div className="rounded-lg bg-surface p-3">
              Time Saved = Normal − Green Corridor
              <br />
              <span className="text-signal-green">
                = {fmtDuration(normal)} − {fmtDuration(corridor)} = {fmtDuration(saved)}
              </span>
            </div>
            <div className="rounded-lg bg-surface p-3">
              Reduction = (Time Saved / Normal) × 100
              <br />
              <span className="text-primary">= {pct.toFixed(1)}%</span>
            </div>
          </div>
          <ul className="mt-4 space-y-1.5 text-xs text-muted-foreground">
            {([1, 2, 3] as const).map((id) => (
              <li key={id} className="flex gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                {SCENARIOS[id].name}:{" "}
                {fmtDuration(id === 3 ? b.byId[3].expected.timeSec : b.byId[id].expected.timeSec)} ·{" "}
                {b.byId[id].expected.stops} stops at red
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <SavedJourneys s={s} />
      <Card title="Congestion encountered on this run">
        <div className="h-48">
          <ResponsiveContainer>
            <LineChart
              data={(s.sim?.samples ?? []).map((x) => ({
                km: x.distKm.toFixed(1),
                c: Math.round(x.congestion * 100),
              }))}
            >
              <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
              <XAxis dataKey="km" {...axis} unit="km" />
              <YAxis {...axis} width={30} unit="%" />
              <Tooltip {...tip} />
              <Line
                dataKey="c"
                name="Congestion %"
                stroke="var(--chart-3)"
                dot={false}
                strokeWidth={2}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
        {l.sim?.samples.length ? null : (
          <p className="text-xs text-muted-foreground">Start the simulation to record data.</p>
        )}
      </Card>
    </div>
  );
}
