import { buildPath, haversine, pointAt, type LatLng, type Path } from "./geo";
import { LANDMARKS } from "./data";
import { generateFeatures, predict, type Features, type Prediction, type Weather } from "./ml";
import { seeded } from "./rand";

export type Light = "red" | "yellow" | "green";
export type Mode = "fixed" | "corridor";
export type Priority = "critical" | "high" | "normal";
export type TrafficProfile = "normal" | "heavy";
export type SignalPhase = "normal" | "requested" | "preempt" | "recovery";

export interface Segment {
  index: number;
  from: number;
  to: number;
  features: Features;
  prediction: Prediction;
  heavy: boolean;
}
export interface SignalDef {
  id: string;
  name: string;
  d: number;
  pos: LatLng;
  offset: number;
}
export interface Plan {
  path: Path;
  segments: Segment[];
  signals: SignalDef[];
  mode: Mode;
  priority: Priority;
  traffic: TrafficProfile;
}
export interface LightState {
  route: Light; // ambulance's direction of travel
  cross: Light; // conflicting movements
  phase: SignalPhase;
}

/** Fixed-time cycle (s): route G40 Y4 allRed2, cross G40 Y4 allRed2. */
export const CYCLE = 92;
/** Seconds of lead time before arrival at which a green request is sent. */
export const PREEMPT_LEAD_SEC = 30;
const PRIORITY_FACTOR: Record<Priority, number> = { critical: 1.1, high: 1, normal: 0.92 };

export function fixedLights(t: number, offset: number): LightState {
  const p = (((t + offset) % CYCLE) + CYCLE) % CYCLE;
  if (p < 40) return { route: "green", cross: "red", phase: "normal" };
  if (p < 44) return { route: "yellow", cross: "red", phase: "normal" };
  if (p < 46) return { route: "red", cross: "red", phase: "normal" };
  if (p < 86) return { route: "red", cross: "green", phase: "normal" };
  if (p < 90) return { route: "red", cross: "yellow", phase: "normal" };
  return { route: "red", cross: "red", phase: "normal" };
}

export function ambulanceSpeedKmh(score: number, mode: Mode, priority: Priority): number {
  const base = mode === "corridor" ? 62 * (1 - 0.28 * score) : 62 * (1 - 0.62 * score);
  return Math.max(10, base * PRIORITY_FACTOR[priority]);
}

function junctionName(k: number, pos: LatLng): string {
  let best = "";
  let bd = Infinity;
  for (const l of LANDMARKS) {
    const d = haversine(pos, l.pos);
    if (d < bd) {
      bd = d;
      best = l.name;
    }
  }
  return bd < 2500 ? `J${k} · ${best}` : `J${k} · Junction ${k}`;
}

export interface PlanOptions {
  seed: string;
  hour: number;
  weather: Weather;
  traffic: TrafficProfile;
  heavyShare: number;
  mode: Mode;
  priority: Priority;
}

export function buildPlan(points: LatLng[], o: PlanOptions): Plan {
  const path = buildPath(points);
  const r = seeded(`${o.seed}|signals`);
  const n = Math.max(4, Math.min(14, Math.round(path.total / 1700)));
  const gap = path.total / (n + 1);
  const signals: SignalDef[] = [];
  for (let k = 1; k <= n; k++) {
    const d = gap * k + (r() - 0.5) * gap * 0.4;
    const pos = pointAt(path, d).pos;
    signals.push({
      id: `J${k}`,
      name: junctionName(k, pos),
      d,
      pos,
      offset: Math.floor(r() * CYCLE),
    });
  }
  const bounds = [0, ...signals.map((s) => s.d), path.total];
  const sr = seeded(`${o.seed}|segments|${o.hour}|${o.weather}`);
  const segments: Segment[] = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const heavy = sr() < o.heavyShare && o.traffic === "heavy";
    const features = generateFeatures(sr, o.hour, o.weather, heavy);
    segments.push({
      index: i,
      from: bounds[i]!,
      to: bounds[i + 1]!,
      features,
      prediction: predict(features),
      heavy,
    });
  }
  return { path, segments, signals, mode: o.mode, priority: o.priority, traffic: o.traffic };
}

export function avgCongestion(plan: Plan): number {
  const total = plan.path.total || 1;
  return plan.segments.reduce((s, g) => s + g.prediction.score * (g.to - g.from), 0) / total;
}

interface SignalRuntime {
  requestAt?: number;
  wasRouteGreen: boolean;
  wasRouteYellow: boolean;
  wasCrossActive: boolean;
  greenLogged: boolean;
  passed: boolean;
  passedAt?: number;
}
export interface SimEvent {
  t: number;
  kind: "request" | "green" | "restore" | "stop" | "info" | "arrive";
  text: string;
}
export interface Vehicle {
  d: number;
  lane: number;
  speed: number;
  aside: boolean;
}
export interface Sample {
  t: number;
  speedKmh: number;
  distKm: number;
  congestion: number;
  pos: LatLng;
}
export interface RunResult {
  timeSec: number;
  waitSec: number;
  stops: number;
  coordinated: number;
  avgCongestion: number;
  distanceKm: number;
}

export class Simulation {
  t = 0;
  dist = 0;
  speed = 0;
  arrived = false;
  waitTime = 0;
  stops = 0;
  coordinated = 0;
  safetyViolations = 0;
  vehicles: Vehicle[] = [];
  readonly rt: SignalRuntime[];
  readonly events: SimEvent[] = [];
  readonly samples: Sample[] = [];
  private nextIdx = 0;
  private lastSample = -Infinity;
  private isStopped = true;

  constructor(
    readonly plan: Plan,
    opts: { vehicles?: boolean } = {},
  ) {
    this.rt = plan.signals.map(() => ({
      wasRouteGreen: false,
      wasRouteYellow: false,
      wasCrossActive: false,
      greenLogged: false,
      passed: false,
    }));
    if (opts.vehicles) this.spawnVehicles();
  }

  private spawnVehicles() {
    const r = seeded(`vehicles|${this.plan.path.total.toFixed(0)}|${this.plan.traffic}`);
    const perKm = this.plan.traffic === "heavy" ? 6 : 3.5;
    const count = Math.max(20, Math.min(120, Math.round((this.plan.path.total / 1000) * perKm)));
    for (let i = 0; i < count; i++) {
      this.vehicles.push({
        d: r() * this.plan.path.total,
        lane: r() < 0.5 ? -4 : 4,
        speed: 0,
        aside: false,
      });
    }
  }

  segmentAt(d: number): Segment {
    for (const s of this.plan.segments) if (d < s.to) return s;
    return this.plan.segments[this.plan.segments.length - 1]!;
  }

  lights(i: number, t = this.t): LightState {
    const sig = this.plan.signals[i]!;
    const r = this.rt[i]!;
    if (r.passedAt !== undefined) {
      const e = t - r.passedAt;
      if (e < 4) return { route: "yellow", cross: "red", phase: "recovery" };
      if (e < 6) return { route: "red", cross: "red", phase: "recovery" };
      if (e < 26) return { route: "red", cross: "green", phase: "recovery" };
      if (e < 30) return { route: "red", cross: "yellow", phase: "recovery" };
      if (e < 32) return { route: "red", cross: "red", phase: "recovery" };
      return fixedLights(t, sig.offset);
    }
    if (r.requestAt !== undefined) {
      if (r.wasRouteGreen) return { route: "green", cross: "red", phase: "preempt" };
      const e = t - r.requestAt;
      if (e < 4)
        return {
          route: r.wasRouteYellow ? "yellow" : "red",
          cross: r.wasCrossActive ? "yellow" : "red",
          phase: "requested",
        };
      if (e < 6) return { route: "red", cross: "red", phase: "requested" };
      return { route: "green", cross: "red", phase: "preempt" };
    }
    return fixedLights(t, sig.offset);
  }

  get nextSignal(): { index: number; sig: SignalDef; distance: number } | null {
    const sig = this.plan.signals[this.nextIdx];
    return sig ? { index: this.nextIdx, sig, distance: sig.d - this.dist } : null;
  }

  get remaining(): number {
    return Math.max(0, this.plan.path.total - this.dist);
  }

  position() {
    return pointAt(this.plan.path, this.dist);
  }

  targetSpeed(d = this.dist): number {
    return (
      ambulanceSpeedKmh(this.segmentAt(d).prediction.score, this.plan.mode, this.plan.priority) /
      3.6
    );
  }

  /** Predicted seconds to destination from current state. */
  etaSec(): number {
    let eta = 0;
    for (const s of this.plan.segments) {
      const from = Math.max(s.from, this.dist);
      if (s.to <= from) continue;
      eta +=
        (s.to - from) /
        (ambulanceSpeedKmh(s.prediction.score, this.plan.mode, this.plan.priority) / 3.6);
    }
    if (this.plan.mode === "fixed") eta += (this.plan.signals.length - this.nextIdx) * 22;
    return eta;
  }

  private request(i: number) {
    const r = this.rt[i]!;
    const sig = this.plan.signals[i]!;
    const cur = fixedLights(this.t, sig.offset);
    r.requestAt = this.t;
    r.wasRouteGreen = cur.route === "green";
    r.wasRouteYellow = cur.route === "yellow";
    r.wasCrossActive = cur.cross !== "red";
    const eta = (sig.d - this.dist) / Math.max(this.speed, this.targetSpeed(), 1);
    this.events.push({
      t: this.t,
      kind: "request",
      text: `Green request sent to ${sig.name} · ETA ${Math.round(eta)}s`,
    });
  }

  step(dt: number) {
    if (this.arrived) return;
    this.t += dt;
    const signals = this.plan.signals;
    let target = this.targetSpeed();

    if (this.plan.mode === "corridor") {
      const reach = Math.max(300, Math.max(this.speed, target) * PREEMPT_LEAD_SEC);
      for (let j = this.nextIdx; j < signals.length; j++) {
        if (signals[j]!.d - this.dist > reach) break;
        if (this.rt[j]!.requestAt === undefined) this.request(j);
      }
    }

    for (let j = 0; j < signals.length; j++) {
      const r = this.rt[j]!;
      const L = this.lights(j);
      if (L.route === "green" && L.cross === "green") this.safetyViolations++;
      if (r.requestAt !== undefined && !r.greenLogged && L.route === "green" && !r.passed) {
        r.greenLogged = true;
        this.events.push({
          t: this.t,
          kind: "green",
          text: `${signals[j]!.name} GREEN for ambulance · cross traffic held RED`,
        });
      }
    }

    const next = this.nextSignal;
    let redAhead = false;
    if (next) {
      const L = this.lights(next.index).route;
      redAhead = L === "red" || (L === "yellow" && next.distance > 12);
      if (redAhead && next.distance < 90)
        target = Math.min(target, Math.max(0, (next.distance - 4) / 4));
    }

    const a = target > this.speed ? 2.2 : -4.5;
    this.speed =
      a > 0 ? Math.min(target, this.speed + a * dt) : Math.max(target, this.speed + a * dt);
    this.speed = Math.max(0, this.speed);
    let nd = this.dist + this.speed * dt;
    if (next && redAhead && this.dist <= next.sig.d - 2 && nd > next.sig.d - 2) {
      nd = next.sig.d - 2;
      this.speed = 0;
    }
    this.dist = nd;

    if (this.speed < 0.5) {
      this.waitTime += dt;
      if (!this.isStopped && next) {
        this.stops++;
        this.events.push({
          t: this.t,
          kind: "stop",
          text: `Ambulance stopped at red signal ${next.sig.name}`,
        });
      }
      this.isStopped = true;
    } else if (this.speed > 2) this.isStopped = false;

    while (this.nextIdx < signals.length && this.dist > signals[this.nextIdx]!.d + 15) {
      const r = this.rt[this.nextIdx]!;
      r.passed = true;
      if (r.requestAt !== undefined) {
        r.passedAt = this.t;
        this.coordinated++;
        this.events.push({
          t: this.t,
          kind: "restore",
          text: `${signals[this.nextIdx]!.name} passed · restoring normal cycle`,
        });
      }
      this.nextIdx++;
    }

    if (this.dist >= this.plan.path.total) {
      this.dist = this.plan.path.total;
      this.arrived = true;
      this.speed = 0;
      this.events.push({ t: this.t, kind: "arrive", text: "Ambulance reached the hospital" });
    }

    if (this.vehicles.length) this.stepVehicles(dt);
    if (this.t - this.lastSample >= 10 || this.arrived) {
      this.lastSample = this.t;
      this.samples.push({
        t: this.t,
        speedKmh: this.speed * 3.6,
        distKm: this.dist / 1000,
        congestion: this.segmentAt(this.dist).prediction.score,
        pos: this.position().pos,
      });
    }
  }

  private stepVehicles(dt: number) {
    const total = this.plan.path.total;
    const signals = this.plan.signals;
    for (const v of this.vehicles) {
      let vt = this.segmentAt(v.d).prediction.expectedSpeedKmh / 3.6;
      for (let j = 0; j < signals.length; j++) {
        const delta = signals[j]!.d - v.d;
        if (delta > 0 && delta < 25) {
          if (this.lights(j).route !== "green") vt = Math.max(0, (delta - 3) / 3);
          break;
        }
      }
      v.aside =
        this.plan.mode === "corridor" && !this.arrived && v.d > this.dist && v.d - this.dist < 250;
      if (v.aside) vt *= 0.4;
      v.speed = vt;
      v.d += vt * dt;
      if (v.d > total) v.d -= total;
    }
  }

  static runHeadless(plan: Plan, maxT = 6 * 3600): RunResult {
    const s = new Simulation(plan);
    while (!s.arrived && s.t < maxT) s.step(0.5);
    return {
      timeSec: s.t,
      waitSec: s.waitTime,
      stops: s.stops,
      coordinated: s.coordinated,
      avgCongestion: avgCongestion(plan),
      distanceKm: plan.path.total / 1000,
    };
  }
}

/** Time Saved = Normal − Green corridor; % = Saved / Normal × 100 */
export function computeSavings(normalSec: number, corridorSec: number) {
  const saved = normalSec - corridorSec;
  return { saved, percent: normalSec > 0 ? (saved / normalSec) * 100 : 0 };
}
