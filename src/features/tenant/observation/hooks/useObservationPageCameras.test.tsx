// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { orpc } from "@/lib/orpc";
import type { DelegatedCamera } from "@/server/router";
import { IntlTestProvider } from "@/test/IntlTestProvider";
import { useCrowdVideoSources } from "./useCrowdVideoSources";
import { useObservationPageCameras } from "./useObservationPageCameras";

vi.mock("@/lib/orpc", () => ({
  orpc: { camera: { listDelegatedCameras: vi.fn() } },
}));
vi.mock("../utils/detectCrowd", () => ({
  DetectionModelLoadError: class extends Error {},
  initializeCrowdDetector: vi.fn(async () => {}),
  resetCrowdTracking: vi.fn(),
}));
afterEach(cleanup);

it("retries a failed camera list request", async () => {
  vi.mocked(orpc.camera.listDelegatedCameras)
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ cameras: [] });
  const { result } = renderHook(() =>
    useObservationPageCameras({ eventId: "event", pageEdgeDeviceId: "page" }),
  );
  await waitFor(() => expect(result.current.status).toBe("error"));
  act(() => result.current.retry());
  await waitFor(() => expect(result.current.status).toBe("ready"));
  expect(orpc.camera.listDelegatedCameras).toHaveBeenCalledTimes(2);
});

it("keeps a linked camera visible to the page even when its connection is not authorized", async () => {
  vi.mocked(orpc.camera.listDelegatedCameras).mockResolvedValue({
    cameras: [
      {
        edgeDeviceId: "paused",
        name: "Paused",
        connectionAuthorized: false,
      },
    ] as DelegatedCamera[],
  });
  const { result } = renderHook(
    () =>
      useObservationPageCameras({ eventId: "event", pageEdgeDeviceId: "page" }),
    { wrapper: IntlTestProvider },
  );
  await waitFor(() => expect(result.current.status).toBe("ready"));
  expect(result.current.cameras).toEqual([]);
  expect(result.current.hasLinkedCameras).toBe(true);
  expect(result.current.cameraConnectionError).toMatchObject({
    code: "CONNECTION_AUTHORIZATION_REQUIRED",
    cameraEdgeDeviceId: "paused",
  });
});

it("connects the authorized camera when another linked camera is paused", async () => {
  vi.mocked(orpc.camera.listDelegatedCameras).mockResolvedValue({
    cameras: [
      {
        edgeDeviceId: "paused",
        name: "Paused",
        connectionAuthorized: false,
      },
      {
        edgeDeviceId: "active",
        name: "Active",
        connectionAuthorized: true,
      },
    ] as DelegatedCamera[],
  });
  const createSource = vi.fn(() => ({
    label: "camera",
    open: vi.fn().mockResolvedValue({
      kind: "objectUrl",
      url: "blob:camera",
      loop: false,
    }),
    close: vi.fn(),
    lastFrameAt: () => null,
  }));
  const { result } = renderHook(
    () => {
      const list = useObservationPageCameras({
        eventId: "event",
        pageEdgeDeviceId: "page",
        requestedCameraId: "paused",
      });
      const sources = useCrowdVideoSources(
        list.cameras.map((camera) => ({
          cameraEdgeId: camera.edgeDeviceId,
          createSource,
        })),
        list.initialCameraId,
      );
      return { list, sources };
    },
    { wrapper: IntlTestProvider },
  );
  await waitFor(() => expect(result.current.list.status).toBe("ready"));
  expect(
    result.current.list.cameras.map((camera) => camera.edgeDeviceId),
  ).toEqual(["active"]);
  expect(result.current.list.initialCameraId).toBe("active");
  expect(result.current.list.hasLinkedCameras).toBe(true);
  expect(result.current.list.cameraConnectionError).toMatchObject({
    code: "CONNECTION_AUTHORIZATION_REQUIRED",
    cameraEdgeDeviceId: "paused",
    eventId: "event",
    pageEdgeDeviceId: "page",
  });
  act(() => result.current.sources.start());
  await waitFor(() => expect(result.current.sources.status).toBe("detecting"));
  expect([...result.current.sources.videoSources.keys()]).toEqual(["active"]);
  expect(createSource).toHaveBeenCalledOnce();
});
