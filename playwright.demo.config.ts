import { defineConfig } from "@playwright/test";
import {
  authFile,
  devServerURL,
  mockStorageState,
  remoteBaseURL,
} from "./e2e/demo/target";
import base, { mockServerEnv } from "./playwright.config";

// 発表で流す動画を撮るための E2E（いつもの E2E とは別。pnpm test:e2e:demo で流す）。
//  - e2e/demo/*.demo.ts だけを流す（いつもの E2E は *.spec.ts だけを流すので、こちらは含まれない）
//  - 画面は 1440×810 のまま、1920×1080 で録画する。ブラウザの倍率（4/3）も合わせないと、
//    1440×810 を引き伸ばしたぼやけた動画になる
//  - 動画は test-results/ のケース別フォルダーに video.webm で残る
export default defineConfig({
  ...base,
  testDir: "e2e/demo",
  testMatch: "**/*.demo.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 300_000,
  webServer: remoteBaseURL
    ? undefined
    : {
        command: "pnpm dev",
        url: "http://localhost:3000",
        env: { ...mockServerEnv, SINGLE_ORIGIN_TENANT_SUBDOMAIN: "test" },
        reuseExistingServer: true,
        timeout: 180_000,
      },
  use: {
    ...base.use,
    baseURL: remoteBaseURL ?? devServerURL,
    viewport: { width: 1440, height: 810 },
    deviceScaleFactor: 4 / 3,
    launchOptions: { args: ["--force-device-scale-factor=1.3333333"] },
    video: { mode: "on", size: { width: 1920, height: 1080 } },
  },
  // base の Desktop Chrome は画面の大きさを 1280×720 に決めてしまうので、使わない
  projects: remoteBaseURL
    ? [
        {
          name: "login",
          testMatch: "**/login.setup.ts",
          use: { browserName: "chromium", headless: false, video: "off" },
        },
        {
          name: "reset",
          testMatch: "**/reset-guide-map.setup.ts",
          dependencies: ["login"],
          use: {
            browserName: "chromium",
            storageState: authFile,
            video: "off",
          },
        },
        {
          name: "demo",
          dependencies: ["reset"],
          use: { browserName: "chromium", storageState: authFile },
        },
      ]
    : [
        {
          name: "demo",
          use: { browserName: "chromium", storageState: mockStorageState },
        },
      ],
});
