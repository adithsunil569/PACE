export type LatLng = [number, number];
const R = 6371000;
const toR = Math.PI / 180;

export function haversine(a: LatLng, b: LatLng): number {
  const dLat = (b[0] - a[0]) * toR;
  const dLng = (b[1] - a[1]) * toR;
  const s =
    Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * toR) * Math.cos(b[0] * toR) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export interface Path {
  points: LatLng[];
  cum: number[];
  total: number;
}

export function buildPath(points: LatLng[]): Path {
  const cum = [0];
  for (let i = 1; i < points.length; i++)
    cum.push((cum[i - 1] ?? 0) + haversine(points[i - 1]!, points[i]!));
  return { points, cum, total: cum[cum.length - 1] ?? 0 };
}

function indexAt(p: Path, d: number): number {
  let lo = 0;
  let hi = p.cum.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if ((p.cum[mid] ?? 0) <= d) lo = mid;
    else hi = mid;
  }
  return lo;
}

export function pointAt(p: Path, dist: number): { pos: LatLng; bearing: number } {
  const first = p.points[0] ?? [0, 0];
  if (p.points.length < 2) return { pos: first, bearing: 0 };
  const d = Math.max(0, Math.min(p.total, dist));
  const i = indexAt(p, d);
  const a = p.points[i]!;
  const b = p.points[Math.min(i + 1, p.points.length - 1)]!;
  const segLen = (p.cum[i + 1] ?? 0) - (p.cum[i] ?? 0);
  const f = segLen > 0 ? (d - (p.cum[i] ?? 0)) / segLen : 0;
  const pos: LatLng = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  const y = Math.sin((b[1] - a[1]) * toR) * Math.cos(b[0] * toR);
  const x =
    Math.cos(a[0] * toR) * Math.sin(b[0] * toR) -
    Math.sin(a[0] * toR) * Math.cos(b[0] * toR) * Math.cos((b[1] - a[1]) * toR);
  const bearing = (Math.atan2(y, x) / toR + 360) % 360;
  return { pos, bearing };
}

/** Points of the path between two distances (inclusive endpoints). */
export function slicePath(p: Path, from: number, to: number): LatLng[] {
  const out: LatLng[] = [pointAt(p, from).pos];
  for (let i = 0; i < p.points.length; i++) {
    const c = p.cum[i] ?? 0;
    if (c > from && c < to) out.push(p.points[i]!);
  }
  out.push(pointAt(p, to).pos);
  return out;
}

/** Shift a point sideways (metres, + = right of travel direction). */
export function offsetPoint(pos: LatLng, bearing: number, metres: number): LatLng {
  const b = bearing * toR;
  const north = -Math.sin(b) * metres;
  const east = Math.cos(b) * metres;
  return [pos[0] + north / 111320, pos[1] + east / (111320 * Math.cos(pos[0] * toR))];
}
