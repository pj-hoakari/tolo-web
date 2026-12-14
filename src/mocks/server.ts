import { setupServer } from "msw/node";
import { handlers } from "./handlers";

/**
 * node 環境（Vitest unit プロジェクト）でモック API を使うための server
 * MSW を使うテストファイルは `src/test/msw.ts` の enableMsw() を呼び、
 * listen / resetHandlers / close を有効化する（全ファイル共通の setup では起動しない）
 * 個別テストで一時的に handler を差し替えるときは server.use(...) を使う
 */
export const server = setupServer(...handlers);
