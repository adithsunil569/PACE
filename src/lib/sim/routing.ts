import type { LatLng } from "./geo";

export interface RouteCandidate {
  label: string;
  points: LatLng[];
  source: "osm" | "approx";
}

function approxRoute(a: LatLng, b: LatLng): RouteCandidate {
  const pts: LatLng[] = [];
  for (let i = 0; i <= 40; i++) {
    const f = i / 40;
    const bend = Math.sin(f * Math.PI) * 0.01;
    pts.push([a[0] + (b[0] - a[0]) * f + bend, a[1] + (b[1] - a[1]) * f - bend]);
  }
  return { label: "Approximate route (offline)", points: pts, source: "approx" };
}

/** Real road geometry from the public OSRM demo server on OpenStreetMap data; offline fallback. */
export async function fetchRoutes(a: LatLng, b: LatLng): Promise<RouteCandidate[]> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${a[1]},${a[0]};${b[1]},${b[0]}?overview=full&geometries=geojson&alternatives=3`;
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`OSRM ${res.status}`);
    const json = (await res.json()) as {
      routes?: { geometry: { coordinates: [number, number][] } }[];
    };
    const routes = (json.routes ?? []).map((r, i) => ({
      label: i === 0 ? "Primary route" : `Alternative ${i}`,
      points: r.geometry.coordinates.map(([lng, lat]) => [lat, lng] as LatLng),
      source: "osm" as const,
    }));
    if (!routes.length) throw new Error("no route");
    return routes;
  } catch {
    return [approxRoute(a, b)];
  } finally {
    clearTimeout(timer);
  }
}
