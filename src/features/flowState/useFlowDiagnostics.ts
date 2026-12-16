"use client";

import { useCallback, useEffect, useState } from "react";
import { orpc } from "@/lib/orpc";
import type { FlowDiagnostics } from "./type";

const FLOW_DIAGNOSTICS_INTERVAL_MS = 30_000;

const EMPTY: FlowDiagnostics = {
  flowElementStates: [],
  flowWarnings: [],
  latestCycle: null,
  lastOptimizedCycle: null,
  routeControls: [],
  dangerFlags: [],
};

export function useFlowDiagnostics(eventId: string) {
  const [diagnostics, setDiagnostics] = useState<FlowDiagnostics>(EMPTY);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setDiagnostics(await orpc.observation.getFlowDiagnostics({ eventId }));
      setFailed(false);
      setLoaded(true);
    } catch {
      setFailed(true);
    }
  }, [eventId]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(
      () => void refresh(),
      FLOW_DIAGNOSTICS_INTERVAL_MS,
    );
    return () => clearInterval(timer);
  }, [refresh]);

  return { ...diagnostics, failed, loaded, refresh };
}
