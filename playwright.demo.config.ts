import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

// 発表で流す動画を撮るための E2E（いつもの E2E とは別。pnpm test:e2e:demo で流す）。
//  - e2e/*.demo.ts だけを流す（いつもの E2E は *.spec.ts だけを流すので、こちらは含まれない）
//  - 画面は 1440×810 のまま、1920×1080 で録画する。ブラウザの倍率（4/3）も合わせないと、
//    1440×810 を引き伸ばしたぼやけた動画になる
//  - 動画は test-results/ のケース別フォルダーに video.webm で残る
export default defineConfig({
  ...base,
  testMatch: "**/*.demo.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 300_000,
  use: {
    ...base.use,
    viewport: { width: 1440, height: 810 },
    deviceScaleFactor: 4 / 3,
    launchOptions: { args: ["--force-device-scale-factor=1.3333333"] },
    video: { mode: "on", size: { width: 1920, height: 1080 } },
  },
  // base の Desktop Chrome は画面の大きさを 1280×720 に決めてしまうので、使わない
  projects: [{ name: "chromium", use: { browserName: "chromium" } }],
});
