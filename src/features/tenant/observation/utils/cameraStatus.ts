import type { CameraCyclePhase } from "./cameraScheduler";

export type CameraStatusKey = "preparing" | "observing" | "noVideo" | "error";

/**
 * カメラのタブに表示する状態を決める。
 * 取得・推論のフェーズより、ソースや推論のエラーを優先する。
 */
export function resolveCameraStatusKey({
  phase,
  stale = false,
  hasError = false,
}: {
  phase?: CameraCyclePhase | null;
  stale?: boolean;
  hasError?: boolean;
}): CameraStatusKey {
  if (hasError || phase === "error") {
    return "error";
  }
  if (phase === "inferring" || phase === "ready") {
    return "observing";
  }
  if (phase === "stale" || (phase === "waiting" && stale)) {
    return "noVideo";
  }
  return "preparing";
}

export const CAMERA_STATUS_DOT_CLASS: Record<CameraStatusKey, string> = {
  preparing: "bg-muted-foreground",
  observing: "bg-emerald-500",
  noVideo: "bg-amber-500",
  error: "bg-destructive",
};
