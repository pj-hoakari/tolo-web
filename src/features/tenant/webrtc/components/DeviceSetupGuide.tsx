"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const SETUPS = [
  {
    id: "single",
    steps: [
      "registerPage",
      "openPage",
      "observe",
      "startCamera",
      "line",
      "finish",
    ],
  },
  {
    id: "esp",
    steps: [
      "registerPage",
      "registerCamera",
      "provision",
      "openPage",
      "observe",
      "espVideo",
      "line",
      "finish",
    ],
  },
] as const;

export function DeviceSetupGuide({ noDevices }: { noDevices: boolean }) {
  const t = useTranslations("Webrtc.setupGuide");
  const tRegister = useTranslations("Webrtc.registerEdge");
  const tEdges = useTranslations("Webrtc.aliveEdges");
  const tProvision = useTranslations("Webrtc.cameraProvision");
  const tControls = useTranslations("Observation.controls");
  const tLines = useTranslations("Detection.lines");
  const tManagement = useTranslations("TenantManagement.eventWorkspace");
  const [autoOpened, setAutoOpened] = useState(noDevices);
  const [expanded, setExpanded] = useState<boolean | null>(null);
  if (noDevices && !autoOpened) setAutoOpened(true);

  const labels = {
    registerTitle: tRegister("title"),
    kind: tRegister("kindLabel"),
    page: tRegister("kind.observation_page"),
    camera: tRegister("kind.camera"),
    linkedPage: tRegister("cameraPageLabel"),
    register: tRegister("submit"),
    provisioning: tRegister("openProvisioning"),
    approve: tProvision("manualSubmit"),
    pageUrl: tEdges("observationPageUrl"),
    offline: tEdges("offline"),
    observe: tControls("observeOnThisDevice"),
    start: tControls("start"),
    createLine: tLines("create"),
    newPoint: tLines("newPointLabel"),
    addPoint: tLines("addPoint"),
    graph: tManagement("graph"),
  };

  return (
    <Accordion
      className="max-w-3xl rounded-md border px-4"
      expandedKeys={(expanded ?? autoOpened) ? ["setup"] : []}
      onExpandedChange={(keys) => setExpanded(keys.has("setup"))}
    >
      <AccordionItem id="setup">
        <AccordionTrigger>{t("title")}</AccordionTrigger>
        <AccordionContent className="flex flex-col gap-3">
          <p className="text-muted-foreground">{t("intro")}</p>
          <Tabs>
            <TabsList aria-label={t("tabsLabel")} className="w-full">
              {SETUPS.map(({ id }) => (
                <TabsTrigger key={id} id={id}>
                  {t(`${id}.tab`)}
                </TabsTrigger>
              ))}
            </TabsList>
            {SETUPS.map(({ id, steps }) => (
              <TabsContent
                key={id}
                id={id}
                className="flex flex-col gap-3 pt-2"
              >
                <p>{t(`${id}.description`)}</p>
                <p className="text-muted-foreground">{t(`${id}.prepare`)}</p>
                <ol className="flex list-decimal flex-col gap-2 pl-5">
                  {steps.map((step) => (
                    <li key={step}>{t(`steps.${step}`, labels)}</li>
                  ))}
                </ol>
              </TabsContent>
            ))}
          </Tabs>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}
