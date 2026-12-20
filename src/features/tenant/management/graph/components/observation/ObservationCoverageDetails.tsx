import { useFormatter, useTranslations } from "next-intl";
import type { GraphData, GraphEdgeType, GraphNodeType } from "../../type";
import { isPointNode } from "../../type";
import {
  coverageColor,
  deriveObservationCoverage,
  isObservedRoute,
} from "../../utils/observationCoverage";
import { relatedElementsOf } from "../../utils/relatedElements";

export function ObservationCoverageSummary({ graph }: { graph: GraphData }) {
  const t = useTranslations("Graph.observationCoverage");
  const observedRoutes = graph.edges.filter(isObservedRoute).length;
  const weakPoints = graph.nodes.filter(
    (n) =>
      isPointNode(n) &&
      n.data.observationCoverage &&
      n.data.observationCoverage.observedRoutes <
        n.data.observationCoverage.totalRoutes,
  ).length;

  return (
    <div className="space-y-1 rounded-md bg-muted p-2">
      <p className="text-xs font-medium text-foreground">{t("title")}</p>
      <p className="text-xs text-foreground">
        {t("observedRoutes", {
          observed: observedRoutes,
          total: graph.edges.length,
        })}
      </p>
      <p
        className={`text-xs ${weakPoints > 0 ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground"}`}
      >
        {t("weakPoints", { count: weakPoints })}
      </p>
      <CoverageLegend />
      <p className="text-[10px] text-muted-foreground">{t("description")}</p>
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
      <div className="flex justify-between text-[10px] text-muted-foreground">
        <span>{format.number(0.5, { style: "percent" })}</span>
        <span>{format.number(1, { style: "percent" })}</span>
      </div>
      <p className="text-[10px] text-muted-foreground">{t("legendRoute")}</p>
      <p className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
        <span
          aria-hidden
          className="w-5 border-t-2 border-dashed border-muted-foreground"
        />
        {t("legendDashed")}
      </p>
    </div>
  );
}

export function NodeObservationCoverage({ node }: { node: GraphNodeType }) {
  const t = useTranslations("Graph.observationCoverage");
  const coverage = node.data.observationCoverage;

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
      <p className="text-[10px] text-muted-foreground">{t("nodeHint")}</p>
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
