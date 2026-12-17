/** 録画するイベント。既定は tolo-manifest の seed のイベント */
export const eventId = process.env.TOLO_DEMO_EVENT_ID ?? "fedcba9876543210";
export const managementPath = `/event/${eventId}/management`;

/** 手でログインした状態を残すファイル（.gitignore 済み） */
export const stagingAuthFile = "playwright/.auth/staging.json";
