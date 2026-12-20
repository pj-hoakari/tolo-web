import { CircleAlert } from "lucide-react";
import { useFormatter, useNow, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { BurstTurn } from "../utils/burstTurn";

export type BurstTurnPanelProps = {
  turn: BurstTurn | null;
  now?: number;
};

export function BurstTurnPanel({ turn, now }: BurstTurnPanelProps) {
  const t = useTranslations("Observation.burst");
  const format = useFormatter();
  const tickingNow = useNow({ updateInterval: 1_000 });

  return (
    <section
      aria-label={t("title")}
      className="grid w-full max-w-3xl gap-3 rounded border border-border p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-sm font-medium">{t("title")}</h3>
        {turn && (
          <p className="text-xs text-muted-foreground">
            {t("updated", {
              time: format.relativeTime(turn.finishedAt, now ?? tickingNow),
            })}
          </p>
        )}
      </div>
      {turn ? (
        <BurstTurnDetails turn={turn} />
      ) : (
        <p className="text-sm text-muted-foreground">{t("waiting")}</p>
      )}
    </section>
  );
}

function BurstTurnDetails({ turn }: { turn: BurstTurn }) {
  const t = useTranslations("Observation.burst");
  const tCameraStatus = useTranslations("Observation.cameraStatus");
  const format = useFormatter();
  const received = turn.people.length;
  const slots = Array.from(
    { length: Math.max(turn.requested, received) },
    (_, index) => ({ position: index + 1, people: turn.people.at(index) }),
  );
  const seconds = (ms: number) =>
    t("seconds", {
      seconds: format.number(ms / 1_000, { maximumFractionDigits: 1 }),
    });

  return (
    <>
      <ol aria-label={t("frames")} className="flex gap-2">
        {slots.map((slot) =>
          slot.people === undefined ? (
            <li
              key={slot.position}
              className="flex h-10 flex-1 items-center justify-center rounded border border-dashed border-muted-foreground/50 text-muted-foreground"
            >
              <span aria-hidden="true">-</span>
              <span className="sr-only">{t("missingFrame")}</span>
            </li>
          ) : (
            <li
              key={slot.position}
              className="flex h-10 flex-1 items-center justify-center rounded bg-muted font-medium tabular-nums"
            >
              <span aria-hidden="true">{slot.people}</span>
              <span className="sr-only">
                {t("frame", { index: slot.position, people: slot.people })}
              </span>
            </li>
          ),
        )}
      </ol>
      {turn.outcome !== "complete" && (
        <p
          className={cn(
            "flex items-center gap-1.5 text-sm",
            turn.outcome === "empty"
              ? "text-destructive"
              : "text-amber-700 dark:text-amber-400",
          )}
        >
          <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
          {turn.outcome === "empty"
            ? t("empty")
            : t("partial", {
                requested: turn.requested,
                missing: turn.requested - received,
              })}
        </p>
      )}
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
        <BurstStat
          label={t("received")}
          value={
            turn.sent !== null &&
            (turn.sent !== received || turn.sent !== turn.requested)
              ? t("receivedValueWithSent", {
                  received,
                  requested: turn.requested,
                  sent: turn.sent,
                })
              : t("receivedValue", { received, requested: turn.requested })
          }
        />
        {turn.outcome !== "empty" && (
          <>
            <BurstStat
              label={t("people", { count: received })}
              value={tCameraStatus("people", {
                people: format.number(turn.meanPeople, {
                  maximumFractionDigits: 1,
                }),
              })}
            />
            <BurstStat
              label={t("interval")}
              value={
                turn.captureIntervalMs === null
                  ? "-"
                  : turn.captureIntervalMs.min === turn.captureIntervalMs.max
                    ? t("milliseconds", { value: turn.captureIntervalMs.min })
                    : t("intervalValue", turn.captureIntervalMs)
              }
            />
          </>
        )}
        <BurstStat label={t("wait")} value={seconds(turn.waitMs)} />
        {turn.outcome !== "empty" && (
          <BurstStat label={t("inference")} value={seconds(turn.inferenceMs)} />
        )}
        <BurstStat
          label={t("round")}
          value={turn.roundMs === null ? "-" : seconds(turn.roundMs)}
        />
      </dl>
    </>
  );
}

function BurstStat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
