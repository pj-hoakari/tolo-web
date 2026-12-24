"use client";

import { useCallback, useEffect, useState } from "react";
import {
  fetchQrLocations,
  type GraphKey,
  type QrLocationsSnapshot,
} from "@/features/graph";
import { orpc } from "@/lib/orpc";

type LoadedQrLocations = {
  snapshot: QrLocationsSnapshot;
  issuedPaths: Map<string, string> | null;
};

function fetchIssuedPaths(eventId: string) {
  return orpc.guest.listIssuedUrls({ eventId }).then(
    ({ issuedUrls }) =>
      new Map(issuedUrls.map((issued) => [issued.qrLocationId, issued.path])),
    () => null,
  );
}

export function useQrLocations({ tenantId, eventId }: GraphKey) {
  const [loaded, setLoaded] = useState<LoadedQrLocations | null>(null);
  const [failed, setFailed] = useState(false);
  const [request, setRequest] = useState<GraphKey>({ tenantId, eventId });
  const refresh = useCallback(
    () => setRequest({ tenantId, eventId }),
    [tenantId, eventId],
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchQrLocations(request),
      fetchIssuedPaths(request.eventId),
    ]).then(
      ([snapshot, issuedPaths]) => {
        if (!active) return;
        setLoaded({ snapshot, issuedPaths });
        setFailed(false);
      },
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [request]);

  return { loaded, failed, refresh };
}
