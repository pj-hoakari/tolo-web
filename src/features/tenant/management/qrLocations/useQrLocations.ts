"use client";

import { useCallback, useEffect, useState } from "react";
import {
  fetchQrLocations,
  type GraphKey,
  type QrLocationsSnapshot,
} from "@/features/graph";

export function useQrLocations({ tenantId, eventId }: GraphKey) {
  const [snapshot, setSnapshot] = useState<QrLocationsSnapshot | null>(null);
  const [failed, setFailed] = useState(false);
  const [request, setRequest] = useState<GraphKey>({ tenantId, eventId });
  const refresh = useCallback(
    () => setRequest({ tenantId, eventId }),
    [tenantId, eventId],
  );

  useEffect(() => {
    let active = true;
    fetchQrLocations(request).then(
      (loaded) => {
        if (!active) return;
        setSnapshot(loaded);
        setFailed(false);
      },
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, [request]);

  return { snapshot, failed, refresh };
}
