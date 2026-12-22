"use client";

import { CircleAlert } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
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
import { useGuestPolling } from "@/features/guest/useGuestPolling";
import { CROWD_STROKE } from "@/features/tenant/management/graph/components/GraphEdge";
import { orpc } from "@/lib/orpc";
import { FlowCyclePanel } from "./FlowCyclePanel";
import { FlowRouteMap } from "./FlowRouteMap";
import {
  type ConsoleRestriction,
  type ConsoleRoute,
  flowConsoleView,
  flowMapMarks,
} from "./flowConsoleView";
import { flowTargetName } from "./flowCycle";
import type {
  DangerFlag,
  FlowDetourProposal,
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
  const [selected, setSelected] = useState<FlowTarget | null>(null);
  const crowd = useGuestPolling(
    useCallback(
      () => orpc.guest.getCrowd({ eventId, language: locale }),
      [eventId, locale],
    ),
  );
  const view = flowConsoleView(flow);
  const marks = flowMapMarks(
    view,
    crowd.status === "ready" ? crowd.data.crowd : [],
  );
  const onMap = (routeId: string) =>
    graph?.edges.some((e) => e.id === routeId) ?? false;
  const routeName = (routeId: string) => {
    const text = name({ kind: "route", id: routeId });
    return onMap(routeId) ? (
      <Button
        variant="link"
        className="h-auto p-0 text-left font-medium whitespace-normal"
        aria-label={t("map.show", { target: text })}
        onPress={() => setSelected({ kind: "route", id: routeId })}
      >
        {text}
      </Button>
    ) : (
      <span className="font-medium">{text}</span>
    );
  };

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
        {routeName(proposal.routeId)}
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

  const restrictionItem = ({
    proposal: p,
    limitPercent,
    closed,
    canAdoptClose,
  }: ConsoleRestriction) => (
    <li
      key={`${p.routeId}:${p.action}`}
      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-3 py-2"
    >
      <span className="min-w-0 flex-1">
        {routeName(p.routeId)}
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
        <span className="text-muted-foreground">{t("adopted")}</span>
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
  );

  const routeBody = (route: ConsoleRoute) => {
    const { control } = route;
    const target: FlowTarget = { kind: "route", id: control.routeId };
    return (
      <>
        <p className="flex flex-wrap items-center gap-2 font-medium">
          {name(target)}
          {control.closure ? (
            <span className="rounded-md bg-destructive/10 px-2 py-0.5 text-xs text-destructive">
              {t("restriction.closedBadge")}
            </span>
          ) : null}
        </p>
        {control.closure ? (
          <p className="text-destructive">{closureText(control.closure)}</p>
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
          <p className="text-destructive">{flagText(route.dangerFlag)}</p>
        ) : null}
        {canOperate ? (
          <div className="mt-1 flex flex-wrap gap-2">
            {route.canRevertToBothWays ? (
              <Button
                size="sm"
                variant="outline"
                isDisabled={pending !== null}
                onPress={() => setDirection(control.routeId, "bothWays")}
              >
                {t("routes.revert")}
              </Button>
            ) : null}
            {control.closure ? (
              <Button
                size="sm"
                variant="outline"
                isDisabled={pending !== null}
                onPress={() => setRestriction(control.routeId, false)}
              >
                {t("restriction.reopen")}
              </Button>
            ) : null}
            {flagButton(target, route.dangerFlag !== null)}
          </div>
        ) : null}
      </>
    );
  };

  const detourItem = (p: FlowDetourProposal) => (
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
        : "capacity.unknownNotChangeable",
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
          time: format.dateTime(new Date(closure.operatedAt), {
            timeStyle: "short",
          }),
        })
      : t("restriction.closed");

  const crowdText = (target: FlowTarget) => {
    const mark =
      target.kind === "route"
        ? marks.routes.get(target.id)
        : marks.points.get(target.id);
    return mark?.crowd
      ? t("map.crowd", { level: t(`map.level.${mark.crowd}`) })
      : t("map.crowdUnknown");
  };

  const selectionPanel = () => {
    if (!selected) {
      return <p className="text-muted-foreground">{t("map.hint")}</p>;
    }
    if (selected.kind === "point") {
      const flag = view.otherDangerFlags.find(
        (f) => f.target.kind === "point" && f.target.id === selected.id,
      );
      return (
        <div className="flex flex-col gap-1 rounded-md border px-3 py-2">
          <p className="font-medium">{name(selected)}</p>
          <p>{crowdText(selected)}</p>
          {flag ? <p className="text-destructive">{flagText(flag)}</p> : null}
          <div className="mt-1 flex flex-wrap gap-2">
            {flagButton(selected, flag !== undefined)}
          </div>
        </div>
      );
    }
    const route = view.routes.find((r) => r.control.routeId === selected.id);
    const proposal =
      route?.proposal ??
      view.unlistedProposals.find((p) => p.routeId === selected.id);
    const restrictions = view.restrictions.filter(
      (r) => r.proposal.routeId === selected.id,
    );
    const detours = view.detours.filter((d) => d.originRouteId === selected.id);
    return (
      <>
        {proposal || restrictions.length > 0 || detours.length > 0 ? (
          <ul className="flex flex-col gap-2">
            {proposal ? proposalItem(proposal, route?.adopted ?? false) : null}
            {restrictions.map(restrictionItem)}
            {detours.map(detourItem)}
          </ul>
        ) : null}
        <div className="flex flex-col gap-1 rounded-md border px-3 py-2">
          {route ? (
            routeBody(route)
          ) : (
            <p className="font-medium">{name(selected)}</p>
          )}
          <p>{crowdText(selected)}</p>
        </div>
      </>
    );
  };

  const routeList = (
    <ul className="flex flex-col gap-2">
      {view.routes.map((route) => (
        <li
          key={route.control.routeId}
          aria-label={name({
            kind: "route",
            id: route.control.routeId,
          })}
          className="flex flex-col gap-1 rounded-md border px-3 py-2"
        >
          {routeBody(route)}
        </li>
      ))}
    </ul>
  );

  const proposals = view.proposedCycle?.proposals;
  const listedProposals = view.routes.flatMap((r) =>
    r.proposal ? [proposalItem(r.proposal, r.adopted)] : [],
  );
  const directionItems = [
    ...listedProposals,
    ...view.unlistedProposals.map((p) => proposalItem(p, false)),
  ];

  return (
    <div className="flex w-full max-w-6xl flex-col gap-6">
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
      {flow.loaded && graph ? (
        <section
          aria-labelledby="flow-console-map"
          className="flex flex-col gap-2 text-sm"
        >
          <h2 id="flow-console-map" className="text-lg font-semibold">
            {t("map.title")}
          </h2>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {(["low", "mid", "high"] as const).map((level) => (
              <span key={level} className="flex items-center gap-1">
                <span
                  aria-hidden
                  className="h-1 w-5 rounded-full"
                  style={{ background: CROWD_STROKE[level] }}
                />
                {t("map.crowd", { level: t(`map.level.${level}`) })}
              </span>
            ))}
            <span className="flex items-center gap-1">
              <span
                aria-hidden
                className="h-1 w-5 rounded-full bg-destructive"
              />
              {t("map.badge.danger")}
            </span>
            <span className="flex items-center gap-1">
              <span
                aria-hidden
                className="h-0 w-5 border-t-2 border-dashed border-muted-foreground"
              />
              {t("map.badge.closed")}
            </span>
            <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-medium text-primary-foreground">
              {t("map.badge.proposed")}
            </span>
            <span>
              {crowd.status === "ready" && crowd.data.takenAt
                ? t("map.crowdAt", {
                    time: format.dateTime(new Date(crowd.data.takenAt), {
                      timeStyle: "short",
                    }),
                  })
                : crowd.status === "error"
                  ? t("map.crowdFailed")
                  : null}
            </span>
          </div>
          <div className="flex gap-3 max-md:flex-col">
            <div className="flex h-[50svh] min-h-72 overflow-hidden rounded-md border md:h-[65vh] md:flex-1">
              <FlowRouteMap
                graph={graph}
                marks={marks}
                selected={selected}
                onSelect={setSelected}
              />
            </div>
            <aside
              aria-label={t("map.panel")}
              className="flex flex-col gap-2 md:w-80"
            >
              {selectionPanel()}
            </aside>
          </div>
        </section>
      ) : null}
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
                {view.restrictions.map(restrictionItem)}
              </ul>
            ) : null}
            {view.detours.length > 0 ? (
              <ul className="flex flex-col gap-2">
                {view.detours.map(detourItem)}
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
              graph ? (
                <AccordionItem>
                  <AccordionTrigger className="py-2">
                    {t("routes.showAll", { count: view.routes.length })}
                  </AccordionTrigger>
                  <AccordionContent className="pb-0">
                    {routeList}
                  </AccordionContent>
                </AccordionItem>
              ) : (
                routeList
              )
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
