import { describe, expect, it } from "vitest";
import { toShortcutLabel } from "./useShortcutLabel";

describe("キーの見せ方（Mac は ⌘、それ以外は Ctrl）", () => {
  it("Mac ではそのまま", () => {
    expect(toShortcutLabel("tolo-web に保存（⌘S）", true)).toBe(
      "tolo-web に保存（⌘S）",
    );
  });

  it("Mac 以外では ⌘ を Ctrl+、⌘⇧ を Ctrl+Shift+ にする", () => {
    expect(toShortcutLabel("tolo-web に保存（⌘S）", false)).toBe(
      "tolo-web に保存（Ctrl+S）",
    );
    expect(toShortcutLabel("やり直し（⌘⇧Z）", false)).toBe(
      "やり直し（Ctrl+Shift+Z）",
    );
  });
});
