import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { EXTERNAL_NODE_TYPE_DEF, NODE_TYPE_DEFS } from "../nodeTypes";
import type { FlowCrowdLevel } from "../type";
import { coverageColor } from "../utils/observationCoverage";
import { FlowStatusBadge } from "./FlowStatusBadge";
import { CROWD_STROKE, CROWD_STROKE_WIDTH } from "./GraphEdge";
import { NodeTypeIcon } from "./NodeTypeIcon";

const CROWD_LEVELS: FlowCrowdLevel[] = ["low", "mid", "high"];

export function GraphLegend({
  mode,
  className,
  children,
}: {
  mode: "structure" | "coverage" | "flow";
  className?: string;
  children?: ReactNode;
}) {
  const t = useTranslations("Graph.legend");
  const tFlow = useTranslations("FlowConsole.map");

  return (
    <ul
      aria-label={t("title")}
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-foreground",
        className,
      )}
    >
      {mode === "structure"
        ? [...NODE_TYPE_DEFS, EXTERNAL_NODE_TYPE_DEF].map(({ type }) => (
            <LegendItem key={type}>
              <NodeTypeIcon type={type} className="size-3.5" />
              {t(`nodeType.${type}`)}
            </LegendItem>
          ))
        : null}
      {mode === "coverage" ? (
        <>
          <LegendItem>
            <LegendLine color={coverageColor(1)} width={5} />
            {t("observed")}
          </LegendItem>
          <LegendItem>
            <LegendLine color={coverageColor(0.5)} width={3} dashed />
            {t("unobserved")}
          </LegendItem>
        </>
      ) : null}
      {mode === "flow" ? (
        <>
          {CROWD_LEVELS.map((level) => (
            <LegendItem key={level}>
              <LegendLine
                color={CROWD_STROKE[level]}
                width={CROWD_STROKE_WIDTH[level]}
              />
              {tFlow("crowd", { level: tFlow(`level.${level}`) })}
            </LegendItem>
          ))}
          {(["danger", "closed", "proposed"] as const).map((status) => (
            <LegendItem key={status}>
              <FlowStatusBadge status={status} />
            </LegendItem>
          ))}
        </>
      ) : null}
      <LegendItem>
        <LegendLine arrow="both" />
        {t("bothWays")}
      </LegendItem>
      <LegendItem>
        <LegendLine arrow="end" />
        {t("oneWay")}
      </LegendItem>
      {children}
    </ul>
  );
}

function LegendItem({ children }: { children: ReactNode }) {
  return <li className="flex items-center gap-1.5">{children}</li>;
}

function LegendLine({
  color = "var(--graph-edge-stroke)",
  width = 2,
  dashed = false,
  arrow,
}: {
  color?: string;
  width?: number;
  dashed?: boolean;
  arrow?: "both" | "end";
}) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 32 10"
      className="h-2.5 w-8 shrink-0"
    >
      <path
        d={arrow ? "M 4 5 H 28" : "M 0 5 H 32"}
        stroke={color}
        strokeWidth={width}
        strokeDasharray={dashed ? "6 4" : undefined}
      />
      {arrow ? <path d="M 24 0 L 32 5 L 24 10 z" fill={color} /> : null}
      {arrow === "both" ? <path d="M 8 0 L 0 5 L 8 10 z" fill={color} /> : null}
    </svg>
  );
}
