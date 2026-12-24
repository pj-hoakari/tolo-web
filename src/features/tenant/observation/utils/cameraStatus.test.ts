import { describe, expect, it } from "vitest";
import { resolveCameraStatusKey } from "./cameraStatus";

describe("resolveCameraStatusKey", () => {
  it.each([
    ["capturing", "preparing"],
    ["waiting", "preparing"],
    ["inferring", "observing"],
    ["ready", "observing"],
    ["stale", "noVideo"],
    ["error", "error"],
  ] as const)("%s は %s にする", (phase, expected) => {
    expect(resolveCameraStatusKey({ phase })).toBe(expected);
  });

  it("フェーズがまだないときは準備中にする", () => {
    expect(resolveCameraStatusKey({ stale: true })).toBe("preparing");
  });

  it("映像が途切れたまま待っているときは映像なしにする", () => {
    expect(resolveCameraStatusKey({ phase: "waiting", stale: true })).toBe(
      "noVideo",
    );
  });

  it("撮影の間隔が空いても、人数を数えられていれば観測中のままにする", () => {
    expect(resolveCameraStatusKey({ phase: "ready", stale: true })).toBe(
      "observing",
    );
  });

  it("エラーがあるときは他の状態よりエラーを優先する", () => {
    expect(resolveCameraStatusKey({ phase: "inferring", hasError: true })).toBe(
      "error",
    );
  });
});
