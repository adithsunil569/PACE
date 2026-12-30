/* eslint-disable react-refresh/only-export-components */
import { Pause, Play, RotateCcw, Square, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Light } from "@/lib/sim/engine";
import { computeSavings } from "@/lib/sim/engine";
import { HOSPITALS, START_LOCATIONS } from "@/lib/sim/data";
import { WEATHER_LABEL, type Weather } from "@/lib/sim/ml";
import { SCENARIOS, fmtDuration, type ScenarioId } from "@/lib/sim/scenarios";
import type { PaceSim } from "@/hooks/use-simulation";

export function Card({
  title,
  subtitle,
  children,
  className,
  action,
}: {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  className?: string;
  action?: ReactNode;
}) {
  return (
    <section className={cn("rounded-2xl border bg-card p-4 shadow-sm sm:p-5", className)}>
      {title && (
        <header className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold">{title}</h3>
            {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: "good" | "warn" | "bad" | "primary";
}) {
  const toneCls = {
    good: "text-signal-green",
    warn: "text-signal-yellow",
    bad: "text-signal-red",
    primary: "text-primary",
  };
  return (
    <div className="min-w-0 rounded-xl border bg-surface p-3">
      <div className="truncate text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </div>
      <div
        className={cn(
          "mt-1 break-words font-display text-lg leading-tight sm:truncate sm:text-xl font-semibold tabular-nums",
          tone && toneCls[tone],
        )}
      >
        {value}
      </div>
      {hint && <div className="truncate text-[11px] text-muted-foreground">{hint}</div>}
    </div>
  );
}

export function TrafficLight({
  state,
  label,
  size = "md",
}: {
  state: Light;
  label?: string;
  size?: "sm" | "md";
}) {
  const lamp = size === "sm" ? "h-3.5 w-3.5" : "h-5 w-5";
  const colors: [Light, string, string][] = [
    ["red", "bg-signal-red", "shadow-[0_0_14px_var(--signal-red)]"],
    ["yellow", "bg-signal-yellow", "shadow-[0_0_14px_var(--signal-yellow)]"],
    ["green", "bg-signal-green", "shadow-[0_0_14px_var(--signal-green)]"],
  ];
  return (
    <div className="flex flex-col items-center gap-1">
      <div
        role="img"
        aria-label={`${label ?? "Signal"}: ${state}`}
        className="flex flex-col gap-1 rounded-lg border bg-background p-1.5"
      >
        {colors.map(([c, bg, glow]) => (
          <span
            key={c}
            className={cn(
              "rounded-full transition-all duration-300",
              lamp,
              c === state ? cn(bg, glow, "lamp-on") : "bg-muted",
            )}
          />
        ))}
      </div>
      {label && <span className="text-[10px] text-muted-foreground">{label}</span>}
    </div>
  );
}

export function Disclaimer() {
  return (
    <div className="flex items-start gap-2 rounded-xl border border-signal-yellow/40 bg-signal-yellow/10 px-3 py-2 text-xs text-foreground">
      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-signal-yellow" />
      <p>
        Research simulation only. GPS, traffic and signal data are simulated; no real traffic
        signals or ambulances are controlled. Road geometry comes from OpenStreetMap.
      </p>
    </div>
  );
}

export function useLive(s: PaceSim) {
  const sim = s.sim;
  const active = s.active;
  const next = sim?.nextSignal ?? null;
  const elapsed = sim?.t ?? 0;
  const eta = sim ? sim.etaSec() : (active?.expected.timeSec ?? 0);
  const total = active?.plan.path.total ?? 0;
  const projected = sim?.arrived ? elapsed : elapsed + eta;
  const baseline = active?.baseline.timeSec ?? 0;
  const savings = computeSavings(baseline, s.cfg.scenario === 1 ? baseline : projected);
  const seg = sim ? sim.segmentAt(sim.dist) : null;
  return {
    sim,
    next,
    nextLight: sim && next ? sim.lights(next.index) : null,
    elapsed,
    eta: sim?.arrived ? 0 : eta,
    total,
    dist: sim?.dist ?? 0,
    remaining: sim?.remaining ?? total,
    progress: total ? ((sim?.dist ?? 0) / total) * 100 : 0,
    speedKmh: (sim?.speed ?? 0) * 3.6,
    pos: sim?.position().pos ?? s.start.pos,
    seg,
    projected,
    baseline,
    savings,
  };
}

export function SimControls({ s }: { s: PaceSim }) {
  const btn =
    "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors disabled:opacity-40";
  return (
    <div className="flex flex-wrap items-center gap-2">
      {(s.status === "idle" || s.status === "arrived") && (
        <button
          className={cn(btn, "bg-primary text-primary-foreground hover:bg-primary/90")}
          onClick={s.startSim}
          disabled={!s.active}
        >
          <Play className="h-4 w-4" /> {s.status === "arrived" ? "Run again" : "Start"}
        </button>
      )}
      {s.status === "running" && (
        <button className={cn(btn, "bg-secondary hover:bg-accent")} onClick={s.pause}>
          <Pause className="h-4 w-4" /> Pause
        </button>
      )}
      {s.status === "paused" && (
        <button
          className={cn(btn, "bg-primary text-primary-foreground hover:bg-primary/90")}
          onClick={s.resume}
        >
          <Play className="h-4 w-4" /> Resume
        </button>
      )}
      <button
        className={cn(btn, "bg-secondary hover:bg-accent")}
        onClick={s.reset}
        disabled={s.status === "idle"}
      >
        {s.locked ? <Square className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />}{" "}
        {s.locked ? "Stop" : "Reset"}
      </button>
      <label className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
        Sim speed
        <select
          className="rounded-md border bg-surface px-2 py-1.5 text-sm text-foreground"
          value={s.cfg.speedX}
          onChange={(e) => s.update("speedX", Number(e.target.value))}
        >
          {[5, 10, 20, 40, 60].map((v) => (
            <option key={v} value={v}>
              {v}×
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

export function JourneyProgress({ s }: { s: PaceSim }) {
  const l = useLive(s);
  return (
    <div>
      <div className="mb-1.5 flex justify-between gap-2 text-xs text-muted-foreground">
        <span className="truncate">{s.start.name}</span>
        <span className="tabular-nums">{l.progress.toFixed(0)}%</span>
        <span className="truncate text-right">{s.hospital.name}</span>
      </div>
      <div
        className="h-3 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-label="Emergency journey progress"
        aria-valuenow={Math.round(l.progress)}
      >
        <div
          className="h-full rounded-full bg-linear-to-r from-primary to-signal-green transition-[width] duration-200"
          style={{ width: `${l.progress}%` }}
        />
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">
        {s.status === "arrived"
          ? `Arrived in ${fmtDuration(l.elapsed)} (simulated time)`
          : s.status === "idle"
            ? s.active
              ? "Ready. Press Start to dispatch the ambulance."
              : "Generating route from OpenStreetMap…"
            : `Elapsed ${fmtDuration(l.elapsed)} · ETA ${fmtDuration(l.eta)}`}
      </p>
    </div>
  );
}

const field =
  "w-full rounded-lg border bg-surface px-3 py-2 text-sm text-foreground disabled:opacity-60";

export function RegistrationForm({ s }: { s: PaceSim }) {
  const d = s.locked;
  return (
    <div className="space-y-3">
      <div>
        <label htmlFor="amb-id" className="mb-1 block text-xs font-medium text-muted-foreground">
          Ambulance ID
        </label>
        <input
          id="amb-id"
          className={field}
          value={s.cfg.ambulanceId}
          disabled={d}
          onChange={(e) => s.update("ambulanceId", e.target.value)}
        />
      </div>
      <div>
        <label htmlFor="start" className="mb-1 block text-xs font-medium text-muted-foreground">
          Starting location
        </label>
        <select
          id="start"
          className={field}
          value={s.cfg.startId}
          disabled={d}
          onChange={(e) => s.update("startId", e.target.value)}
        >
          {START_LOCATIONS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="hospital" className="mb-1 block text-xs font-medium text-muted-foreground">
          Destination hospital
        </label>
        <select
          id="hospital"
          className={field}
          value={s.cfg.hospitalId}
          disabled={d}
          onChange={(e) => s.update("hospitalId", e.target.value)}
        >
          {HOSPITALS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <fieldset disabled={d}>
        <legend className="mb-1 block text-xs font-medium text-muted-foreground">
          Emergency priority
        </legend>
        <div className="grid grid-cols-3 gap-1 rounded-lg border bg-surface p-1">
          {(["critical", "high", "normal"] as const).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={s.cfg.priority === p}
              onClick={() => s.update("priority", p)}
              className={cn(
                "rounded-md py-1.5 text-xs font-semibold capitalize transition-colors",
                s.cfg.priority === p
                  ? p === "critical"
                    ? "bg-signal-red text-foreground"
                    : p === "high"
                      ? "bg-signal-yellow text-primary-foreground"
                      : "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent",
              )}
            >
              {p}
            </button>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor="scenario" className="mb-1 block text-xs font-medium text-muted-foreground">
          Simulation scenario
        </label>
        <select
          id="scenario"
          className={field}
          value={s.cfg.scenario}
          disabled={d}
          onChange={(e) => s.update("scenario", Number(e.target.value) as ScenarioId)}
        >
          {([1, 2, 3] as const).map((id) => (
            <option key={id} value={id}>
              {SCENARIOS[id].name}
            </option>
          ))}
        </select>
        <p className="mt-1 text-[11px] text-muted-foreground">
          {SCENARIOS[s.cfg.scenario].description}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="hour" className="mb-1 block text-xs font-medium text-muted-foreground">
            Time of day · {String(s.cfg.hour).padStart(2, "0")}:00
          </label>
          <input
            id="hour"
            type="range"
            min={0}
            max={23}
            value={s.cfg.hour}
            disabled={d}
            onChange={(e) => s.update("hour", Number(e.target.value))}
            className="w-full accent-primary"
          />
        </div>
        <div>
          <label htmlFor="weather" className="mb-1 block text-xs font-medium text-muted-foreground">
            Weather (simulated)
          </label>
          <select
            id="weather"
            className={field}
            value={s.cfg.weather}
            disabled={d}
            onChange={(e) => s.update("weather", e.target.value as Weather)}
          >
            {(Object.keys(WEATHER_LABEL) as Weather[]).map((w) => (
              <option key={w} value={w}>
                {WEATHER_LABEL[w]}
              </option>
            ))}
          </select>
        </div>
      </div>
      {d && (
        <p className="text-[11px] text-muted-foreground">Stop the simulation to change details.</p>
      )}
    </div>
  );
}

export const levelTone = (l: string | undefined) =>
  (l === "heavy" ? "bad" : l === "moderate" ? "warn" : "good") as "bad" | "warn" | "good";
