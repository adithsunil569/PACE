import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import { offsetPoint, pointAt, slicePath, type LatLng } from "@/lib/sim/geo";
import type { Plan, Simulation } from "@/lib/sim/engine";

interface Props {
  plan: Plan | null;
  sim: Simulation | null;
  frame: number;
  start: LatLng;
  hospital: { pos: LatLng; name: string };
  alternatives?: LatLng[][];
  showVehicles?: boolean;
  className?: string;
}

export function MapView({
  plan,
  sim,
  frame,
  start,
  hospital,
  alternatives,
  showVehicles,
  className,
}: Props) {
  const el = useRef<HTMLDivElement>(null);
  const lib = useRef<typeof Leaflet | null>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const staticLayer = useRef<Leaflet.LayerGroup | null>(null);
  const dynLayer = useRef<Leaflet.LayerGroup | null>(null);
  const amb = useRef<Leaflet.Marker | null>(null);
  const trail = useRef<Leaflet.Polyline | null>(null);
  const sigMarkers = useRef<{ m: Leaflet.Marker; state: string }[]>([]);
  const vehMarkers = useRef<Leaflet.CircleMarker[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void import("leaflet").then((mod) => {
      if (cancelled || !el.current) return;
      const L = ((mod as unknown as { default?: typeof Leaflet }).default ?? mod) as typeof Leaflet;
      lib.current = L;
      const m = L.map(el.current, { zoomControl: true }).setView([13.0, 80.2], 12);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "© OpenStreetMap contributors · traffic & signal data simulated",
      }).addTo(m);
      staticLayer.current = L.layerGroup().addTo(m);
      dynLayer.current = L.layerGroup().addTo(m);
      map.current = m;
      setReady(true);
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // Route, congestion colours, signals, endpoints
  useEffect(() => {
    const L = lib.current;
    const m = map.current;
    const layer = staticLayer.current;
    const dyn = dynLayer.current;
    if (!ready || !L || !m || !layer || !dyn) return;
    layer.clearLayers();
    dyn.clearLayers();
    sigMarkers.current = [];
    vehMarkers.current = [];
    amb.current = null;
    trail.current = null;
    for (const alt of alternatives ?? [])
      L.polyline(alt, { className: "route-alt", weight: 4, opacity: 0.8 }).addTo(layer);
    if (plan) {
      for (const seg of plan.segments) {
        L.polyline(slicePath(plan.path, seg.from, seg.to), {
          className: `seg-${seg.prediction.level}`,
          weight: 7,
          opacity: 0.9,
        })
          .bindTooltip(
            `Segment ${seg.index + 1} · ${seg.prediction.level} congestion (${Math.round(seg.prediction.score * 100)}%) · simulated`,
          )
          .addTo(layer);
      }
      sigMarkers.current = plan.signals.map((s) => ({
        m: L.marker(s.pos, {
          icon: L.divIcon({
            className: "",
            html: `<div class="sig-marker sig-red"><span></span></div>`,
            iconSize: [16, 16],
          }),
        })
          .bindTooltip(s.name)
          .addTo(layer),
        state: "red",
      }));
      trail.current = L.polyline([], { className: "route-trail", weight: 4 }).addTo(dyn);
      m.fitBounds(L.latLngBounds(plan.path.points), { padding: [30, 30] });
    }
    L.marker(start, {
      icon: L.divIcon({
        className: "",
        html: `<div class="start-marker"></div>`,
        iconSize: [16, 16],
      }),
    })
      .bindTooltip("Start")
      .addTo(layer);
    L.marker(hospital.pos, {
      icon: L.divIcon({
        className: "",
        html: `<div class="hosp-marker">H</div>`,
        iconSize: [30, 30],
      }),
    })
      .bindTooltip(hospital.name)
      .addTo(layer);
  }, [ready, plan, alternatives, start, hospital]);

  // Live updates
  useEffect(() => {
    const L = lib.current;
    const dyn = dynLayer.current;
    if (!ready || !L || !dyn || !sim || sim.plan !== plan) return;
    sigMarkers.current.forEach((s, i) => {
      const st = sim.lights(i).route;
      if (st !== s.state) {
        s.state = st;
        s.m.setIcon(
          L.divIcon({
            className: "",
            html: `<div class="sig-marker sig-${st}"><span></span></div>`,
            iconSize: [16, 16],
          }),
        );
      }
    });
    if (showVehicles) {
      while (vehMarkers.current.length < sim.vehicles.length)
        vehMarkers.current.push(
          L.circleMarker(start, { radius: 4, weight: 1, fillOpacity: 1, className: "veh" }).addTo(
            dyn,
          ),
        );
      sim.vehicles.forEach((v, i) => {
        const { pos, bearing } = pointAt(sim.plan.path, v.d);
        const mk = vehMarkers.current[i]!;
        mk.setLatLng(offsetPoint(pos, bearing, v.aside ? v.lane * 3 : v.lane));
        const el = mk.getElement();
        if (el) el.setAttribute("class", v.aside ? "veh-aside" : "veh");
      });
    }
    const { pos } = sim.position();
    if (!amb.current)
      amb.current = L.marker(pos, {
        zIndexOffset: 1000,
        icon: L.divIcon({
          className: "",
          html: `<div class="amb-marker" aria-label="Ambulance">🚑</div>`,
          iconSize: [34, 34],
        }),
      }).addTo(dyn);
    else amb.current.setLatLng(pos);
    trail.current?.setLatLngs(slicePath(sim.plan.path, 0, sim.dist));
  }, [ready, frame, sim, plan, showVehicles, start]);

  return <div ref={el} className={className ?? "h-[420px] w-full rounded-xl border"} />;
}
