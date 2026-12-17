export const remoteBaseURL = process.env.TOLO_DEMO_BASE_URL || undefined;
export const devServerURL = "http://localhost:3000";

const kcgMockEventId = "0000000000c90001";
export const mockStorageState = {
  cookies: [],
  origins: [
    {
      origin: devServerURL,
      localStorage: [{ name: "msw:mock-events", value: '["kcg-test"]' }],
    },
  ],
};

/** 録画するイベント。動いている環境での既定は tolo-manifest の seed のイベント */
export const eventId =
  process.env.TOLO_DEMO_EVENT_ID ??
  (remoteBaseURL ? "fedcba9876543210" : kcgMockEventId);
export const managementPath = `/event/${eventId}/management`;

export const writableEventId =
  process.env.TOLO_DEMO_WRITABLE_EVENT_ID ??
  (remoteBaseURL ? undefined : kcgMockEventId);
export const writableSkipReason =
  "TOLO_DEMO_WRITABLE_EVENT_ID（書き換えてよいイベント）が未指定";
export const mockOnlySkipReason =
  "モックの web でだけ撮る（テナント全体にデータを増やす、またはモックの状態を差し替える）";

/** 手でログインした状態を残すファイル（.gitignore 済み） */
export const authFile = "playwright/.auth/demo.json";
