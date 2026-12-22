import { useFormatter, useTranslations } from "next-intl";
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import type { GraphData, GraphEdgeType, GraphNodeType } from "../../type";
import {
  coverageColor,
  deriveObservationCoverage,
  isObservedRoute,
} from "../../utils/observationCoverage";
import { relatedElementsOf } from "../../utils/relatedElements";

export function ObservationCoverageSummary({ graph }: { graph: GraphData }) {
  const t = useTranslations("Graph.observationCoverage");
  const observedRoutes = graph.edges.filter(isObservedRoute).length;
  const weakPoints = [
    ...deriveObservationCoverage(graph.edges).values(),
  ].filter((c) => c.observedRoutes < c.totalRoutes).length;

  return (
    <div className="space-y-1 rounded-md bg-muted p-2">
      <p className="text-sm font-semibold text-foreground">
        {t("observedRoutes", {
          observed: observedRoutes,
          total: graph.edges.length,
        })}
      </p>
      <div
        aria-hidden
        className="h-2 overflow-hidden rounded-full bg-foreground/15"
      >
        <div
          className="h-full rounded-full"
          style={{
            width: `${graph.edges.length ? (observedRoutes / graph.edges.length) * 100 : 0}%`,
            background: coverageColor(1),
          }}
        />
      </div>
      <p
        className={`text-xs ${weakPoints > 0 ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground"}`}
      >
        {t("weakPoints", { count: weakPoints })}
      </p>
      <AccordionItem>
        <AccordionTrigger className="py-1 text-xs">
          {t("title")}
        </AccordionTrigger>
        <AccordionContent className="pb-0">
          <CoverageLegend />
          <p className="text-xs text-muted-foreground">{t("description")}</p>
        </AccordionContent>
      </AccordionItem>
    </div>
  );
}

function CoverageLegend() {
  const t = useTranslations("Graph.observationCoverage");
  const format = useFormatter();

  return (
    <div className="space-y-1 py-1">
      <div
        aria-hidden
        className="h-2 rounded-full"
        style={{
          background: `linear-gradient(to right, ${coverageColor(0.5)}, ${coverageColor(0.75)}, ${coverageColor(1)})`,
        }}
      />
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>{format.number(0.5, { style: "percent" })}</span>
        <span>{format.number(1, { style: "percent" })}</span>
      </div>
      <p className="text-xs text-muted-foreground">{t("legendRoute")}</p>
    </div>
  );
}

export function NodeObservationCoverage({
  node,
  graph,
}: {
  node: GraphNodeType;
  graph: GraphData;
}) {
  const t = useTranslations("Graph.observationCoverage");
  const coverage = deriveObservationCoverage(graph.edges).get(node.id);

  return (
    <div className="space-y-1">
      <p className="text-xs text-foreground">
        {coverage
          ? t("node", {
              observed: coverage.observedRoutes,
              total: coverage.totalRoutes,
              ratio: coverage.ratio,
            })
          : t("nodeWithoutRoutes")}
      </p>
      <p className="text-xs text-muted-foreground">{t("nodeHint")}</p>
    </div>
  );
}

export function EdgeObservationCoverage({
  edge,
  graph,
}: {
  edge: GraphEdgeType;
  graph: GraphData;
}) {
  const t = useTranslations("Graph.observationCoverage");

  if (isObservedRoute(edge)) {
    return <p className="text-xs text-foreground">{t("edgeObserved")}</p>;
  }

  const before = deriveObservationCoverage(graph.edges);
  const after = deriveObservationCoverage(
    graph.edges.map((e) =>
      e.id === edge.id && e.data
        ? { ...e, data: { ...e.data, observationPointIds: [edge.id] } }
        : e,
    ),
  );
  const { source, target } = relatedElementsOf(graph, edge);
  const endpoints = source.id === target.id ? [source] : [source, target];

  return (
    <div className="space-y-1">
      <p className="text-xs text-amber-700 dark:text-amber-400">
        {t("edgeUnobserved")}
      </p>
      <ul className="space-y-0.5">
        {endpoints.map((endpoint) => (
          <li key={endpoint.id} className="text-xs text-foreground">
            {t("edgePreview", {
              label: endpoint.label,
              before: before.get(endpoint.id)?.ratio ?? 0,
              after: after.get(endpoint.id)?.ratio ?? 0,
            })}
          </li>
        ))}
      </ul>
    </div>
  );
}
