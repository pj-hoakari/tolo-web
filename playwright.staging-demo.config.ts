import { defineConfig } from "@playwright/test";
import { stagingAuthFile } from "./e2e/staging/event";
import demo from "./playwright.demo.config";

// 発表で流す「ステージングの画面めぐり」の動画を撮る（pnpm test:e2e:staging-demo）。
//  - 相手は動いている環境（既定は lab の https://test.tolo.mercuryksm.net）。モックの web は起動しない
//  - 先に login が画面つきのブラウザを開くので、手でログインする。ログインの状態は
//    playwright/.auth/staging.json に残り、録画（tour）はそれを使うのでログインは映らない
//  - 録画の大きさと倍率は playwright.demo.config.ts と同じ（1440×810 を 1920×1080 で録る）
//  - 動画は test-results/ の tour のフォルダーに video.webm、場面の区切りは chapters.txt
//
// 環境変数
//  - TOLO_DEMO_BASE_URL: テナントのホストの URL（既定 https://test.tolo.mercuryksm.net）
//  - TOLO_DEMO_EVENT_ID: イベント ID（既定は seed のイベント fedcba9876543210）
export default defineConfig({
  ...demo,
  testDir: "e2e/staging",
  testMatch: "**/*.staging.ts",
  webServer: undefined,
  use: {
    ...demo.use,
    baseURL:
      process.env.TOLO_DEMO_BASE_URL ?? "https://test.tolo.mercuryksm.net",
  },
  projects: [
    {
      name: "login",
      testMatch: "**/login.staging.ts",
      use: { browserName: "chromium", headless: false, video: "off" },
    },
    {
      name: "tour",
      testMatch: "**/tour.staging.ts",
      dependencies: ["login"],
      use: { browserName: "chromium", storageState: stagingAuthFile },
    },
  ],
});
