"use client";

import { Search } from "lucide-react";
import * as React from "react";
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import { InputGroupAddon } from "@/components/ui/input-group";
import { useShortcutLabel } from "../../hooks/useShortcutLabel";
import { useI18n } from "../../i18n/i18n";
import type { GuideMapDoc } from "../../type";
import { isConnector, paletteOf, shownColorOf } from "../../utils/guideMapDoc";
import { matchesSearch } from "../../utils/searchText";
import { Hint } from "../parts/Hint";

// 名前で探す（⌘F）。tolo-web の Combobox（React Aria の ComboBox）で作る。
//  - 入力すると当てはまる物を全部並べる（件数も出す）。表示中の階の分を先に、そのあとは階の順
//  - 上下の矢印キー（候補が開いているときは Tab・Shift+Tab でも）で候補を移り、Enter でその場所へ移る
//    （フォーカスは地図へ。何も選んでいないときの Enter は 1 つ目）。Esc で一覧を閉じて入力欄に残る
//  - 同じ名前のエレベーターなどは、混雑を試す表と同じ番号（「エレベーター 2」）と階で見分ける
//  - 一覧は画面の中に収まるよう、入力欄の右端にそろえて出す（狭い画面でもはみ出さない）
// ひらがなで打っても見つかる（「だんしといれ」で「男子トイレ」。照らし合わせ方は utils/searchText.ts）

type Hit = {
  id: string;
  name: string;
  floor: string;
  color: string;
};

export function MapSearch({
  doc,
  inputRef,
  floorName,
  nameOf,
  onFocusObject,
}: {
  doc: GuideMapDoc;
  /** ⌘F でここの入力欄にフォーカスを移す（入力欄を包む要素） */
  inputRef: React.RefObject<HTMLDivElement | null>;
  floorName: (id: string) => string;
  /** 候補に出す名前（階段・エレベーターは「エレベーター 2」のような番号付き） */
  nameOf: (id: string) => string;
  onFocusObject: (id: string) => void;
}) {
  const { t } = useI18n();
  // ⌘ は Mac 以外では Ctrl と見せる
  const key = useShortcutLabel();
  const [query, setQuery] = React.useState("");
  // 選んだ候補（選ぶと一覧が閉じる。閉じたあとで外し、入力欄を探した言葉に戻す）
  const [picked, setPicked] = React.useState<string | null>(null);
  const q = query.trim();
  const order = new Map(doc.floors.map((f, i) => [f.id, i]));
  const hits: Hit[] = q
    ? doc.objects
        .filter((o) => matchesSearch(o.title ?? "", q))
        .sort(
          (a, b) =>
            Number(b.floor === doc.activeFloorId) -
              Number(a.floor === doc.activeFloorId) ||
            (order.get(a.floor) ?? 0) - (order.get(b.floor) ?? 0) ||
            ("y" in a && "y" in b ? a.y - b.y || a.x - b.x : 0),
        )
        .map((o) => ({
          id: o.id,
          name: isConnector(o) ? nameOf(o.id) : (o.title ?? ""),
          floor: floorName(o.floor),
          color: paletteOf(shownColorOf(o)).stroke,
        }))
    : [];
  const go = (id: string) => {
    onFocusObject(id);
    // 候補を選ぶと一覧は閉じ、入力欄は候補の名前に変わる。そのあとで選択を外し、探した言葉に戻す（続けて別の候補を探せるように）。
    // 選んだ場所を見られるよう、フォーカスは地図へ移す（入力欄にフォーカスがあるまま言葉を戻すと、一覧が開き直してしまう）
    const kept = query;
    setPicked(id);
    window.setTimeout(() => {
      inputRef.current
        ?.closest("main")
        ?.querySelector<HTMLElement>('[role="tabpanel"]')
        ?.focus();
      setPicked(null);
      setQuery(kept);
    }, 0);
  };
  return (
    // 候補が開いているときの Tab を、入力欄より先に受け取って候補の移動にする（キーの操作そのものは ComboBox が受け持つ）
    <div
      ref={inputRef}
      className="relative ml-auto shrink-0"
      data-keep-selection
      onKeyDownCapture={(e) => {
        // 候補が開いているときは、Tab・Shift+Tab でも候補を移る（↓・↑ と同じ）。閉じているときの Tab は、いつもどおり次の部品へ
        if (e.key !== "Tab" || e.altKey || e.ctrlKey || e.metaKey) return;
        const input = e.target;
        if (
          !(input instanceof HTMLInputElement) ||
          input.getAttribute("aria-expanded") !== "true" ||
          hits.length === 0
        )
          return;
        e.preventDefault();
        e.stopPropagation();
        input.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: e.shiftKey ? "ArrowUp" : "ArrowDown",
            bubbles: true,
            cancelable: true,
          }),
        );
      }}
    >
      <Hint text={key(t("名前で探す（⌘F）"))}>
        <Combobox
          aria-label={t("名前で探す")}
          inputValue={query}
          onInputChange={setQuery}
          items={hits}
          selectedKey={picked}
          onSelectionChange={(key) => {
            if (key != null) go(String(key));
          }}
          menuTrigger="input"
          allowsCustomValue
          allowsEmptyCollection
        >
          <ComboboxInput
            placeholder={t("名前で探す")}
            showTrigger={false}
            onKeyDown={(e) => {
              // 候補を選ばずに Enter を押したら、1 つ目へ移る（日本語の変換を確定する Enter は除く）
              if (
                e.key === "Enter" &&
                !e.nativeEvent.isComposing &&
                !e.currentTarget.getAttribute("aria-activedescendant") &&
                hits[0]
              )
                go(hits[0].id);
            }}
            // 狭い画面では虫眼鏡だけにたたみ、入力するときに広げる（地図の上の帯を 2 段にしない）
            className="h-8 w-8 bg-card text-xs transition-[width] focus-within:w-36 min-[1280px]:w-36 min-[1500px]:w-52 min-[1500px]:focus-within:w-52"
          >
            <InputGroupAddon align="inline-start">
              <Search className="size-3.5 text-muted-foreground" />
            </InputGroupAddon>
          </ComboboxInput>
          <ComboboxContent
            placement="bottom end"
            className="w-80 max-w-[calc(100vw-1rem)]"
          >
            {q && (
              <p className="px-3 pt-2 pb-0.5 text-[11px] text-muted-foreground">
                {t("{n}件", { n: hits.length })}
              </p>
            )}
            <ComboboxList<Hit>
              items={hits}
              renderEmptyState={() => (
                <p className="px-2 py-2 text-xs text-muted-foreground">
                  {t("見つかりませんでした")}
                </p>
              )}
            >
              {(hit) => (
                <ComboboxItem
                  id={hit.id}
                  textValue={`${hit.name} ${hit.floor}`}
                  className="gap-2 pr-2 text-xs"
                >
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-sm"
                    style={{ background: hit.color }}
                  />
                  <span className="min-w-0 flex-1 truncate">{hit.name}</span>
                  <span className="shrink-0 font-mono text-muted-foreground">
                    {hit.floor}
                  </span>
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      </Hint>
    </div>
  );
}
