import { Ban, Lightbulb, TriangleAlert, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type { FlowCrowdLevel, FlowPointMark, FlowRouteMark } from "../type";

export type FlowStatus = FlowCrowdLevel | "danger" | "closed" | "proposed";

const STATUS_STYLE = {
  low: { Icon: Users, className: "graph-tone-low graph-tinted" },
  mid: { Icon: Users, className: "graph-tone-mid graph-tinted" },
  high: { Icon: Users, className: "graph-tone-high graph-tinted" },
  danger: {
    Icon: TriangleAlert,
    className: "border-transparent bg-(--graph-danger) text-white",
  },
  closed: {
    Icon: Ban,
    className: "border-transparent bg-foreground text-background",
  },
  proposed: {
    Icon: Lightbulb,
    className: "border-transparent bg-(--graph-proposal) text-white",
  },
} as const;

export function flowStatuses(
  mark: FlowPointMark | FlowRouteMark | undefined,
): FlowStatus[] {
  if (!mark) return [];
  const statuses: FlowStatus[] = [];
  if (mark.danger) statuses.push("danger");
  if ("closed" in mark && mark.closed) statuses.push("closed");
  if ("proposed" in mark && mark.proposed) statuses.push("proposed");
  if (mark.crowd) statuses.push(mark.crowd);
  return statuses;
}

export function FlowStatusBadge({ status }: { status: FlowStatus }) {
  const t = useTranslations("FlowConsole.map");
  const { Icon, className } = STATUS_STYLE[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border-2 px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
        className,
      )}
    >
      <Icon aria-hidden className="size-3.5 shrink-0" />
      <span>
        {status === "danger" || status === "closed" || status === "proposed"
          ? t(`badge.${status}`)
          : t("crowd", { level: t(`level.${status}`) })}
      </span>
    </span>
  );
}
