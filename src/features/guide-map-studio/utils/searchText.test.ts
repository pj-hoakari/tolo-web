import { describe, expect, it } from "vitest";
import {
  matchesSearch,
  normalizeForSearch,
  readingOf,
  toHiragana,
} from "./searchText";

describe("名前で探す（ひらがなでも見つかる）", () => {
  it("ひらがなで打っても、漢字とカタカナの名前が見つかる", () => {
    expect(matchesSearch("男子トイレ", "だんしといれ")).toBe(true);
    expect(matchesSearch("男子トイレ", "だんし")).toBe(true);
    expect(matchesSearch("女子トイレ", "じょしといれ")).toBe(true);
    expect(matchesSearch("職員室", "しょくいん")).toBe(true);
    expect(matchesSearch("受付", "うけつけ")).toBe(true);
    expect(matchesSearch("エレベーター", "えれべーたー")).toBe(true);
  });

  it("「・」や空白は気にしない", () => {
    expect(matchesSearch("男子・女子トイレ", "だんしじょしといれ")).toBe(true);
    expect(matchesSearch("男子・女子トイレ", "女子トイレ")).toBe(true);
    expect(matchesSearch("101 教室", "101きょうしつ")).toBe(true);
  });

  it("漢字のまま・全角半角・大文字小文字の違いでも見つかる", () => {
    expect(matchesSearch("男子トイレ", "男子")).toBe(true);
    expect(matchesSearch("５０５", "505")).toBe(true);
    expect(matchesSearch("Hall A", "hall a")).toBe(true);
  });

  it("違う言葉は見つからない。空の言葉では何も出さない", () => {
    expect(matchesSearch("男子トイレ", "じょし")).toBe(false);
    expect(matchesSearch("男子トイレ", "  ")).toBe(false);
  });

  it("読みは、知っている言葉だけを読みにする（長い言葉を先に当てはめる）", () => {
    expect(readingOf("多目的トイレ")).toBe("たもくてきといれ");
    expect(readingOf("職員室")).toBe("しょくいんしつ");
    expect(readingOf("ラウンジ")).toBe("らうんじ");
  });

  it("カタカナをひらがなに、区切りの文字を外してそろえる", () => {
    expect(toHiragana("トイレ・ヴ")).toBe("といれ・ゔ");
    expect(normalizeForSearch("男子・女子 トイレ")).toBe("男子女子といれ");
  });
});
