import { useEffect, useMemo, useState } from "react";
import type { PaceSim } from "@/hooks/use-simulation";
import { listJourneys, type Journey } from "@/lib/journeys";
import { fmtDuration } from "@/lib/sim/scenarios";
import { Card } from "./common";

export function SavedJourneys({ s }: { s: PaceSim }) {
  const [rows, setRows] = useState<Journey[] | null>(null);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState<"all" | "1" | "2" | "3">("all");
  useEffect(() => {
    listJourneys().then(
      (r) => {
        setRows(r);
        setError(false);
      },
      () => setError(true),
    );
  }, [s.savedCount]);
  const shown = useMemo(
    () => (rows ?? []).filter((r) => filter === "all" || String(r.scenario) === filter),
    [rows, filter],
  );
  const avg = (k: keyof Journey) =>
    shown.length ? shown.reduce((a, r) => a + Number(r[k]), 0) / shown.length : 0;
  const status = {
    idle: "",
    saving: "Saving this run…",
    saved: "This run was saved",
    error: "Couldn't save this run",
  }[s.saveState];

  return (
    <Card
      title="Saved journeys"
      subtitle="Every finished simulated run is saved automatically for the team to compare"
      action={
        <div className="flex items-center gap-2">
          {status && (
            <span
              className={
                s.saveState === "error"
                  ? "text-xs text-signal-red"
                  : "text-xs text-muted-foreground"
              }
            >
              {status}
            </span>
          )}
          <select
            aria-label="Filter by scenario"
            value={filter}
            onChange={(e) => setFilter(e.target.value as typeof filter)}
            className="rounded-md border border-border bg-surface px-2 py-1 text-xs"
          >
            <option value="all">All scenarios</option>
            <option value="1">Scenario 1</option>
            <option value="2">Scenario 2</option>
            <option value="3">Scenario 3</option>
          </select>
        </div>
      }
    >
      {error ? (
        <p className="text-sm text-signal-red">Saved journeys couldn't be loaded.</p>
      ) : rows === null ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No saved journeys yet. Run a simulation to the hospital to save one.
        </p>
      ) : (
        <>
          <div className="mb-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            <div className="rounded-lg bg-surface p-2">
              <div className="text-muted-foreground">Journeys</div>
              <div className="text-base font-semibold">{shown.length}</div>
            </div>
            <div className="rounded-lg bg-surface p-2">
              <div className="text-muted-foreground">Avg travel time</div>
              <div className="text-base font-semibold">{fmtDuration(avg("travel_sec"))}</div>
            </div>
            <div className="rounded-lg bg-surface p-2">
              <div className="text-muted-foreground">Avg time saved</div>
              <div className="text-base font-semibold text-signal-green">
                {fmtDuration(avg("saved_sec"))}
              </div>
            </div>
            <div className="rounded-lg bg-surface p-2">
              <div className="text-muted-foreground">Avg reduction</div>
              <div className="text-base font-semibold text-primary">
                {avg("reduction_pct").toFixed(1)}%
              </div>
            </div>
          </div>
          <div className="max-h-96 overflow-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="sticky top-0 bg-card text-muted-foreground">
                <tr>
                  {[
                    "When",
                    "Ambulance",
                    "From → To",
                    "Scenario",
                    "Distance",
                    "Travel",
                    "Normal",
                    "Saved",
                    "Reduction",
                    "Stops",
                    "Signals",
                  ].map((h) => (
                    <th key={h} className="px-2 py-1.5 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} className="border-t border-border">
                    <td className="px-2 py-1.5 whitespace-nowrap">
                      {new Date(r.created_at).toLocaleString()}
                    </td>
                    <td className="px-2 py-1.5 font-mono">{r.ambulance_id}</td>
                    <td className="px-2 py-1.5">
                      {r.start_name} → {r.hospital_name}
                      {r.rerouted ? " (re-routed)" : ""}
                    </td>
                    <td className="px-2 py-1.5">
                      S{r.scenario} · {r.priority}
                    </td>
                    <td className="px-2 py-1.5">{Number(r.distance_km).toFixed(1)} km</td>
                    <td className="px-2 py-1.5">{fmtDuration(Number(r.travel_sec))}</td>
                    <td className="px-2 py-1.5">{fmtDuration(Number(r.normal_sec))}</td>
                    <td className="px-2 py-1.5 text-signal-green">
                      {fmtDuration(Number(r.saved_sec))}
                    </td>
                    <td className="px-2 py-1.5">{Number(r.reduction_pct).toFixed(1)}%</td>
                    <td className="px-2 py-1.5">{r.stops}</td>
                    <td className="px-2 py-1.5">{r.coordinated}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Card>
  );
}
