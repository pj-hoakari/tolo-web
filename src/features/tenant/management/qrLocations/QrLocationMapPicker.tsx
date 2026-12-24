"use client";

import { MapPin } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import type { Key } from "react-aria-components";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FlowRouteMap } from "@/features/flowState/FlowRouteMap";
import type { FlowTarget } from "@/features/flowState/type";
import type { GraphData } from "../graph/type";
import {
  elementKey,
  type QrElementOption,
  withUnselectableDimmed,
} from "./qrLocationElements";

type Props = {
  graph: GraphData;
  options: QrElementOption[];
  selected: Key | null;
  onSelect: (key: Key) => void;
};

const NO_MARKS = { points: new Map(), routes: new Map() };

const keyOf = ({ kind, id }: FlowTarget) =>
  elementKey({ kind: kind === "point" ? "node" : "edge", id });

export function QrLocationMapPicker({
  isDisabled,
  ...props
}: Props & { isDisabled: boolean }) {
  const t = useTranslations("QrLocations");
  return (
    <DialogTrigger>
      <Button
        variant="outline"
        size="sm"
        className="self-start"
        isDisabled={isDisabled}
      >
        <MapPin aria-hidden />
        {t("map.open")}
      </Button>
      <Dialog
        showCloseButton={false}
        className="sm:max-w-[min(64rem,calc(100%-2rem))]"
      >
        <MapPickerContent {...props} />
      </Dialog>
    </DialogTrigger>
  );
}

function MapPickerContent({ graph, options, selected, onSelect }: Props) {
  const t = useTranslations("QrLocations");
  const [key, setKey] = useState(selected);
  const option = options.find((o) => o.key === key);
  const map = useMemo(
    () => withUnselectableDimmed(graph, options),
    [graph, options],
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("map.title")}</DialogTitle>
        <DialogDescription>{t("map.description")}</DialogDescription>
      </DialogHeader>
      <div className="flex h-[calc(100svh-22rem)] max-h-[55svh] min-h-40 min-w-0 overflow-hidden rounded-md border">
        <FlowRouteMap
          graph={map}
          marks={NO_MARKS}
          selected={
            option
              ? {
                  kind: option.element.kind === "node" ? "point" : "route",
                  id: option.element.id,
                }
              : null
          }
          onSelect={(target) => setKey(target && keyOf(target))}
        />
      </div>
      <div role="status" className="min-h-10 wrap-anywhere">
        <p>
          {option
            ? t("elementValue", { element: option.label })
            : t("map.empty")}
        </p>
        {option?.observed && (
          <p className="text-muted-foreground">{t("observed")}</p>
        )}
      </div>
      <DialogFooter>
        <DialogClose>{t("cancel")}</DialogClose>
        <DialogClose
          variant="default"
          isDisabled={!option || option.observed}
          onPress={() => option && onSelect(option.key)}
        >
          {t("map.confirm")}
        </DialogClose>
      </DialogFooter>
    </>
  );
}
