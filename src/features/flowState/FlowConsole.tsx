"use client";

import { CircleAlert } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Alert, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { fetchPublishedGraph, useGraph } from "@/features/graph";
import { orpc } from "@/lib/orpc";
import { FlowCyclePanel } from "./FlowCyclePanel";
import { type ConsoleRoute, flowConsoleView } from "./flowConsoleView";
import { flowTargetName } from "./flowCycle";
import type {
  DangerFlag,
  FlowDirectionProposal,
  FlowTarget,
  RouteClosure,
  RouteDirection,
} from "./type";
import { useFlowDiagnostics } from "./useFlowDiagnostics";

export function FlowConsole({
  tenantId,
  eventId,
  canOperate,
}: {
  tenantId: string;
  eventId: string;
  canOperate: boolean;
}) {
  const t = useTranslations("FlowConsole");
  const format = useFormatter();
  const locale = useLocale();
  const flow = useFlowDiagnostics(eventId);
  const { graph } = useGraph({ tenantId, eventId }, fetchPublishedGraph);
  const [pending, setPending] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [raising, setRaising] = useState<FlowTarget | null>(null);
  const [closing, setClosing] = useState<string | null>(null);
  const view = flowConsoleView(flow);

  const name = (target: FlowTarget) => flowTargetName(target, graph, locale);
  const percent = (value: number) =>
    format.number(value, { style: "percent", maximumFractionDigits: 0 });
  const number = (value: number) =>
    format.number(value, { maximumFractionDigits: 1 });
  const directionText = (routeId: string, direction: RouteDirection) => {
    if (direction === "bothWays") return t("direction.bothWays");
    const edge = graph?.edges.find((e) => e.id === routeId);
    const [from, to] = edge
      ? [
          name({ kind: "point", id: edge.source }),
          name({ kind: "point", id: edge.target }),
        ]
      : [t("direction.from"), t("direction.to")];
    return direction === "fromTo"
      ? t("direction.oneWay", { from, to })
      : t("direction.oneWay", { from: to, to: from });
  };

  async function operate(key: string, action: () => Promise<void>) {
    setPending(key);
    setFailed(false);
    try {
      await action();
      await flow.refresh();
    } catch {
      setFailed(true);
    } finally {
      setPending(null);
    }
  }
  const setDirection = (routeId: string, direction: RouteDirection) =>
    operate(`direction:${routeId}`, () =>
      orpc.observation.setRouteDirection({ eventId, routeId, direction }),
    );
  const setRestriction = (routeId: string, closed: boolean) =>
    operate(`restriction:${routeId}`, () =>
      orpc.observation.setRouteRestriction({ eventId, routeId, closed }),
    );
  const toggleFlag = (target: FlowTarget, active: boolean) =>
    operate(`flag:${target.kind}:${target.id}`, () =>
      orpc.observation.toggleDangerFlag({ eventId, target, active }),
    );

  const proposalItem = (proposal: FlowDirectionProposal, adopted: boolean) => (
    <li
      key={proposal.routeId}
      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-3 py-2"
    >
      <span className="min-w-0 flex-1">
        <span className="font-medium">
          {name({ kind: "route", id: proposal.routeId })}
        </span>
        {": "}
        {t(`change.${proposal.change}`, {
          direction: directionText(
            proposal.routeId,
            proposal.proposedDirection,
          ),
        })}
        <span className="text-muted-foreground">
          {" "}
          {t("confidence", { value: percent(proposal.confidence) })}
        </span>
      </span>
      {adopted ? (
        <span className="text-muted-foreground">{t("adopted")}</span>
      ) : canOperate && view.routeStateAvailable ? (
        <Button
          size="sm"
          isDisabled={pending !== null}
          onPress={() =>
            setDirection(proposal.routeId, proposal.proposedDirection)
          }
        >
          {t("adopt")}
        </Button>
      ) : null}
    </li>
  );

  const flagButton = (target: FlowTarget, raised: boolean) =>
    canOperate ? (
      <Button
        size="sm"
        variant={raised ? "outline" : "destructive"}
        isDisabled={pending !== null}
        onPress={() =>
          raised ? toggleFlag(target, false) : setRaising(target)
        }
      >
        {t(raised ? "flag.lower" : "flag.raise")}
      </Button>
    ) : null;

  const capacityText = ({ control }: ConsoleRoute) => {
    if (control.capacity) {
      return t("capacity.known", {
        value: number(control.capacity.value),
        source: t(`capacity.source.${control.capacity.source}`),
      });
    }
    return t(
      control.directionChangeable
        ? "capacity.unknown"
        : "capacity.notApplicable",
    );
  };

  const flagText = (flag: DangerFlag) =>
    flag.operatedAt
      ? t("flag.raisedAt", {
          time: format.dateTime(new Date(flag.operatedAt), {
            timeStyle: "short",
          }),
        })
      : t("flag.raised");

  const closureText = (closure: RouteClosure) =>
    closure.operatedAt
      ? t("restriction.closedAt", {
          operator: closure.operatedBy,
          time: format.dateTime(new Date(closure.operatedAt), {
            timeStyle: "short",
          }),
        })
      : t("restriction.closed", { operator: closure.operatedBy });

  const proposals = view.proposedCycle?.proposals;
  const listedProposals = view.routes.flatMap((r) =>
    r.proposal ? [proposalItem(r.proposal, r.adopted)] : [],
  );
  const directionItems = [
    ...listedProposals,
    ...view.unlistedProposals.map((p) => proposalItem(p, false)),
  ];

  return (
    <div className="flex w-full max-w-3xl flex-col gap-6">
      {flow.failed ? (
        <Alert variant="destructive">
          <CircleAlert aria-hidden />
          <AlertTitle>{t("loadFailed")}</AlertTitle>
        </Alert>
      ) : null}
      {failed ? (
        <Alert variant="destructive" role="alert">
          <CircleAlert aria-hidden />
          <AlertTitle>{t("operationFailed")}</AlertTitle>
        </Alert>
      ) : null}
      {canOperate ? null : (
        <p className="text-sm text-muted-foreground">{t("readOnly")}</p>
      )}
      <AlertDialog
        isOpen={raising !== null}
        onOpenChange={(open) => {
          if (!open) setRaising(null);
        }}
      >
        {({ close }) => (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {t("flag.confirmTitle", {
                  target: raising ? name(raising) : "",
                })}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {t("flag.confirmDescription")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <Button variant="outline" onPress={close}>
                {t("flag.cancel")}
              </Button>
              <Button
                variant="destructive"
                onPress={() => {
                  if (raising) void toggleFlag(raising, true);
                  close();
                }}
              >
                {t("flag.raise")}
              </Button>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialog>
      <AlertDialog
        isOpen={closing !== null}
        onOpenChange={(open) => {
          if (!open) setClosing(null);
        }}
      >
        {({ close }) => (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {t("restriction.confirmTitle", {
                  target: closing ? name({ kind: "route", id: closing }) : "",
                })}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {t("restriction.confirmDescription")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <Button variant="outline" onPress={close}>
                {t("flag.cancel")}
              </Button>
              <Button
                variant="destructive"
                onPress={() => {
                  if (closing) void setRestriction(closing, true);
                  close();
                }}
              >
                {t("restriction.confirm")}
              </Button>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialog>

      {flow.loaded ? null : (
        <p role="status" className="text-sm text-muted-foreground">
          {t(flow.failed ? "unavailable" : "loading")}
        </p>
      )}
      {flow.loaded ? (
        <>
          <section
            aria-labelledby="flow-console-proposals"
            className="flex flex-col gap-2 text-sm"
          >
            <h2 id="flow-console-proposals" className="text-lg font-semibold">
              {t("proposals.title")}
            </h2>
            {view.proposedCycle?.judgedAt ? (
              <p className="text-muted-foreground">
                {t("proposals.judgedAt", {
                  time: format.dateTime(new Date(view.proposedCycle.judgedAt), {
                    dateStyle: "short",
                    timeStyle: "short",
                  }),
                })}
              </p>
            ) : null}
            {directionItems.length === 0 &&
            view.restrictions.length === 0 &&
            view.detours.length === 0 ? (
              <p className="text-muted-foreground">
                {t(proposals ? "proposals.noneInCycle" : "proposals.none")}
              </p>
            ) : null}
            {directionItems.length > 0 ? (
              <ul className="flex flex-col gap-2">{directionItems}</ul>
            ) : null}
            {view.restrictions.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {view.restrictions.map(
                  ({ proposal: p, limitPercent, closed, canAdoptClose }) => (
                    <li
                      key={`${p.routeId}:${p.action}`}
                      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-3 py-2"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="font-medium">
                          {name({ kind: "route", id: p.routeId })}
                        </span>
                        {": "}
                        {limitPercent !== null
                          ? t("restriction.limitRatio", {
                              percent: limitPercent,
                            })
                          : t(`restriction.${p.action}`)}
                        {p.reason ? (
                          <span className="text-muted-foreground">
                            {" "}
                            {t(`restriction.reason.${p.reason}`)}
                          </span>
                        ) : null}
                      </span>
                      {closed ? (
                        <span className="text-muted-foreground">
                          {t("adopted")}
                        </span>
                      ) : canOperate && canAdoptClose ? (
                        <Button
                          size="sm"
                          variant="destructive"
                          isDisabled={pending !== null}
                          onPress={() => setClosing(p.routeId)}
                        >
                          {t("restriction.adoptClose")}
                        </Button>
                      ) : null}
                    </li>
                  ),
                )}
              </ul>
            ) : null}
            {view.detours.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {view.detours.map((p) => (
                  <li
                    key={`${p.originRouteId}:${p.routeIds.join(",")}`}
                    className="rounded-md border px-3 py-2"
                  >
                    {t("detour", {
                      origin: name({ kind: "route", id: p.originRouteId }),
                      routes: format.list(
                        p.routeIds.map((id) => name({ kind: "route", id })),
                        { type: "conjunction" },
                      ),
                    })}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>

          <section
            aria-labelledby="flow-console-routes"
            className="flex flex-col gap-2 text-sm"
          >
            <h2 id="flow-console-routes" className="text-lg font-semibold">
              {t("routes.title")}
            </h2>
            {view.routeStateAvailable ? (
              <ul className="flex flex-col gap-2">
                {view.routes.map((route) => {
                  const { control } = route;
                  const target: FlowTarget = {
                    kind: "route",
                    id: control.routeId,
                  };
                  return (
                    <li
                      key={control.routeId}
                      aria-label={name(target)}
                      className="flex flex-col gap-1 rounded-md border px-3 py-2"
                    >
                      <p className="flex flex-wrap items-center gap-2 font-medium">
                        {name(target)}
                        {control.closure ? (
                          <span className="rounded-md bg-destructive/10 px-2 py-0.5 text-xs text-destructive">
                            {t("restriction.closedBadge")}
                          </span>
                        ) : null}
                      </p>
                      {control.closure ? (
                        <p className="text-destructive">
                          {closureText(control.closure)}
                        </p>
                      ) : null}
                      <p>
                        {t(
                          control.authoredDirection === "oneWay"
                            ? "routes.authoredOneWay"
                            : control.directionChangeable
                              ? "routes.changeable"
                              : "routes.notChangeable",
                        )}
                      </p>
                      {control.currentDirection ? (
                        <p>
                          {t("routes.current", {
                            direction: directionText(
                              control.routeId,
                              control.currentDirection,
                            ),
                          })}
                        </p>
                      ) : null}
                      <p>{capacityText(route)}</p>
                      {route.dangerFlag ? (
                        <p className="text-destructive">
                          {flagText(route.dangerFlag)}
                        </p>
                      ) : null}
                      {canOperate ? (
                        <div className="mt-1 flex flex-wrap gap-2">
                          {route.canRevertToBothWays ? (
                            <Button
                              size="sm"
                              variant="outline"
                              isDisabled={pending !== null}
                              onPress={() =>
                                setDirection(control.routeId, "bothWays")
                              }
                            >
                              {t("routes.revert")}
                            </Button>
                          ) : null}
                          {control.closure ? (
                            <Button
                              size="sm"
                              variant="outline"
                              isDisabled={pending !== null}
                              onPress={() =>
                                setRestriction(control.routeId, false)
                              }
                            >
                              {t("restriction.reopen")}
                            </Button>
                          ) : null}
                          {flagButton(target, route.dangerFlag !== null)}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-muted-foreground">{t("routes.unavailable")}</p>
            )}
          </section>
        </>
      ) : null}
      {view.otherDangerFlags.length > 0 ? (
        <section
          aria-labelledby="flow-console-flags"
          className="flex flex-col gap-2 text-sm"
        >
          <h2 id="flow-console-flags" className="text-lg font-semibold">
            {t("flag.otherTitle")}
          </h2>
          <ul className="flex flex-col gap-2">
            {view.otherDangerFlags.map((flag) => (
              <li
                key={`${flag.target.kind}:${flag.target.id}`}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-3 py-2"
              >
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{name(flag.target)}</span>
                  {": "}
                  {flagText(flag)}
                </span>
                {flagButton(flag.target, true)}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {flow.failed ? null : (
        <FlowCyclePanel
          latestCycle={flow.latestCycle}
          lastOptimizedCycle={flow.lastOptimizedCycle}
          warnings={flow.flowWarnings}
          graph={graph}
        />
      )}
    </div>
  );
}
