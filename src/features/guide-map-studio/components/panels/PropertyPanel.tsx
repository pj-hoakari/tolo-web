"use client";

// 右の設定：選んでいる物の設定（名前・大きさ・色・説明・固定・形・階段・エレベーター）

import { ChevronRight, Copy, Lock, LockOpen, Trash2 } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TextField } from "@/components/ui/textfield";
import { Toggle } from "@/components/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { useI18n } from "../../i18n/i18n";
import type {
  ConnectorDirection,
  ConnectorObject,
  ConnectorType,
  CrowdState,
  Floor,
  MapObject,
  PlaceObject,
  TextObject,
} from "../../type";
import { GRID_SNAP } from "../../utils/editing";
import {
  AREA_PALETTE_KEYS,
  bboxOf,
  CONNECTOR_TYPES,
  DEFAULT_AREA_COLOR,
  hasInfo,
  isConnector,
  MARKER_SIZE_MAX,
  MARKER_SIZE_MIN,
  markBoxOf,
  PALETTE_GROUPS,
  shownColorOf,
} from "../../utils/guideMapDoc";
import { ColorSwatch } from "../parts/ColorSwatch";
import { ExcludeToggle } from "../parts/ExcludeToggle";
import { ScaleSlider } from "../parts/ScaleSlider";
import { SizeSlider } from "../parts/SizeSlider";
import { ConnectorIcon, hasMarkScale } from "../parts/StudioIcons";

// 階移動ポイントの設定（種類・つながる階・エスカレーターの向き）。同じ link の全フロア分にまとめて効く。
// 部屋などと同じ並びになるよう、右の設定では「位置」のすぐ下（部屋の「案内から外す」の所）に出す
export function ConnectorPanel({
  connector,
  floors,
  linkedFloorIds,
  onType,
  onDirection,
  onToggleFloor,
}: {
  connector: ConnectorObject;
  floors: Floor[];
  linkedFloorIds: string[];
  onType: (t: ConnectorType) => void;
  onDirection: (d: ConnectorDirection) => void;
  onToggleFloor: (floorId: string, on: boolean) => void;
}) {
  const { t, connectorName } = useI18n();
  const dir = connector.direction ?? "both";
  return (
    <div className="space-y-3 text-xs">
      <div>
        <span className="font-medium">{t("種類")}</span>
        <ToggleGroup
          aria-label={t("種類")}
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[connector.connector]}
          onSelectionChange={(keys) => {
            const k = [...keys][0];
            if (k && k !== connector.connector) onType(k as ConnectorType);
          }}
          className="mt-1 flex-wrap justify-start gap-1"
        >
          {CONNECTOR_TYPES.map((ct) => (
            <ToggleGroupItem
              key={ct}
              id={ct}
              variant="outline"
              className="selected:bg-accent selected:text-primary h-auto gap-1 px-2 py-1 text-xs font-normal whitespace-nowrap"
            >
              <ConnectorIcon type={ct} className="size-3.5" />
              {connectorName(ct)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      <div>
        <span className="font-medium">{t("つながる階")}</span>
        {floors.length < 2 ? (
          <p className="mt-1 text-muted-foreground">
            {t("フロアタブの「＋」で階を増やすと選べます。")}
          </p>
        ) : (
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
            {floors.map((f) => (
              <CheckboxField
                key={f.id}
                isSelected={linkedFloorIds.includes(f.id)}
                isDisabled={f.id === connector.floor}
                onChange={(on) => onToggleFloor(f.id, on)}
                className="gap-x-1"
                labelClassName="text-xs font-normal"
              >
                {f.name}
              </CheckboxField>
            ))}
          </div>
        )}
        {floors.length >= 2 && linkedFloorIds.length < 2 && (
          <p className="mt-1 text-primary">
            {t("まだ別の階とつながっていません。")}
          </p>
        )}
        <p className="mt-1 text-muted-foreground">
          {t(
            "チェックした階にも同じ位置に置かれます。位置がずれる場合は、その階で動かしてください。",
          )}
        </p>
      </div>
      {connector.connector === "escalator" && (
        <div>
          <span className="font-medium">{t("向き")}</span>
          <ToggleGroup
            aria-label={t("向き")}
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[dir]}
            onSelectionChange={(keys) => {
              const d = [...keys][0];
              if (d && d !== dir) onDirection(d as ConnectorDirection);
            }}
            className="mt-1 justify-start gap-1"
          >
            {(["both", "up", "down"] as const).map((d) => (
              <ToggleGroupItem
                key={d}
                id={d}
                variant="outline"
                className="selected:bg-accent selected:text-primary h-auto gap-1 px-2 py-1 text-xs font-normal whitespace-nowrap"
              >
                {d === "both"
                  ? t("上り・下り")
                  : d === "up"
                    ? t("上りのみ")
                    : t("下りのみ")}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <p className="mt-1 text-muted-foreground">
            {t("上り＝フロアタブで右側の階へ進む向きです。")}
          </p>
        </div>
      )}
    </div>
  );
}

// ピン型の階段・エレベーターのマークの大きさ（幅・高さ）。部屋の「大きさ」と同じ所に出す
export function ConnectorMarkSize({
  connector,
  onMarkSize,
}: {
  connector: ConnectorObject;
  onMarkSize: (size: { markW?: number; markH?: number }) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="space-y-2.5 text-xs">
      <span className="font-medium">
        {t("マークの大きさ（全部の階に反映・角のハンドルでも変更可）")}
      </span>
      {(["markW", "markH"] as const).map((k) => (
        <SizeSlider
          key={k}
          label={k === "markW" ? t("幅") : t("高さ")}
          value={markBoxOf(connector)[k === "markW" ? "w" : "h"]}
          min={MARKER_SIZE_MIN}
          max={MARKER_SIZE_MAX}
          onChange={(v) => onMarkSize({ [k]: v })}
        />
      ))}
    </div>
  );
}

// part＝"basic"（名前・色・説明など、まず決めること）／"advanced"（固定・形。くわしい設定の中）
// グラフ（混雑の情報）との結び付けは、上の「つなぎ」でまとめて行う
type PropertyPanelProps = {
  part: "basic" | "advanced";
  object: MapObject;
  onLock: (on: boolean) => void;
  onChange: (patch: Partial<MapObject>) => void;
  /** 大きさ（幅・高さ）を変える。部屋・区画は真ん中ではなく左上を固定、範囲は形ごと伸び縮みする */
  onResize?: (size: { w?: number; h?: number }) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onPreview: () => void;
  /** 位置（座標）の欄。名前のすぐ下（範囲は用途の下）に出す */
  position?: React.ReactNode;
  /** 階段・エレベーターの設定（種類・つながる階・向き）。位置のすぐ下に出す */
  connector?: React.ReactNode;
  /** ピン型の階段・エレベーターのマークの大きさ。部屋の「大きさ」と同じ所に出す */
  markSize?: React.ReactNode;
};

export function PropertyPanel({
  part,
  object,
  onLock,
  onChange,
  onResize,
  onDelete,
  onDuplicate,
  onPreview,
  position,
  connector,
  markSize,
}: PropertyPanelProps) {
  const { t } = useI18n();
  const info = object.kind !== "text" && hasInfo(object);
  // 種類の色（トイレ・飲食など）を開いている物。選び直したら閉じる。いま種類の色の物は、初めから開いておく
  const [kindsOpenFor, setKindsOpenFor] = React.useState<string | null>(null);
  const kindsOpen =
    kindsOpenFor === object.id ||
    !(PALETTE_GROUPS[0].keys as readonly string[]).includes(
      shownColorOf(object),
    );
  if (part === "advanced")
    return (
      <div className="space-y-2.5 text-xs">
        <Toggle
          variant="outline"
          isSelected={Boolean(object.locked)}
          onChange={onLock}
          className="selected:border-primary selected:bg-accent selected:text-primary h-auto w-full justify-start gap-1.5 px-2 py-1.5 text-xs font-normal"
        >
          {object.locked ? (
            <Lock className="size-3.5" />
          ) : (
            <LockOpen className="size-3.5" />
          )}
          {object.locked
            ? t("固定中（押すと外す）")
            : t("固定する（動かないようにする）")}
        </Toggle>
        {object.kind === "place" && !isConnector(object) && (
          <div>
            <span className="text-muted-foreground">{t("形")}</span>
            <ToggleGroup
              aria-label={t("形")}
              selectionMode="single"
              disallowEmptySelection
              selectedKeys={[(object as PlaceObject).shape]}
              onSelectionChange={(keys) => {
                const shape = [...keys][0];
                if (shape && shape !== (object as PlaceObject).shape)
                  onChange({ shape } as Partial<MapObject>);
              }}
              className="mt-1 justify-start gap-1"
            >
              {(["pin", "rect", "circle"] as const).map((s) => (
                <ToggleGroupItem
                  key={s}
                  id={s}
                  variant="outline"
                  className="selected:bg-accent selected:text-primary h-auto gap-1 px-2 py-1 text-xs font-normal whitespace-nowrap"
                >
                  {s === "pin"
                    ? t("目印")
                    : s === "rect"
                      ? t("四角い区画")
                      : t("丸い区画")}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {(object as PlaceObject).shape !== "pin" && (
              <CheckboxField
                isSelected={Boolean((object as PlaceObject).pin)}
                onChange={(pin) => onChange({ pin } as Partial<MapObject>)}
                className="mt-2 gap-x-1"
                labelClassName="text-xs font-normal text-muted-foreground"
              >
                {t("真ん中に目印（ピン）を表示")}
              </CheckboxField>
            )}
          </div>
        )}
      </div>
    );
  // 範囲の用途。建物の外枠（壁として描く）か、区域（屋外・広場・待機列など。選んだ色で塗る）か。
  // tolo-web へは色の項目で伝える（建物の外枠は色キー building）
  const isBuildingArea = object.kind === "area" && object.color === "building";
  return (
    <div className="space-y-3 text-xs">
      {object.kind === "area" && (
        <div>
          <span className="font-medium">{t("用途")}</span>
          <ToggleGroup
            aria-label={t("用途")}
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[isBuildingArea ? "building" : "zone"]}
            onSelectionChange={(keys) => {
              const next = [...keys][0];
              if (next === "building" && !isBuildingArea)
                onChange({ color: "building" });
              if (next === "zone" && isBuildingArea)
                onChange({ color: DEFAULT_AREA_COLOR });
            }}
            className="mt-1 w-full gap-1 rounded-md bg-muted p-1"
          >
            <ToggleGroupItem
              id="building"
              className="selected:bg-background selected:text-foreground selected:shadow-sm h-auto flex-1 rounded-sm px-2 py-1 text-xs font-medium"
            >
              {t("建物（外枠）")}
            </ToggleGroupItem>
            <ToggleGroupItem
              id="zone"
              className="selected:bg-background selected:text-foreground selected:shadow-sm h-auto flex-1 rounded-sm px-2 py-1 text-xs font-medium"
            >
              {t("区域")}
            </ToggleGroupItem>
          </ToggleGroup>
          <p className="mt-1 leading-relaxed text-muted-foreground">
            {isBuildingArea
              ? t(
                  "建物の外枠は、中を通路の床の色で塗り、縁を壁として太く描きます（色は選べません）。",
                )
              : t(
                  "区域は、芝生広場・待機列・屋外の会場など。選んだ色の線と薄い塗りで描きます。",
                )}
          </p>
        </div>
      )}
      {/* 範囲は名前を持たないので、位置は用途のすぐ下に出す */}
      {object.kind === "area" && position}
      {/* 名前と、名前の大きさ。範囲には名前を付けない（地図にも出さない） */}
      {object.kind !== "area" && (
        <>
          {/* Esc で入力を終えて選択を外す（画面のキー操作が受け取る）ので、ここではキーを止めない */}
          <TextField
            value={object.title ?? ""}
            onChange={(title) => onChange({ title })}
            className="block"
          >
            <Label className="text-xs">
              {object.kind === "text" ? t("文字") : t("名前")}
            </Label>
            <Input
              className={cn(
                "mt-1 h-9 bg-transparent px-2.5",
                !object.title?.trim() &&
                  object.kind !== "text" &&
                  "border-primary",
              )}
              placeholder={
                object.kind === "text"
                  ? t("表示する文字")
                  : t("例：受付・101教室・売店")
              }
            />
            {!object.title?.trim() &&
              object.kind === "place" &&
              !isConnector(object) && (
                <span className="mt-1 block text-primary">
                  {t(
                    "名前を入れると、地図に表示され、お客さんが目的地に選べます",
                  )}
                </span>
              )}
          </TextField>
          {/* 位置（座標）→ 案内から外す（階段・エレベーターは種類・つながる階・向き）→ 名前の大きさ の順に並べる */}
          {position}
          {connector}
          {/* 案内から外す：使っていない教室・テナント募集中など。地図には出すが、お客さんの目的地には出さない（階段・エレベーターは目的地ではないので出さない） */}
          {object.kind === "place" && !isConnector(object) && (
            <ExcludeToggle
              excluded={Boolean(object.closed)}
              onChange={(closed) =>
                onChange({ closed: closed || undefined } as Partial<MapObject>)
              }
            />
          )}
          {/* 名前（文字）の大きさ。部屋などは、部屋の大きさに合わせた大きさ（100%）からの倍率。文字は文字サイズそのもの */}
          {object.kind === "text" ? (
            <SizeSlider
              label={t("文字サイズ")}
              value={(object as TextObject).size}
              min={8}
              max={72}
              onChange={(size) => onChange({ size } as Partial<MapObject>)}
            />
          ) : (
            <ScaleSlider
              label={t("名前の大きさ")}
              value={object.labelScale}
              max={200}
              snaps={[100, 150]}
              defaultLabel={t("自動（100%）")}
              onChange={(labelScale) => onChange({ labelScale })}
            />
          )}
        </>
      )}
      {/* マークの大きさ：目印（ピン）・部屋の中の目印・トイレなどの印・四角／丸の階段やエレベーターの印。
          ピンの階段・エレベーターは、上の「マークの大きさ」で幅と高さを変える */}
      {hasMarkScale(object) && (
        <ScaleSlider
          label={t("マークの大きさ")}
          value={object.markScale}
          max={250}
          snaps={[100, 150, 200]}
          defaultLabel={t("ふつう（100%）")}
          onChange={(markScale) => onChange({ markScale })}
        />
      )}
      {markSize}
      {/* 大きさ：部屋・区画（四角・丸）と範囲。角のハンドルでも変えられる */}
      {(() => {
        const size =
          object.kind === "place" && object.shape !== "pin"
            ? { w: object.w, h: object.h }
            : object.kind === "area"
              ? bboxOf(object.points)
              : null;
        if (!size || !onResize) return null;
        return (
          <div className="space-y-2.5">
            <span className="font-medium">{t("大きさ")}</span>
            {(["w", "h"] as const).map((k) => (
              <SizeSlider
                key={k}
                label={k === "w" ? t("幅") : t("高さ")}
                value={Math.round(size[k])}
                min={GRID_SNAP}
                max={Math.max(1500, Math.round(size[k]))}
                typedMax={5000}
                disabled={object.locked}
                onChange={(v) => onResize({ [k]: v })}
              />
            ))}
          </div>
        );
      })()}
      {/* 範囲（区域）の色：部屋・目印と見分けられるよう、範囲だけの色から選ぶ */}
      {object.kind === "area" && !isBuildingArea && (
        <div>
          <span className="font-medium">{t("範囲の色")}</span>
          <div className="mt-1 flex flex-wrap gap-1">
            {AREA_PALETTE_KEYS.map((k) => (
              <ColorSwatch
                key={k}
                k={k}
                selected={shownColorOf(object) === k}
                onPick={() => onChange({ color: k })}
                className="size-6"
              />
            ))}
          </div>
          <p className="mt-1 leading-relaxed text-muted-foreground">
            {t(
              "部屋・目印の色とは別の、範囲だけの色です。中の部屋や目印と見分けやすくなります。",
            )}
          </p>
        </div>
      )}
      {/* 色：初めは「基本の色」だけ。トイレ・飲食などの種類の色は「種類を選ぶ」で開く（いま種類の色なら開いておく） */}
      {object.kind !== "area" && (
        <>
          <div>
            <span className="font-medium">{t("色")}</span>
            <div className="mt-1 space-y-1.5">
              {(kindsOpen ? PALETTE_GROUPS : PALETTE_GROUPS.slice(0, 1)).map(
                (group) => (
                  <div key={group.label}>
                    <span className="mb-0.5 block text-muted-foreground">
                      {t(group.label)}
                    </span>
                    {/* 見出しごとに 1 行に並べる（折り返さない） */}
                    <div className="flex flex-nowrap gap-1">
                      {group.keys.map((k) => (
                        <ColorSwatch
                          key={k}
                          k={k}
                          selected={shownColorOf(object) === k}
                          onPick={() => onChange({ color: k })}
                          className="size-6"
                        />
                      ))}
                    </div>
                  </div>
                ),
              )}
            </div>
            {!kindsOpen && (
              <Button
                variant="link"
                onPress={() => setKindsOpenFor(object.id)}
                className="mt-1.5 h-auto gap-0.5 p-0 text-xs"
              >
                <ChevronRight className="size-3.5" />
                {t("種類を選ぶ（トイレ・飲食など）")}
              </Button>
            )}
          </div>
          {kindsOpen && (
            <p className="leading-relaxed text-muted-foreground">
              {t(
                "普通の部屋は「基本の色」から選びます。トイレなどの種類を選ぶと、tolo-web と同じ色とマークで表示されます",
              )}
            </p>
          )}
        </>
      )}
      {object.kind === "area" && (
        <CheckboxField
          isSelected={Boolean(object.closed)}
          onChange={(closed) => onChange({ closed } as Partial<MapObject>)}
          className="gap-x-1.5"
          labelClassName="text-xs font-normal"
        >
          {t("通行止め（ここは避けて案内）")}
        </CheckboxField>
      )}
      {object.kind !== "text" && (
        <>
          <TextField
            value={object.description ?? ""}
            onChange={(description) => onChange({ description })}
            className="block"
          >
            <Label className="text-xs">
              {t("説明")}
              <span className="ml-1 font-normal text-muted-foreground">
                {t("（任意・タップで表示）")}
              </span>
            </Label>
            <Textarea
              rows={3}
              className="mt-1 min-h-0 resize-y bg-transparent px-2 py-1"
              placeholder={t("書くとタップで情報カードに表示されます")}
            />
          </TextField>
          {info && (
            <Button
              variant="outline"
              size="sm"
              onPress={onPreview}
              className="h-auto w-full px-2 py-1 text-xs font-normal"
            >
              {t("情報カードを表示してみる")}
            </Button>
          )}
        </>
      )}
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="sm"
          onPress={onDuplicate}
          className="h-auto gap-1 px-2 py-1 text-xs font-normal"
        >
          <Copy className="size-3.5" />
          {t("複製")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onPress={onDelete}
          isDisabled={object.locked}
          className="h-auto gap-1 px-2 py-1 text-xs font-normal text-muted-foreground hover:text-foreground disabled:opacity-40"
        >
          <Trash2 className="size-3.5" />
          {t("削除")}
        </Button>
      </div>
    </div>
  );
}

// --- 混雑の色（誘導の「混雑を試す」で使う。お客さんの画面の凡例と同じ段階：中・高・危険） ---
export const crowdColor = (st: CrowdState) =>
  st.danger ? "#c2410c" : st.level === "high" ? "#e0663f" : "#e2a53a";

export const PREVIEW_CROWD_CHOICES: {
  value: string;
  label: string;
  state?: CrowdState;
}[] = [
  { value: "", label: "なし" },
  { value: "mid", label: "混雑：中", state: { level: "mid", danger: false } },
  { value: "high", label: "混雑：高", state: { level: "high", danger: false } },
  { value: "danger", label: "危険", state: { level: "high", danger: true } },
];
