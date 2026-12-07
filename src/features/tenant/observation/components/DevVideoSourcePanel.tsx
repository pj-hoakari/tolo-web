import { useTranslations } from "next-intl";
import { memo, useState } from "react";
import { FileTrigger } from "react-aria-components";
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/checkbox-field";
import type { DetectCrowdStatus } from "../hooks/useDetectCrowd";
import {
  type CrowdVideoSourceFactory,
  createCameraVideoSource,
  createVideoFileSource,
} from "../utils/videoSource";

type SourceMode = "camera" | "file" | "esp";

export type DevVideoSourcePanelProps = {
  status: DetectCrowdStatus;
  onSourceChange: (factory: CrowdVideoSourceFactory) => void;
  /** 指定すると ESP カメラへ切り替えるボタンを出す */
  espEdgeId?: string;
  onEspSelect?: () => void;
  /** ESP カメラが紐づくページでは、この端末のカメラやファイルへ切り替えさせない。 */
  localSourcesDisabled?: boolean;
};

function DevVideoSourcePanelComponent({
  status,
  onSourceChange,
  espEdgeId,
  onEspSelect,
  localSourcesDisabled = false,
}: DevVideoSourcePanelProps) {
  const [mode, setMode] = useState<SourceMode>(espEdgeId ? "esp" : "camera");
  const [file, setFile] = useState<File | null>(null);
  const [loop, setLoop] = useState(true);
  const [hidden, setHidden] = useState(false);
  const t = useTranslations("Observation.devSource");

  if (hidden) {
    return null;
  }

  const isActive = status === "loading" || status === "detecting";

  const handleCameraSelect = () => {
    setMode("camera");
    setFile(null);
    onSourceChange(createCameraVideoSource);
  };

  const handleEspSelect = () => {
    if (!onEspSelect) {
      return;
    }
    setMode("esp");
    setFile(null);
    onEspSelect();
  };

  const handleFileSelect = (files: FileList | null) => {
    const selected = files?.[0] ?? null;
    if (!selected) {
      return;
    }
    setMode("file");
    setFile(selected);
    onSourceChange(() => createVideoFileSource(selected, { loop }));
  };

  const handleLoopChange = (next: boolean) => {
    setLoop(next);
    if (mode === "file" && file) {
      onSourceChange(() => createVideoFileSource(file, { loop: next }));
    }
  };

  return (
    <section className="fixed right-4 bottom-4 z-50 flex w-72 flex-col gap-2 rounded border border-dashed border-border bg-background p-3 text-sm">
      <AccordionItem defaultExpanded className="min-w-0">
        <AccordionTrigger className="py-0 text-xs font-bold">
          {t("title")}
        </AccordionTrigger>

        <AccordionContent className="flex flex-col gap-2 pt-2 pb-0">
          <FileTrigger
            acceptedFileTypes={["video/*"]}
            onSelect={handleFileSelect}
          >
            <Button
              type="button"
              variant="outline"
              size="sm"
              isDisabled={isActive || localSourcesDisabled}
              className="self-start"
            >
              {t("selectFile")}
            </Button>
          </FileTrigger>

          <CheckboxField
            isSelected={loop}
            isDisabled={isActive || localSourcesDisabled}
            onChange={handleLoopChange}
          >
            {t("loop")}
          </CheckboxField>

          {espEdgeId && onEspSelect && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onPress={handleEspSelect}
              isDisabled={isActive || mode === "esp"}
              className="self-start"
            >
              {t("espCamera", { edgeId: espEdgeId })}
            </Button>
          )}

          <div>
            <Button
              type="button"
              variant="link"
              size="sm"
              onPress={handleCameraSelect}
              isDisabled={isActive || localSourcesDisabled || mode === "camera"}
              className="h-auto p-0"
            >
              {t("backToCamera")}
            </Button>
          </div>

          <p className="text-xs break-all">
            {t("current", {
              source:
                mode === "esp"
                  ? t("espCamera", { edgeId: espEdgeId ?? "" })
                  : mode === "file" && file
                    ? file.name
                    : t("camera"),
            })}
            {isActive ? t("activeHint") : t("inactiveHint")}
          </p>

          <Button
            type="button"
            variant="link"
            size="sm"
            onPress={() => setHidden(true)}
            className="h-auto self-start p-0 text-xs"
          >
            {t("hide")}
          </Button>
        </AccordionContent>
      </AccordionItem>
    </section>
  );
}

export const DevVideoSourcePanel = memo(DevVideoSourcePanelComponent);
