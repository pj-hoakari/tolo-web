"use client";

import { CircleAlert, Info } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Link } from "@/components/ui/link";
import type { GraphKey, QrLocationsSnapshot } from "@/features/graph";
import { linkableElementLabel } from "../graph/utils/observationPoints";
import { graphEditPath } from "../routes";
import { QrLocationFormDialog } from "./QrLocationFormDialog";
import { qrElementOptions, withGroupedLabels } from "./qrLocationElements";
import { RemoveQrLocationDialog } from "./RemoveQrLocationDialog";
import { useQrLocations } from "./useQrLocations";

type Props = GraphKey & { canEdit: boolean };

export function QrLocations({ tenantId, eventId, canEdit }: Props) {
  const t = useTranslations("QrLocations");
  const { snapshot, failed, refresh } = useQrLocations({ tenantId, eventId });

  return (
    <>
      {failed && (
        <Alert
          variant="destructive"
          className="flex items-center gap-2 *:[svg]:translate-y-0"
        >
          <CircleAlert aria-hidden />
          <AlertTitle className="flex-1">{t("loadFailed")}</AlertTitle>
          <Button size="sm" onPress={refresh}>
            {t("retry")}
          </Button>
        </Alert>
      )}
      {snapshot && (
        <QrLocationList
          graphKey={{ tenantId, eventId }}
          snapshot={snapshot}
          canEdit={canEdit}
          onChanged={refresh}
        />
      )}
      {!snapshot && !failed && (
        <p role="status" className="text-sm text-muted-foreground">
          {t("loading")}
        </p>
      )}
    </>
  );
}

function QrLocationList({
  graphKey,
  snapshot,
  canEdit,
  onChanged,
}: {
  graphKey: GraphKey;
  snapshot: QrLocationsSnapshot;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const t = useTranslations("QrLocations");
  const tGraph = useTranslations("Graph");
  const locale = useLocale();
  const { qrLocations, meta } = snapshot;
  const graph = useMemo(
    () =>
      withGroupedLabels(
        snapshot.graph,
        locale,
        tGraph("nodeType.EXTERNAL"),
        (element, group) => t("inGroup", { element, group }),
      ),
    [snapshot.graph, locale, t, tGraph],
  );
  const options = useMemo(
    () => qrElementOptions(graph, locale),
    [graph, locale],
  );
  const graphEditLink = (
    <Link href={graphEditPath(graphKey.eventId)}>{tGraph("viewer.edit")}</Link>
  );

  return (
    <>
      {meta && meta.draftRevisionId !== meta.revisionId && (
        <Alert role="status">
          <Info aria-hidden />
          <AlertTitle>{tGraph("editor.unpublishedChanges")}</AlertTitle>
          <AlertDescription>
            <p>{t("unpublished")}</p>
            {graphEditLink}
          </AlertDescription>
        </Alert>
      )}
      {canEdit &&
        (options.length > 0 ? (
          <QrLocationFormDialog
            graphKey={graphKey}
            graph={graph}
            options={options}
            onChanged={onChanged}
          />
        ) : (
          <Alert role="note">
            <Info aria-hidden />
            <AlertDescription>
              <p>{t("noElements")}</p>
              {graphEditLink}
            </AlertDescription>
          </Alert>
        ))}
      {qrLocations.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {qrLocations.map((location) => (
            <li
              key={location.qrLocationId}
              className="flex flex-col items-start justify-between gap-3 px-4 py-3 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 wrap-anywhere">
                <p className="font-medium">{location.name}</p>
                <p className="text-sm text-muted-foreground">
                  {t("kindValue", { kind: location.kind })}
                </p>
                <p className="text-sm text-muted-foreground">
                  {t("elementValue", {
                    element: linkableElementLabel(graph, location.element),
                  })}
                </p>
              </div>
              {canEdit && (
                <div className="flex shrink-0 gap-2">
                  <QrLocationFormDialog
                    graphKey={graphKey}
                    graph={graph}
                    location={location}
                    options={options}
                    onChanged={onChanged}
                  />
                  <RemoveQrLocationDialog
                    graphKey={graphKey}
                    location={location}
                    onRemoved={onChanged}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
