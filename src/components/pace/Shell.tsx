/* eslint-disable react-refresh/only-export-components */
import { Link } from "@tanstack/react-router";
import {
  Activity,
  BarChart3,
  BrainCircuit,
  Car,
  LayoutDashboard,
  MapPinned,
  Route as RouteIcon,
  TrafficCone,
} from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Disclaimer } from "./common";

export const SECTIONS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "tracking", label: "Ambulance Tracking", icon: MapPinned },
  { id: "route", label: "Route Optimization", icon: RouteIcon },
  { id: "prediction", label: "AI Traffic Prediction", icon: BrainCircuit },
  { id: "signals", label: "Traffic Signal Control", icon: TrafficCone },
  { id: "simulation", label: "Traffic Simulation", icon: Car },
  { id: "performance", label: "Performance Analysis", icon: BarChart3 },
] as const;
export type SectionId = (typeof SECTIONS)[number]["id"];
export const isSection = (v: unknown): v is SectionId => SECTIONS.some((s) => s.id === v);

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground">
        <Activity className="h-5 w-5" />
      </div>
      <div className="min-w-0">
        <div className="font-display text-lg font-bold leading-none tracking-tight">PACE</div>
        <div className="truncate text-[10px] text-muted-foreground">
          Predictive Ambulance Corridor Engine
        </div>
      </div>
    </div>
  );
}

export function Shell({ section, children }: { section: SectionId; children: ReactNode }) {
  const current = SECTIONS.find((s) => s.id === section)!;
  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[250px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen flex-col gap-6 border-r bg-sidebar p-4 lg:flex">
        <Brand />
        <nav aria-label="Sections" className="flex flex-col gap-1">
          {SECTIONS.map((s) => (
            <Link
              key={s.id}
              to="/"
              search={{ section: s.id }}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
                s.id === section
                  ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
                  : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
              )}
            >
              <s.icon className="h-4 w-4" />
              {s.label}
            </Link>
          ))}
        </nav>
        <p className="mt-auto text-[11px] text-muted-foreground">
          M.Sc. Data Science research prototype · Chennai, Tamil Nadu
        </p>
      </aside>
      <div className="min-w-0">
        <header className="sticky top-0 z-[1000] border-b bg-background/90 backdrop-blur lg:hidden">
          <div className="px-4 py-3">
            <Brand />
          </div>
          <nav aria-label="Sections" className="flex gap-1 overflow-x-auto px-3 pb-2">
            {SECTIONS.map((s) => (
              <Link
                key={s.id}
                to="/"
                search={{ section: s.id }}
                ref={
                  s.id === section
                    ? (n) => n?.scrollIntoView({ block: "nearest", inline: "center" })
                    : undefined
                }
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-xs",
                  s.id === section
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-muted-foreground",
                )}
              >
                <s.icon className="h-3.5 w-3.5" />
                {s.label}
              </Link>
            ))}
          </nav>
        </header>
        <main className="mx-auto max-w-[1500px] space-y-4 p-4 sm:p-6">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-primary">
              AI-enabled dynamic green corridor
            </p>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{current.label}</h1>
          </div>
          <Disclaimer />
          {children}
        </main>
      </div>
    </div>
  );
}
