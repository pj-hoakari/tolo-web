import { useFormatter, useLocale, useTranslations } from "next-intl";
import type { GraphData } from "@/features/tenant/management/graph/type";
import { flowTargetName } from "./flowCycle";
import type {
  FlowCycle,
  FlowFallback,
  FlowTarget,
  FlowTriggerEvidence,
  FlowTriggerSource,
  FlowWarning,
} from "./type";

const METRIC_KEYS: Partial<
  Record<
    FlowTriggerSource,
    | "metric.surge"
    | "metric.highStagnation"
    | "metric.puncture"
    | "metric.queueDiversity"
    | "metric.queueExpired"
  >
> = {
  surge: "metric.surge",
  highStagnation: "metric.highStagnation",
  puncture: "metric.puncture",
  queueDiversity: "metric.queueDiversity",
  queueExpired: "metric.queueExpired",
};

const THRESHOLD_KEYS: Partial<
  Record<
    FlowTriggerSource,
    | "threshold.surge"
    | "threshold.highStagnation"
    | "threshold.puncture"
    | "threshold.queueDiversity"
  >
> = {
  surge: "threshold.surge",
  highStagnation: "threshold.highStagnation",
  puncture: "threshold.puncture",
  queueDiversity: "threshold.queueDiversity",
};

export function FlowCyclePanel({
  latestCycle,
  lastOptimizedCycle,
  warnings,
  graph,
}: {
  latestCycle: FlowCycle | null;
  lastOptimizedCycle: FlowCycle | null;
  warnings: FlowWarning[];
  graph: GraphData | null;
}) {
  const t = useTranslations("FlowState.cycle");
  return (
    <section
      aria-labelledby="flow-cycle-title"
      className="flex w-full max-w-3xl flex-col gap-2"
    >
      <h3 id="flow-cycle-title" className="text-lg font-semibold">
        {t("title")}
      </h3>
      {latestCycle ? (
        <>
          <CycleView
            heading="latest"
            cycle={latestCycle}
            warnings={warnings}
            graph={graph}
          />
          {lastOptimizedCycle &&
          lastOptimizedCycle.judgedAt !== latestCycle.judgedAt ? (
            <CycleView
              heading="lastOptimized"
              cycle={lastOptimizedCycle}
              warnings={[]}
              graph={graph}
            />
          ) : null}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{t("none")}</p>
      )}
    </section>
  );
}

function CycleView({
  heading,
  cycle,
  warnings,
  graph,
}: {
  heading: "latest" | "lastOptimized";
  cycle: FlowCycle;
  warnings: FlowWarning[];
  graph: GraphData | null;
}) {
  const t = useTranslations("FlowState.cycle");
  const format = useFormatter();
  const locale = useLocale();
  const time = (iso: string | null) => {
    if (!iso) return "";
    const date = new Date(iso);
    return date.toDateString() === new Date().toDateString()
      ? format.dateTime(date, { timeStyle: "medium" })
      : format.dateTime(date, { dateStyle: "short", timeStyle: "medium" });
  };
  const number = (value: number) =>
    format.number(value, { maximumFractionDigits: 2 });
  const name = (target: FlowTarget) => flowTargetName(target, graph, locale);

  const evidenceText = (evidence: FlowTriggerEvidence) => {
    const label = t(`source.${evidence.source}`);
    const details: string[] = [];
    if (evidence.queued) {
      details.push(
        t(cycle.verdict === "optimized" ? "queuedReleased" : "queued", {
          time: time(evidence.occurredAt),
        }),
      );
    } else {
      const metricKey = METRIC_KEYS[evidence.source];
      if (evidence.metricValue !== null && metricKey) {
        details.push(t(metricKey, { value: number(evidence.metricValue) }));
      }
      const thresholdKey = THRESHOLD_KEYS[evidence.source];
      if (evidence.thresholdValue !== null && thresholdKey) {
        details.push(
          t(thresholdKey, { value: number(evidence.thresholdValue) }),
        );
      }
      if (evidence.durationMin !== null) {
        details.push(t("duration", { value: number(evidence.durationMin) }));
      }
    }
    const text = details.length
      ? t("withDetails", {
          label,
          details: format.list(details, { type: "conjunction" }),
        })
      : label;
    return evidence.target
      ? t("onTarget", { target: name(evidence.target), text })
      : text;
  };

  const fallbackText = (fallback: FlowFallback) => {
    const label = t(`fallback.${fallback.kind}`);
    return fallback.affectedTargets.length
      ? t("affecting", {
          text: label,
          targets: format.list(fallback.affectedTargets.map(name), {
            type: "conjunction",
          }),
        })
      : label;
  };

  const warningText = (warning: FlowWarning) => {
    const label = t(`warning.${warning.code}`);
    const routeId = warning.context.edge_id;
    return routeId
      ? t("onTarget", {
          target: name({ kind: "route", id: routeId }),
          text: label,
        })
      : label;
  };

  const reasons = [
    ...cycle.triggerEvidences.map(evidenceText),
    ...cycle.fallbacks.map(fallbackText),
    ...warnings.map(warningText),
  ];

  return (
    <div className="rounded-md border px-3 py-2 text-sm">
      <p className="font-medium">
        {t(`heading.${heading}`)}
        {cycle.judgedAt ? (
          <>
            {" "}
            <time dateTime={cycle.judgedAt} className="text-muted-foreground">
              {time(cycle.judgedAt)}
            </time>
          </>
        ) : null}
      </p>
      <p>
        {cycle.verdict ? t(`verdict.${cycle.verdict}`) : t("verdict.unknown")}
      </p>
      {cycle.reproductionError !== null ? (
        <p>
          {t("reproductionError", {
            value: format.number(cycle.reproductionError, {
              style: "percent",
              maximumFractionDigits: 0,
            }),
          })}
        </p>
      ) : null}
      {reasons.length > 0 ? (
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-muted-foreground">
          {reasons.map((reason, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: reasons have no identity and are replaced wholesale on each poll
            <li key={i}>{reason}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
