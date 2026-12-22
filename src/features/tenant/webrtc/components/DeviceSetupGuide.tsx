"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const SETUP_STEPS = {
  single: [
    "registerPage",
    "openPage",
    "observe",
    "startCamera",
    "line",
    "finish",
    "link",
  ],
  esp: [
    "registerPageForCamera",
    "registerCamera",
    "provision",
    "openPage",
    "authorize",
    "observe",
    "espVideo",
    "line",
    "finish",
    "link",
  ],
} as const;

export type DeviceSetup = keyof typeof SETUP_STEPS;

export function DeviceSetupGuide({
  setup,
  noDevices,
}: {
  setup: DeviceSetup;
  noDevices: boolean;
}) {
  const t = useTranslations("Webrtc.setupGuide");
  const tRegister = useTranslations("Webrtc.registerEdge");
  const tEdges = useTranslations("Webrtc.aliveEdges");
  const tProvision = useTranslations("Webrtc.cameraProvision");
  const tControls = useTranslations("Observation.controls");
  const tLines = useTranslations("Detection.lines");
  const tManagement = useTranslations("TenantManagement.eventWorkspace");
  const tGraph = useTranslations("Graph.viewer");
  const [autoOpened, setAutoOpened] = useState(noDevices);
  const [expanded, setExpanded] = useState<boolean | null>(null);
  if (noDevices && !autoOpened) setAutoOpened(true);

  const labels = {
    linkedPage: tRegister("cameraPageLabel"),
    register: tRegister("submit"),
    provisioning: tRegister("openProvisioning"),
    authorize: tRegister("authorizeConnection"),
    approve: tProvision("manualSubmit"),
    pageUrl: tEdges("observationPageUrl"),
    offline: tEdges("offline"),
    observe: tControls("observeOnThisDevice"),
    start: tControls("start"),
    createLine: tLines("create"),
    newPoint: tLines("newPointLabel"),
    addPoint: tLines("addPoint"),
    graph: tManagement("graph"),
    save: tGraph("save"),
  };

  return (
    <Accordion
      className="border-t"
      expandedKeys={(expanded ?? autoOpened) ? ["setup"] : []}
      onExpandedChange={(keys) => setExpanded(keys.has("setup"))}
    >
      <AccordionItem id="setup">
        <AccordionTrigger>{t("title")}</AccordionTrigger>
        <AccordionContent>
          <ol className="flex list-decimal flex-col gap-2 pl-7">
            {SETUP_STEPS[setup].map((step) => (
              <li key={step}>{t(`steps.${step}`, labels)}</li>
            ))}
          </ol>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
