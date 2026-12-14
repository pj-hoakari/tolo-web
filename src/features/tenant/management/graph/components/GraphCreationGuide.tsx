"use client";

import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormSelect } from "@/components/ui/form-select";
import { SelectItem } from "@/components/ui/select";
import { FormTextField } from "@/components/ui/textfield";
import { useLabelLocale } from "../hooks/useLabelLocale";
import type { GraphData } from "../type";
import {
  buildGuideGraph,
  type GuideLink,
  type GuidePoint,
  type GuideRoutes,
  linkBetween,
  withLink,
} from "../utils/creationGuide";
import { EXTERNAL_NODE_ID } from "../utils/graphMutations";
import { newId } from "../utils/idGen";

const LINKS: { id: GuideLink }[] = [
  { id: "none" },
  { id: "both" },
  { id: "outgoing" },
  { id: "incoming" },
];

type Step = { kind: "points" } | { kind: "routes"; index: number };

export function GraphCreationGuide({
  onFinish,
  onSkip,
}: {
  onFinish: (graph: GraphData) => void;
  onSkip: () => void;
}) {
  const t = useTranslations("Graph.creationGuide");
  const tType = useTranslations("Graph.nodeType");
  const [labelLocale] = useLabelLocale();
  const [points, setPoints] = useState<GuidePoint[]>(() => [
    { id: newId("n"), label: "" },
  ]);
  const [routes, setRoutes] = useState<GuideRoutes>({});
  const [step, setStep] = useState<Step>({ kind: "points" });

  const finish = () => onFinish(buildGuideGraph(points, routes, labelLocale));
  const pointsReady =
    points.length > 0 && points.every((p) => p.label.trim() !== "");

  if (step.kind === "points") {
    return (
      <Dialog isOpen isDismissable={false} showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("pointsDescription")}</DialogDescription>
        </DialogHeader>
        <div className="flex max-h-[50vh] flex-col gap-3 overflow-y-auto">
          {points.map((point, index) => (
            <div key={point.id} className="flex items-end gap-2">
              <FormTextField
                label={t("pointLabel", { index: index + 1 })}
                value={point.label}
                onChange={(label) =>
                  setPoints((ps) =>
                    ps.map((p) => (p.id === point.id ? { ...p, label } : p)),
                  )
                }
              />
              <Button
                variant="ghost"
                size="icon"
                aria-label={t("removePoint", { index: index + 1 })}
                isDisabled={points.length === 1}
                onPress={() =>
                  setPoints((ps) => ps.filter((p) => p.id !== point.id))
                }
              >
                <Trash2 aria-hidden />
              </Button>
            </div>
          ))}
        </div>
        <Button
          variant="outline"
          className="justify-self-start"
          onPress={() =>
            setPoints((ps) => [...ps, { id: newId("n"), label: "" }])
          }
        >
          <Plus aria-hidden />
          {t("addPoint")}
        </Button>
        <DialogFooter>
          <Button variant="ghost" onPress={onSkip}>
            {t("skip")}
          </Button>
          <Button
            isDisabled={!pointsReady}
            onPress={() => setStep({ kind: "routes", index: 0 })}
          >
            {t("next")}
          </Button>
        </DialogFooter>
      </Dialog>
    );
  }

  const current = points[step.index];
  const last = step.index === points.length - 1;
  const others = [
    ...points.filter((p) => p.id !== current.id),
    { id: EXTERNAL_NODE_ID, label: tType("EXTERNAL") },
  ];

  return (
    <Dialog
      key={current.id}
      className="sm:max-w-lg"
      isOpen
      isDismissable={false}
      showCloseButton={false}
    >
      <DialogHeader>
        <DialogTitle>
          {t("routesTitle", { label: current.label.trim() })}
        </DialogTitle>
        <DialogDescription>
          {t("routesDescription", {
            current: step.index + 1,
            total: points.length,
          })}
        </DialogDescription>
      </DialogHeader>
      <div className="flex max-h-[50vh] flex-col gap-3 overflow-y-auto">
        {others.map((other) => (
          <FormSelect<{ id: GuideLink }>
            key={other.id}
            label={other.label.trim()}
            items={LINKS}
            selectedKey={linkBetween(routes, current.id, other.id)}
            onSelectionChange={(key) =>
              setRoutes((rs) =>
                withLink(rs, current.id, other.id, key as GuideLink),
              )
            }
          >
            {({ id }) => <SelectItem id={id}>{t(`link.${id}`)}</SelectItem>}
          </FormSelect>
        ))}
      </div>
      <DialogFooter>
        <Button variant="ghost" className="sm:mr-auto" onPress={onSkip}>
          {t("skip")}
        </Button>
        <Button
          variant="outline"
          onPress={() =>
            setStep(
              step.index === 0
                ? { kind: "points" }
                : { kind: "routes", index: step.index - 1 },
            )
          }
        >
          {t("back")}
        </Button>
        {!last && (
          <Button variant="outline" onPress={finish}>
            {t("finishNow")}
          </Button>
        )}
        <Button
          onPress={
            last
              ? finish
              : () => setStep({ kind: "routes", index: step.index + 1 })
          }
        >
          {last ? t("finish") : t("next")}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
