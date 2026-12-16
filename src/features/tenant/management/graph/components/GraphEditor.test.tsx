// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { PLACEHOLDER_GRAPH } from "@/features/graph/placeholderGraph";
import { createOrpcHandlers } from "@/mocks/handlers";
import { MOCK_SERVER_MESSAGE } from "@/mocks/router";
import { server } from "@/mocks/server";
import { IntlTestProvider } from "@/test/IntlTestProvider";
import { enableMsw } from "@/test/msw";
import { isExternalNode, isPointNode } from "../type";
import { GraphEditor } from "./GraphEditor";

enableMsw();

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  Object.assign(window, {
    DOMMatrixReadOnly: class {
      m22 = 1;
    },
  });
});

afterEach(() => {
  cleanup();
});

function mountEditor({ canPublish = true } = {}) {
  render(
    <IntlTestProvider>
      <div style={{ width: 1200, height: 800 }}>
        <GraphEditor tenantId="t" eventId="e" canPublish={canPublish} />
      </div>
    </IntlTestProvider>,
  );
}

async function renderEditor() {
  mountEditor();
  return screen.findByRole("button", { name: "保存" });
}

describe("GraphEditor の保存", () => {
  it("検証エラーを違反の種類の文言で表示し、原因のポイントを選択する", async () => {
    server.use(
      ...createOrpcHandlers({
        saveGraphError: {
          code: "BAD_REQUEST",
          violations: [
            {
              kind: "NODE_WITHOUT_ROUTE",
              elementKind: "node",
              elementId: "ph_hall2f",
              relatedIds: [],
            },
          ],
        },
      }),
    );

    fireEvent.click(await renderEditor());

    const alert = await screen.findByRole("alert");
    expect(
      within(alert).getByText("ルート図に保存できない箇所があります"),
    ).toBeTruthy();
    expect(
      within(alert).getByText(
        "ほかのポイントとルートでつながっていないポイントがあります。ポイント同士をルートでつないでください。",
      ),
    ).toBeTruthy();
    expect(within(alert).queryByText(MOCK_SERVER_MESSAGE)).toBeNull();
    expect(
      within(alert).queryByText(
        "ポイントが2個以上必要です。外部ポイントは数に含みません。",
      ),
    ).toBeNull();
    expect(
      (screen.getByRole("textbox", { name: /ラベル/ }) as HTMLInputElement)
        .value,
    ).toBe("2F ホール");
  });

  it("ポイントが1個しかないと、ポイントの数とルートの不足を別々の行で表示する", async () => {
    const point = PLACEHOLDER_GRAPH.nodes.find(
      (node) => isPointNode(node) && !isExternalNode(node),
    );
    const external = PLACEHOLDER_GRAPH.nodes.find(isExternalNode);
    if (!point || !external) throw new Error("fixture");
    server.use(
      ...createOrpcHandlers({
        graph: {
          nodes: [
            { ...point, parentId: undefined },
            { ...external, parentId: undefined },
          ],
          edges: [],
        },
        saveGraphError: {
          code: "BAD_REQUEST",
          violations: [
            {
              kind: "NODE_WITHOUT_ROUTE",
              elementKind: "node",
              elementId: point.id,
              relatedIds: [],
            },
          ],
        },
      }),
    );

    fireEvent.click(await renderEditor());

    const alert = await screen.findByRole("alert");
    expect(
      within(alert).getByText("ルート図に保存できない箇所があります"),
    ).toBeTruthy();
    expect([...alert.querySelectorAll("p")].map((p) => p.textContent)).toEqual([
      "ポイントが2個以上必要です。外部ポイントは数に含みません。",
      "ほかのポイントとルートでつながっていないポイントがあります。ポイント同士をルートでつないでください。",
    ]);
  });

  it("違反が複数あると、ID を持つ要素をすべて選択する", async () => {
    server.use(
      ...createOrpcHandlers({
        saveGraphError: {
          code: "BAD_REQUEST",
          violations: [
            {
              kind: "NODE_WITHOUT_ROUTE",
              elementKind: "node",
              elementId: "ph_hall2f",
              relatedIds: [],
            },
            {
              kind: "GROUP_WITHOUT_MEMBERS",
              elementKind: "group",
              elementId: "ph_floor2",
              relatedIds: [],
            },
            {
              kind: "SELF_LOOP_EDGE",
              elementKind: "edge",
              elementId: "ph_e1",
              relatedIds: ["ph_hall2f"],
            },
            {
              kind: "EMPTY_NODE_ID",
              elementKind: "node",
              elementId: "",
              relatedIds: [],
            },
          ],
        },
      }),
    );

    fireEvent.click(await renderEditor());

    const panel = await screen.findByRole("complementary");
    expect(await within(panel).findByText("ノード: 1件")).toBeTruthy();
    expect(within(panel).getByText("矢印: 1件")).toBeTruthy();
    expect(within(panel).getByText("グループ: 1件")).toBeTruthy();
  });

  it("検証以外の失敗では汎用のエラーを表示する", async () => {
    server.use(http.post("*/rpc/graph/saveGraph", () => HttpResponse.error()));

    fireEvent.click(await renderEditor());

    const alert = await screen.findByRole("alert");
    expect(
      within(alert).getByText(
        "保存に失敗しました。時間をおいてもう一度お試しください。",
      ),
    ).toBeTruthy();
    expect(within(alert).queryByText("network")).toBeNull();
  });

  it("保存に成功すると保存済みを知らせる", async () => {
    fireEvent.click(await renderEditor());

    expect(await screen.findByText("保存しました")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("GraphEditor の公開", () => {
  const unpublished = {
    graphMeta: { revisionId: "revision-1", draftRevisionId: "revision-2" },
  };
  const publishButton = () =>
    screen.findByRole<HTMLButtonElement>("button", { name: "公開" });
  const confirmPublish = async () => {
    await screen.findByText("未公開の変更があります");
    fireEvent.click(await publishButton());
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "公開" }));
  };

  it("公開中のルート図と下書きが同じあいだは公開できず、保存すると未公開の変更を知らせる", async () => {
    fireEvent.click(await renderEditor());

    expect(await screen.findByText("未公開の変更があります")).toBeTruthy();
    expect((await publishButton()).disabled).toBe(false);
  });

  it("変更がなければ公開ボタンを押せない", async () => {
    mountEditor();

    expect((await publishButton()).disabled).toBe(true);
    expect(screen.queryByText("未公開の変更があります")).toBeNull();
  });

  it("確認のうえで公開し、未公開の変更の表示を消す", async () => {
    server.use(...createOrpcHandlers(unpublished));
    mountEditor();

    await confirmPublish();

    expect(await screen.findByText("公開しました")).toBeTruthy();
    expect(screen.queryByText("未公開の変更があります")).toBeNull();
    expect((await publishButton()).disabled).toBe(true);
  });

  it("公開できない理由を違反の種類の文言で表示し、原因のポイントを選択する", async () => {
    server.use(
      ...createOrpcHandlers({
        ...unpublished,
        publishRevisionError: {
          code: "PRECONDITION_FAILED",
          violations: [
            {
              kind: "POINT_WITHOUT_LABEL",
              elementKind: "node",
              elementId: "ph_hall2f",
              relatedIds: [],
            },
          ],
        },
      }),
    );
    mountEditor();

    await confirmPublish();

    const alert = await screen.findByRole("alert");
    expect(
      within(alert).getByText("ルート図に公開できない箇所があります"),
    ).toBeTruthy();
    expect(
      within(alert).getByText("名前が入っていないポイントがあります。"),
    ).toBeTruthy();
    expect(
      (screen.getByRole("textbox", { name: /ラベル/ }) as HTMLInputElement)
        .value,
    ).toBe("2F ホール");
  });

  it("アーカイブ済みなどで公開できないときは、その旨を表示する", async () => {
    server.use(
      ...createOrpcHandlers({
        ...unpublished,
        publishRevisionError: { code: "PRECONDITION_FAILED" },
      }),
    );
    mountEditor();

    await confirmPublish();

    expect(
      await screen.findByText(
        "イベントが見つからないか、アーカイブ済みのため公開できませんでした。",
      ),
    ).toBeTruthy();
  });

  it("保存に失敗したら公開しない", async () => {
    server.use(
      http.post("*/rpc/graph/saveGraph", () => HttpResponse.error()),
      http.post("*/rpc/graph/publishRevision", () => {
        throw new Error("must not publish");
      }),
      ...createOrpcHandlers(unpublished),
    );
    mountEditor();

    await confirmPublish();

    expect(
      await screen.findByText(
        "保存に失敗しました。時間をおいてもう一度お試しください。",
      ),
    ).toBeTruthy();
  });

  it("イベントを管理する権限がなければ公開ボタンを出さない", async () => {
    server.use(...createOrpcHandlers(unpublished));
    mountEditor({ canPublish: false });

    expect(await screen.findByText("未公開の変更があります")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "公開" })).toBeNull();
  });
});

describe("GraphEditor の作成ガイド", () => {
  const EMPTY_GRAPH = { nodes: [], edges: [] };

  it("グラフがあるイベントでは出さない", async () => {
    await renderEditor();
    expect(screen.queryByText("ルート図の作成ガイド")).toBeNull();
  });

  it("空のグラフで出し、挙げたポイントでエディタを始める", async () => {
    server.use(...createOrpcHandlers({ graph: EMPTY_GRAPH }));
    mountEditor();

    const guide = await screen.findByRole("dialog");
    fireEvent.change(within(guide).getByLabelText("ポイント 1"), {
      target: { value: "入口" },
    });
    fireEvent.click(
      within(guide).getByRole("button", { name: "ポイントを追加" }),
    );
    fireEvent.change(within(guide).getByLabelText("ポイント 2"), {
      target: { value: "ホール" },
    });
    fireEvent.click(within(guide).getByRole("button", { name: "次へ" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "ここまでの設定で作る" }),
    );

    expect(await screen.findAllByText("入口")).not.toHaveLength(0);
    expect(screen.getAllByText("ホール")).not.toHaveLength(0);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("ガイドを使わないと空のエディタを開く", async () => {
    server.use(...createOrpcHandlers({ graph: EMPTY_GRAPH }));
    mountEditor();

    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "ガイドを使わない",
      }),
    );

    expect(await screen.findByRole("button", { name: "保存" })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
