"use client";

import { Search } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TextField } from "@/components/ui/textfield";
import { useI18n } from "../../i18n/i18n";
import type { GuideMapDoc } from "../../type";
import { paletteOf, shownColorOf } from "../../utils/guideMapDoc";
import { Hint } from "../parts/Hint";

// 名前で探す（⌘F）。入力すると当てはまる物を下に並べ、押す（Enter は 1 つ目）とその場所へ移る。
// 全角・半角、大文字・小文字の違いは気にせず探す（「５０５」も「505」で見つかる）
// （tolo-web の部品に ComboBox が入ったら、そちらに置き換える）
const norm = (v: string) => v.normalize("NFKC").toLowerCase();

export function MapSearch({
  doc,
  inputRef,
  floorName,
  onFocusObject,
}: {
  doc: GuideMapDoc;
  /** ⌘F でここの入力欄にフォーカスを移す（入力欄を包む要素） */
  inputRef: React.RefObject<HTMLDivElement | null>;
  floorName: (id: string) => string;
  onFocusObject: (id: string) => void;
}) {
  const { t } = useI18n();
  const [query, setQuery] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const blurTimer = React.useRef(0);
  const q = norm(query.trim());
  const hits = q
    ? doc.objects
        .filter((o) => norm(o.title ?? "").includes(q))
        // 階段などは全部の階に同じものがあるので、表示中の階の分を先に
        .sort(
          (a, b) =>
            Number(b.floor === doc.activeFloorId) -
            Number(a.floor === doc.activeFloorId),
        )
        .slice(0, 12)
    : [];
  const go = (id: string) => {
    onFocusObject(id);
    setOpen(false);
  };
  return (
    <div className="relative ml-auto shrink-0" data-keep-selection>
      <Search className="pointer-events-none absolute top-1/2 left-2.5 z-10 size-3.5 -translate-y-1/2 text-muted-foreground" />
      <Hint text={t("名前で探す（⌘F）")}>
        <TextField
          type="search"
          value={query}
          onChange={(v) => {
            setQuery(v);
            setOpen(true);
          }}
          onFocus={() => {
            window.clearTimeout(blurTimer.current);
            setOpen(true);
          }}
          onBlur={() => {
            blurTimer.current = window.setTimeout(() => setOpen(false), 150);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && hits[0]) go(hits[0].id);
            else if (e.key === "Escape") {
              setQuery("");
              (e.target as HTMLInputElement).blur();
            } else e.continuePropagation();
          }}
          aria-label={t("名前で探す")}
          ref={inputRef}
        >
          <Input
            placeholder={t("名前で探す")}
            className="h-8 w-8 bg-card py-0 pr-2 pl-8 text-xs transition-[width] focus:w-36 min-[1280px]:w-36 min-[1500px]:w-52 min-[1500px]:focus:w-52"
          />
        </TextField>
      </Hint>
      {open && q && (
        <div className="studio-fade absolute right-0 z-50 mt-1 max-h-80 w-72 overflow-auto rounded-md border bg-card p-1 text-xs">
          {hits.length === 0 ? (
            <p className="px-2 py-2 text-muted-foreground">
              {t("見つかりませんでした")}
            </p>
          ) : (
            hits.map((o) => (
              <Button
                key={o.id}
                variant="ghost"
                // 押しても入力欄からフォーカスを外さない（外すと一覧が閉じる）
                preventFocusOnPress
                onPress={() => go(o.id)}
                className="h-auto w-full justify-start gap-2 rounded px-2 py-1.5 text-left text-xs font-normal"
              >
                <span
                  className="size-2 shrink-0 rounded-sm"
                  style={{ background: paletteOf(shownColorOf(o)).fill }}
                />
                <span className="min-w-0 flex-1 truncate">{o.title}</span>
                <span className="shrink-0 font-mono text-muted-foreground">
                  {floorName(o.floor)}
                </span>
              </Button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
