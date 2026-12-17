import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PLAYWRIGHT_PORT ?? 3100);

export const mockServerEnv = {
  NEXT_PUBLIC_API_MOCKING: "enabled",
  NEXT_PUBLIC_CROWD_DETECTION_MOCKING: "enabled",
  NEXT_PUBLIC_CROWD_DETECTION_MODEL_PATH: "/models/yolo26n.onnx",
  TENANT_SUBDOMAIN_MOCKING: "enabled",
  AUTH_MOCKING: "enabled",
  AUTH_MOCK_USER_ID: "user-owner",
  FIREBASE_PROJECT_ID: "e2e-tolo-signaling",
};

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  // CI runners have 4 vCPUs. Two browser workers leave room for the Next.js
  // server on the same runner, which is faster and more stable than piling on
  // workers. The suite is parallelised across CI shards instead.
  workers: process.env.CI
    ? Number(process.env.PLAYWRIGHT_WORKERS ?? 2)
    : undefined,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://test.localhost:${port}`,
    locale: "ja-JP",
    timezoneId: "Asia/Tokyo",
    // Recording a trace costs ~20% of the whole suite. Keep it off unless a
    // failure is being investigated: PLAYWRIGHT_TRACE=retain-on-failure|on.
    trace:
      process.env.PLAYWRIGHT_TRACE === "on"
        ? "on"
        : process.env.PLAYWRIGHT_TRACE === "retain-on-failure"
          ? "retain-on-failure"
          : "off",
    screenshot: "only-on-failure",
    video: process.env.PLAYWRIGHT_VIDEO === "on" ? "on" : "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `pnpm build && pnpm exec next start -p ${port}`,
    url: `http://localhost:${port}`,
    env: mockServerEnv,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
