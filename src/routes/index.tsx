import { createFileRoute } from "@tanstack/react-router";
import { useSimulation } from "@/hooks/use-simulation";
import { Shell, isSection, type SectionId } from "@/components/pace/Shell";
import {
  Overview,
  Performance,
  Prediction,
  RouteOpt,
  Signals,
  Tracking,
  TrafficSim,
} from "@/components/pace/sections";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { section?: SectionId } => {
    const v = search["section"];
    return isSection(v) ? { section: v } : {};
  },
  head: () => ({
    meta: [
      { title: "PACE · Predictive Ambulance Corridor Engine" },
      {
        name: "description",
        content:
          "Research simulation of an AI-enabled ambulance green corridor with intelligent traffic signal coordination in Chennai.",
      },
      { property: "og:title", content: "PACE · Predictive Ambulance Corridor Engine" },
      {
        property: "og:description",
        content:
          "Simulated AI green corridor: traffic prediction, signal coordination and live ambulance tracking.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const { section = "overview" } = Route.useSearch();
  const s = useSimulation();
  return (
    <Shell section={section}>
      {section === "overview" && <Overview s={s} />}
      {section === "tracking" && <Tracking s={s} />}
      {section === "route" && <RouteOpt s={s} />}
      {section === "prediction" && <Prediction s={s} />}
      {section === "signals" && <Signals s={s} />}
      {section === "simulation" && <TrafficSim s={s} />}
      {section === "performance" && <Performance s={s} />}
    </Shell>
  );
}
