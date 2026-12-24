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
import { QrLocationCodeDialog } from "./QrLocationCodeDialog";
import { QrLocationFormDialog } from "./QrLocationFormDialog";
import { qrElementOptions, withGroupedLabels } from "./qrLocationElements";
import { RemoveQrLocationDialog } from "./RemoveQrLocationDialog";
import { useQrLocations } from "./useQrLocations";

type Props = GraphKey & { canEdit: boolean };

export function QrLocations({ tenantId, eventId, canEdit }: Props) {
  const t = useTranslations("QrLocations");
  const { loaded, failed, refresh } = useQrLocations({ tenantId, eventId });

  return (
    <>
      {failed && <LoadFailedAlert title={t("loadFailed")} onRetry={refresh} />}
      {loaded && (
        <QrLocationList
          graphKey={{ tenantId, eventId }}
          snapshot={loaded.snapshot}
          issuedPaths={loaded.issuedPaths}
          canEdit={canEdit}
          onChanged={refresh}
        />
      )}
      {!loaded && !failed && (
        <p role="status" className="text-sm text-muted-foreground">
          {t("loading")}
        </p>
      )}
    </>
  );
}

function LoadFailedAlert({
  title,
  onRetry,
}: {
  title: string;
  onRetry: () => void;
}) {
  const t = useTranslations("QrLocations");
  return (
    <Alert
      variant="destructive"
      className="flex items-center gap-2 *:[svg]:translate-y-0"
    >
      <CircleAlert aria-hidden />
      <AlertTitle className="flex-1">{title}</AlertTitle>
      <Button size="sm" onPress={onRetry}>
        {t("retry")}
      </Button>
    </Alert>
  );
}

function QrLocationList({
  graphKey,
  snapshot,
  issuedPaths,
  canEdit,
  onChanged,
}: {
  graphKey: GraphKey;
  snapshot: QrLocationsSnapshot;
  issuedPaths: Map<string, string> | null;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const t = useTranslations("QrLocations");
  const tGraph = useTranslations("Graph");
  const locale = useLocale();
  const { qrLocations, meta } = snapshot;
  const unpublished = meta && meta.draftRevisionId !== meta.revisionId;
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
      {unpublished && (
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
      {issuedPaths === null && qrLocations.length > 0 && (
        <LoadFailedAlert title={t("code.loadFailed")} onRetry={onChanged} />
      )}
      {qrLocations.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="divide-y rounded-md border">
          {qrLocations.map((location) => {
            const path = issuedPaths?.get(location.qrLocationId);
            return (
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
                  {issuedPaths && !path && (
                    <p className="text-sm text-muted-foreground">
                      {t(unpublished ? "code.unpublished" : "code.pending")}
                    </p>
                  )}
                </div>
                {(canEdit || path) && (
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {path && (
                      <QrLocationCodeDialog name={location.name} path={path} />
                    )}
                    {canEdit && (
                      <>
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
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
