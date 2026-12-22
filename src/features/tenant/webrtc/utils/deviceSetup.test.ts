import { describe, expect, it } from "vitest";
import { deviceSetupPath, readDeviceSetup } from "./deviceSetup";

const page = "8c1f0e2a5d4b3c6e";
const camera = "5e6f708192a3b4c5";
const read = (query: string) => readDeviceSetup(new URLSearchParams(query));

describe("readDeviceSetup", () => {
  it.each([
    ["", "equipment"],
    ["type=esp&step=unknown", "equipment"],
    [`type=single&step=wifi&page=${page}`, "equipment"],
    ["type=single&step=open", "page"],
    ["type=single&step=open&page=../../management", "page"],
    [`type=single&step=open&page=${page}`, "open"],
    [`type=esp&step=open&page=${page}`, "camera"],
    [`type=esp&step=wifi&page=${page}&camera=${camera}`, "wifi"],
  ])("%s は %s の画面にする", (query, step) => {
    expect(read(query).step).toBe(step);
  });

  it("映像の受け取りを許可して戻ると次の画面へ進み、失敗したら同じ画面に残る", () => {
    const query = `type=esp&step=connect&page=${page}&camera=${camera}`;
    expect(read(`${query}&cameraConnection=authorized`).step).toBe("open");
    expect(read(`${query}&cameraConnection=failed`).step).toBe("connect");
  });

  it("URL に書いた状態をそのまま読み戻せる", () => {
    const setup = {
      type: "esp",
      step: "connect",
      pageId: page,
      cameraId: camera,
    } as const;
    const url = new URL(deviceSetupPath("e", setup), "http://localhost");
    expect(url.pathname).toBe("/event/e/observation/setup");
    expect(readDeviceSetup(url.searchParams)).toEqual(setup);
  });
});
