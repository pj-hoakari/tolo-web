"use client";

// 場所の一覧表：部屋・目印などを表で見て、名前や色を直す。「表示」でその場所へ移る

import { Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { Input } from "@/components/ui/input";
import { TextField } from "@/components/ui/textfield";
import { useI18n } from "../../i18n/i18n";
import type { GuideMapDoc, MapObject } from "../../type";
import {
  isConnector,
  PALETTE_KEYS,
  shownColorOf,
} from "../../utils/guideMapDoc";
import { ColorSwatch } from "../parts/ColorSwatch";
import { StudioSelect } from "../parts/StudioSelect";
import { Modal, ModalTitle } from "./Modal";

/** 一覧の絞り込み（floor＝階。空はすべての階） */
export type PlacesFilter = { floor: string; query: string; unnamed: boolean };

type PlacesListDialogProps = {
  doc: GuideMapDoc;
  floorName: (id: string) => string;
  filter: PlacesFilter;
  onFilter: (next: PlacesFilter) => void;
  onChange: (id: string, patch: Partial<MapObject>) => void;
  onShow: (id: string) => void;
  onClose: () => void;
};

export function PlacesListDialog({
  doc,
  floorName,
  filter,
  onFilter,
  onChange,
  onShow,
  onClose,
}: PlacesListDialogProps) {
  const { t, connectorName } = useI18n();
  const q = filter.query.trim().normalize("NFKC").toLowerCase();
  const order = new Map(doc.floors.map((f, i) => [f.id, i]));
  const rows = doc.objects
    // 線と範囲は名前を持たないので並べない
    .filter((o) => o.kind !== "route" && o.kind !== "area")
    .filter((o) => !filter.floor || o.floor === filter.floor)
    .filter((o) => !filter.unnamed || !o.title?.trim())
    .filter(
      (o) => !q || (o.title ?? "").normalize("NFKC").toLowerCase().includes(q),
    )
    .sort((a, b) => (order.get(a.floor) ?? 0) - (order.get(b.floor) ?? 0));
  const kindOf = (o: MapObject) =>
    isConnector(o)
      ? connectorName(o.connector)
      : o.kind === "place"
        ? o.shape === "pin"
          ? t("目印（ピン）")
          : o.shape === "circle"
            ? t("丸い区画")
            : t("部屋・区画")
        : o.kind === "area"
          ? t("範囲")
          : t("文字");
  return (
    <Modal
      width="4xl"
      className="flex h-[calc(85vh-2.5rem)] flex-col"
      onClose={onClose}
    >
      <div className="flex items-center gap-2">
        <ModalTitle>
          <Table2 className="size-4" />
          {t("場所の一覧")}
        </ModalTitle>
        <span className="text-xs text-muted-foreground">
          {t("名前・色はここで直せます。「表示」でその場所へ移動します。")}
        </span>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <StudioSelect
          label={t("階で絞り込む")}
          value={filter.floor}
          onChange={(floor) => onFilter({ ...filter, floor })}
          choices={[
            { id: "", label: t("すべての階") },
            ...doc.floors.map((f) => ({ id: f.id, label: f.name })),
          ]}
          className="w-36"
        />
        <TextField
          type="search"
          value={filter.query}
          onChange={(query) => onFilter({ ...filter, query })}
          aria-label={t("名前で絞り込む")}
          className="w-48"
        >
          <Input
            placeholder={t("名前で絞り込む")}
            className="h-8 bg-transparent px-2 text-xs"
          />
        </TextField>
        <CheckboxField
          isSelected={filter.unnamed}
          onChange={(unnamed) => onFilter({ ...filter, unnamed })}
          className="gap-x-1"
          labelClassName="text-xs font-normal"
        >
          {t("名前がないものだけ")}
        </CheckboxField>
        <span className="ml-auto font-mono text-muted-foreground">
          {t("{n}件", { n: rows.length })}
        </span>
      </div>
      <div className="studio-thin-scroll mt-3 min-h-0 flex-1 overflow-auto rounded-md border">
        <table className="w-full border-collapse text-xs">
          <thead className="sticky top-0 z-10 bg-card text-left text-muted-foreground">
            <tr className="border-b">
              <th className="w-20 px-3 py-2 font-normal">{t("階")}</th>
              <th className="w-24 px-3 py-2 font-normal">{t("種類")}</th>
              <th className="px-3 py-2 font-normal">{t("名前")}</th>
              <th className="w-52 px-3 py-2 font-normal">{t("色")}</th>
              <th className="w-20 px-3 py-2 font-normal" />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={5}
                  className="px-3 py-6 text-center text-muted-foreground"
                >
                  {t("当てはまる場所がありません")}
                </td>
              </tr>
            )}
            {rows.map((o) => (
              <tr
                key={o.id}
                className="border-b last:border-b-0 hover:bg-accent/40"
              >
                <td className="px-3 py-1.5 font-mono">{floorName(o.floor)}</td>
                <td className="px-3 py-1.5 text-muted-foreground">
                  {kindOf(o)}
                </td>
                <td className="px-2 py-1">
                  <TextField
                    value={o.title ?? ""}
                    onChange={(title) => onChange(o.id, { title })}
                    aria-label={t("名前")}
                  >
                    <Input
                      placeholder={t("（無題）")}
                      className="h-7 rounded border-transparent bg-transparent px-1.5 hover:border-[var(--studio-divider)] focus:border-[var(--studio-divider)]"
                    />
                  </TextField>
                </td>
                <td className="px-3 py-1.5">
                  <div className="flex gap-1">
                    {PALETTE_KEYS.map((k) => (
                      <ColorSwatch
                        key={k}
                        k={k}
                        selected={shownColorOf(o) === k}
                        onPick={() => onChange(o.id, { color: k })}
                        className="size-4 rounded"
                      />
                    ))}
                  </div>
                </td>
                <td className="px-2 py-1 text-right">
                  <Button
                    variant="outline"
                    size="sm"
                    onPress={() => onShow(o.id)}
                    className="h-7 px-2 text-xs font-normal"
                  >
                    {t("表示")}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex justify-end">
        <Button
          variant="outline"
          size="sm"
          onPress={onClose}
          className="h-8 px-3 text-xs font-normal"
        >
          {t("閉じる")}
        </Button>
      </div>
    </Modal>
  );
}
