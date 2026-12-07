import { describe, expect, it } from "vitest";
import { roomLabel, textEm } from "./roomLabel";

describe("部屋・区画の名前の出し方", () => {
  it("文字の幅は、全角 1・半角 0.6（em）", () => {
    expect(textEm("受付")).toBe(2);
    expect(textEm("401")).toBeCloseTo(1.8);
  });
  it("大きい部屋ほど大きく出す（上限あり）", () => {
    const small = roomLabel("教室", 120, 80);
    const large = roomLabel("教室", 400, 300);
    expect(large.size).toBeGreaterThan(small.size);
    expect(large.size).toBeLessThanOrEqual(22);
  });
  it("幅が足りなければ、入る大きさまで小さくする", () => {
    // 1 行でも 2 行でも、どの行も部屋の幅（左右の余白を除く）に収まる
    const l = roomLabel("女子トイレ", 80, 140);
    for (const line of l.lines)
      expect(l.size * textEm(line, 0.04)).toBeLessThanOrEqual(80 - 16);
  });
  it("大きい部屋は、名前を少し大きく出す（上限あり）", () => {
    expect(roomLabel("ホール", 520, 480).size).toBe(22);
  });
  it("2 行の方が大きく出せるときは、お客さんの画面と同じ所で分ける", () => {
    const l = roomLabel("男子・女子トイレ", 90, 160);
    expect(l.lines).toEqual(["男子", "女子トイレ"]);
  });
  it("どうしても入らないときは、最小の大きさで 1 行にする", () => {
    expect(roomLabel("とても長い名前の会議室", 30, 30)).toEqual({
      lines: ["とても長い名前の会議室"],
      size: 9,
    });
  });
  it("目印・マークの分は、名前に使える高さから引く", () => {
    const free = roomLabel("教室", 200, 60);
    const withMark = roomLabel("教室", 200, 60, { reserved: 40 });
    expect(withMark.size).toBeLessThan(free.size);
  });
});

describe("名前の大きさ（倍率）を変えたときの行の分け方", () => {
  // 部屋の幅に 1 行で入る名前
  const name = "情報処理演習室";
  const w = 200;
  const h = 120;
  const inner = (w - 16) * 0.94; // 名前に使える幅

  it("大きくして 1 行に入らなくなったら、2 行に分ける（部屋からはみ出さない）", () => {
    expect(roomLabel(name, w, h).lines).toHaveLength(1);
    const big = roomLabel(name, w, h, { scale: 2 });
    expect(big.lines).toHaveLength(2);
    for (const line of big.lines)
      expect(textEm(line, 0.04) * big.size).toBeLessThanOrEqual(inner + 0.01);
    expect(big.size).toBeGreaterThan(roomLabel(name, w, h).size);
  });

  it("小さくして 1 行に入るなら、2 行に分けていた名前も 1 行にする", () => {
    // 1 倍では 2 行に分ける長い名前
    const long = "情報処理演習室・プログラミング教室";
    expect(roomLabel(long, w, h).lines).toHaveLength(2);
    const small = roomLabel(long, w, h, { scale: 0.5 });
    expect(small.lines).toEqual([long]);
  });

  it("返す大きさは、倍率をかけたあとの大きさ", () => {
    const one = roomLabel("教室", 400, 300);
    expect(roomLabel("教室", 400, 300, { scale: 0.5 }).size).toBeCloseTo(
      one.size * 0.5,
    );
  });
});
