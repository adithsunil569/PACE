import { seeded } from "./rand";

export type Weather = "clear" | "cloudy" | "rain" | "heavy_rain" | "fog";
export const WEATHER_LABEL: Record<Weather, string> = {
  clear: "Clear",
  cloudy: "Cloudy",
  rain: "Rain",
  heavy_rain: "Heavy rain",
  fog: "Fog / haze",
};
export const weatherSeverity = (w: Weather): number =>
  ({ clear: 0, cloudy: 0.15, rain: 0.55, heavy_rain: 1, fog: 0.6 })[w];

export interface Features {
  vehiclesPerKm: number;
  avgSpeedKmh: number;
  density: number; // 0..1 occupancy
  hour: number; // 0..23
  historical: number; // 0..1 historical congestion index for this hour
  weather: Weather;
}

export type CongestionLevel = "low" | "moderate" | "heavy";
export interface Prediction {
  score: number; // 0..1
  level: CongestionLevel;
  clearanceSec: number;
  expectedSpeedKmh: number; // normal traffic speed
}

/** Typical Chennai weekday profile: morning and evening peaks. */
export function hourProfile(hour: number): number {
  const m = Math.exp(-((hour - 9) ** 2) / 3);
  const e = Math.exp(-((hour - 18.5) ** 2) / 4);
  return Math.min(1, 0.12 + 0.85 * Math.max(m, e));
}

export const FEATURE_NAMES = [
  "Road density",
  "Vehicles / km",
  "Average speed",
  "Historical pattern",
  "Weather severity",
  "Time of day (sin)",
  "Time of day (cos)",
] as const;

function vectorize(f: Features): number[] {
  const a = (2 * Math.PI * f.hour) / 24;
  return [
    f.density,
    Math.min(1.5, f.vehiclesPerKm / 150),
    Math.min(1.2, f.avgSpeedKmh / 60),
    f.historical,
    weatherSeverity(f.weather),
    Math.sin(a),
    Math.cos(a),
  ];
}

const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Synthetic feature generator shared by the dataset and the route segments. Always draws 5 numbers. */
export function generateFeatures(
  r: () => number,
  hour: number,
  weather: Weather,
  heavy: boolean,
): Features {
  const peak = hourProfile(hour);
  const wsev = weatherSeverity(weather);
  const n1 = r(),
    n2 = r(),
    n3 = r(),
    n4 = r(),
    n5 = r();
  const density = clamp(
    0.12 + 0.5 * peak + (n1 - 0.5) * 0.3 + (heavy ? 0.38 : 0) + wsev * 0.1,
    0.03,
    0.98,
  );
  return {
    density,
    vehiclesPerKm: Math.round(density * 140 + n2 * 12),
    avgSpeedKmh: clamp(55 * (1 - 0.75 * density) - wsev * 6 + (n3 - 0.5) * 6, 5, 60),
    hour,
    historical: clamp(peak * 0.8 + n4 * 0.2 + (heavy ? 0.1 : 0), 0, 1),
    weather: n5 >= 0 ? weather : "clear",
  };
}

/** "Ground truth" used only to label the synthetic training dataset. */
function truthScore(f: Features, noise: number): number {
  const x = vectorize(f);
  const z = -2 + 3 * x[0]! + 1 * x[1]! - 1.6 * x[2]! + 1.2 * x[3]! + 0.9 * x[4]!;
  return clamp(sigmoid(z) + noise, 0, 1);
}

export interface SampleRow extends Features {
  congestion: number;
}

const WEATHERS: Weather[] = ["clear", "clear", "cloudy", "rain", "heavy_rain", "fog"];
export function sampleDataset(n = 240): SampleRow[] {
  const r = seeded("pace-dataset-v1");
  const rows: SampleRow[] = [];
  for (let i = 0; i < n; i++) {
    const hour = Math.floor(r() * 24);
    const weather = WEATHERS[Math.floor(r() * WEATHERS.length)] ?? "clear";
    const f = generateFeatures(r, hour, weather, r() < 0.2);
    rows.push({ ...f, congestion: truthScore(f, (r() - 0.5) * 0.08) });
  }
  return rows;
}

export interface TrainedModel {
  weights: number[];
  bias: number;
  trainRows: number;
  testRows: number;
  testMae: number;
  testAccuracy: number; // level classification accuracy
}

export const levelOf = (s: number): CongestionLevel =>
  s < 0.35 ? "low" : s < 0.65 ? "moderate" : "heavy";

/** Logistic regression trained with batch gradient descent on the synthetic dataset. */
export function trainModel(rows = sampleDataset(), epochs = 1500, lr = 0.8): TrainedModel {
  const split = Math.floor(rows.length * 0.83);
  const train = rows.slice(0, split);
  const test = rows.slice(split);
  const X = train.map(vectorize);
  const k = X[0]?.length ?? 0;
  const w = new Array<number>(k).fill(0);
  let b = 0;
  for (let e = 0; e < epochs; e++) {
    const gw = new Array<number>(k).fill(0);
    let gb = 0;
    for (let i = 0; i < X.length; i++) {
      const x = X[i]!;
      const p = sigmoid(x.reduce((s, v, j) => s + v * w[j]!, b));
      const err = p - train[i]!.congestion;
      for (let j = 0; j < k; j++) gw[j]! += err * x[j]!;
      gb += err;
    }
    for (let j = 0; j < k; j++) w[j]! -= (lr * gw[j]!) / X.length;
    b -= (lr * gb) / X.length;
  }
  let mae = 0;
  let correct = 0;
  for (const row of test) {
    const p = sigmoid(vectorize(row).reduce((s, v, j) => s + v * w[j]!, b));
    mae += Math.abs(p - row.congestion);
    if (levelOf(p) === levelOf(row.congestion)) correct++;
  }
  return {
    weights: w,
    bias: b,
    trainRows: train.length,
    testRows: test.length,
    testMae: test.length ? mae / test.length : 0,
    testAccuracy: test.length ? correct / test.length : 0,
  };
}

let cached: TrainedModel | null = null;
export function getModel(): TrainedModel {
  if (!cached) cached = trainModel();
  return cached;
}

export function predict(f: Features, model: TrainedModel = getModel()): Prediction {
  const score = sigmoid(
    vectorize(f).reduce((s, v, j) => s + v * (model.weights[j] ?? 0), model.bias),
  );
  return {
    score,
    level: levelOf(score),
    clearanceSec: Math.round(20 + 160 * score ** 1.5),
    expectedSpeedKmh: Math.max(6, 55 * (1 - 0.75 * score)),
  };
}
