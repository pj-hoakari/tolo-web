import { afterAll, afterEach, beforeAll } from "vitest";
import { server } from "@/mocks/server";

/**
 * MSW のモック API（/rpc）を使うテストファイルで呼ぶ。
 *
 * 以前は unit プロジェクトの setupFiles で全ファイルに MSW を起動していたが、
 * MSW を使うのは一部のファイルだけなので、使うファイルだけが明示的に呼ぶ。
 * 全ファイルで msw/node を読み込んで intercept を張る分の起動時間をなくすため。
 *
 * 使い方（テストファイルのトップレベル）:
 *   import { enableMsw } from "@/test/msw";
 *   enableMsw();
 */
export function enableMsw(): void {
  beforeAll(() => server.listen({ onUnhandledFrame: "bypass" }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());
}
