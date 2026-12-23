"use client";

import { type Dispatch, type SetStateAction, useEffect, useState } from "react";
import { fetchGraphMeta, type GraphKey } from "../api";
import type { GraphMeta } from "../graphDataSchema";

export function useGraphMeta({
  tenantId,
  eventId,
}: GraphKey): [GraphMeta | null, Dispatch<SetStateAction<GraphMeta | null>>] {
  const [meta, setMeta] = useState<GraphMeta | null>(null);
  useEffect(() => {
    let active = true;
    fetchGraphMeta({ tenantId, eventId }).then(
      (loaded) => {
        if (active) setMeta(loaded);
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, [tenantId, eventId]);
  return [meta, setMeta];
}
