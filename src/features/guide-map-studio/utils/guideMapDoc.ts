// 案内マップ・スタジオで編集する地図の処理（パレット・正規化・階段などの判定・見本）。地図の形（型）は type.ts

import {
  centroidOf,
  DEFAULT_FLOOR_H,
  DEFAULT_FLOOR_W,
  MARKER_SIZE_DEFAULT,
} from "@/features/guest/info/guideMapLayout";
import {
  AREA_COLORS,
  areaPalette,
  BUILDING_KIND,
  buildingAreasOf,
  currentAreaColor,
  isAreaColor,
  type MapPalette,
  PLACE_KINDS,
  placeCategory,
  placePalette,
} from "@/features/guest/info/guideMapStyle";
import type {
  AreaObject,
  ConnectorObject,
  ConnectorType,
  Floor,
  GuideMapDoc,
  MapObject,
  PaletteKey,
  PlaceKind,
  PlaceObject,
  Pt,
} from "../type";

// 図形の計算は tolo-web と同じものを使う
export {
  bboxOf,
  centroidOf,
  distToSegment,
  pointInPolygon,
  toPointsAttr,
} from "@/features/guest/info/guideMapLayout";

// 名前が既定のままかを見分けるための、日本語の呼び名（画面に出す呼び名は useI18n の connectorName）
export const CONNECTOR_LABEL: Record<ConnectorType, string> = {
  stairs: "階段",
  escalator: "エスカレーター",
  elevator: "エレベーター",
};
export const CONNECTOR_TYPES = Object.keys(CONNECTOR_LABEL) as ConnectorType[];

export const MARKER_SIZE_MIN = 16;
export const MARKER_SIZE_MAX = 400;
/** ピン型の階移動マークの大きさ（中心が x,y の矩形） */
export const markBoxOf = (o: PlaceObject) => ({
  w: o.markW ?? MARKER_SIZE_DEFAULT,
  h: o.markH ?? MARKER_SIZE_DEFAULT,
});
export const isConnector = (o: MapObject): o is ConnectorObject =>
  o.kind === "place" && Boolean(o.connector && o.link);
/**
 * 誘導グラフ（tolo-web のグラフ）のポイントに結び付けておくべき物か。
 * 地図は全部（部屋・範囲・文字など）を持ち、誘導グラフは道のつながり（ルート図）として、混雑や位置を受け取る所だけを持つ。
 * 階段・エレベーター・エスカレーターは階をまたぐ道なので必須。部屋は地図の名前だけで目的地に選べるので、
 * 行列や混雑を測る部屋だけを結び付ければよい（地図からは分からないので任意）
 */
export const needsGraphPoint = (o: MapObject) => isConnector(o);
/** 同じ組（link）の階段・エスカレーター・エレベーターか（各階に置いた分身どうしは同じ link を持つ） */
export const isTwinOf = (o: MapObject, link: string): o is ConnectorObject =>
  isConnector(o) && o.link === link;
/**
 * グループ（並んだエレベーターなどをまとめて設定する。スタジオの中だけ）に入っている階段・エレベーターの link。
 * 2 つ以上の link が入っているときだけグループとして扱い、それ以外は自分の link だけを返す
 */
export const bundleLinksOf = (
  objects: MapObject[],
  c: ConnectorObject,
): string[] => {
  if (!c.bundle) return [c.link];
  const links = [
    ...new Set(
      objects
        .filter((o) => isConnector(o) && o.bundle === c.bundle)
        .map((o) => (o as ConnectorObject).link),
    ),
  ];
  return links.length >= 2 ? links : [c.link];
};
/**
 * 同じ階にある、同じグループの物（自分を含む）。グループでなければ自分だけ。
 * グループは「つなぎ」（グラフのポイントへの結び付け）や名前・色などを 1 つとして扱う。
 * 結び付けは階ごとに持つので、同じ階の分をまとめる
 */
export const bundleMembersOf = (
  objects: MapObject[],
  o: MapObject,
): MapObject[] => {
  if (!isConnector(o)) return [o];
  const links = bundleLinksOf(objects, o);
  if (links.length < 2) return [o];
  return objects.filter(
    (x) => isConnector(x) && links.includes(x.link) && x.floor === o.floor,
  );
};

// 作成ツール・ビューで共有する配色パレット（地図らしく色分けできるよう複数色を用意）。
// 場所の種類（マーク）。色の項目（color）にこの値を書き出し、tolo-web はこれで色とアイコンを決める。
// 種類の項目を新しく足すには Graph Authoring・Guest Service の API の変更が要るので、どちらでもそのまま届く色の項目を使う。
export { PLACE_KINDS };

export const PALETTE: Record<PaletteKey, { label: string }> = {
  room: {
    label: "基本（グレー）",
  },
  "toilet-men": {
    label: "トイレ（男性）",
  },
  "toilet-women": {
    label: "トイレ（女性）",
  },
  toilet: { label: "トイレ（男女）" },
  "toilet-accessible": { label: "多目的トイレ" },
  food: { label: "飲食" },
  shop: {
    label: "売店・物販",
  },
  vending: {
    label: "自販機",
  },
  rest: {
    label: "休憩・ラウンジ",
  },
  nursing: {
    label: "授乳室・ベビー",
  },
  "first-aid": {
    label: "救護・医務室",
  },
  info: {
    label: "受付・案内",
  },
  locker: {
    label: "ロッカー・クローク",
  },
  charging: {
    label: "充電",
  },
  smoking: {
    label: "喫煙所",
  },
  entrance: {
    label: "出入口",
  },
  meeting: {
    label: "集合場所",
  },
  exhibit: {
    label: "展示・催し",
  },
  indigo: {
    label: "インディゴ",
  },
  rose: { label: "ローズ" },
  amber: {
    label: "アンバー",
  },
  emerald: {
    label: "エメラルド",
  },
  sky: { label: "スカイ" },
  violet: {
    label: "バイオレット",
  },
  slate: {
    label: "スレート",
  },
  // 基本の色の藍色。tolo-web は知らない色名を藍色（indigo の色）で描くので、どの種類とも被らない
  navy: {
    label: "基本（藍色）",
  },
  // 範囲（区域）だけの色。地図の生成り色になじむ、くすんだ色。部屋の種類の色とも見分けられる（ゲスト画面は --guest-map-area-*）
  "area-sage": {
    label: "若草（芝生・広場）",
  },
  "area-mist": {
    label: "空色（水辺・屋外）",
  },
  "area-sand": {
    label: "砂色（待機列）",
  },
  "area-brick": {
    label: "れんが（催し・ステージ）",
  },
  "area-mauve": {
    label: "藤色（休憩・ゾーン）",
  },
  "area-stone": {
    label: "石色（そのほかの区域）",
  },
  // エリアの用途「建物の外枠」。tolo-web は壁として描く。色えらびには出さず、エリアの設定で選ぶ
  building: {
    label: "建物の外枠",
  },
};
// 基本の色（種類の無い普通の部屋の色）。tolo-web で描ける色のうち、種類の色と被らないのはグレーと藍色だけ
export const BASE_COLORS = [
  "room",
  "navy",
] as const satisfies readonly PaletteKey[];
/** 色えらび（種類えらび）に並べるキー */
export const PALETTE_KEYS: PaletteKey[] = [
  ...BASE_COLORS,
  ...PLACE_KINDS.filter((k) => k !== "room"),
];
/** 種類えらびの見出しごとのまとまり（トイレは 1 つにまとめる） */
export const PALETTE_GROUPS: { label: string; keys: PaletteKey[] }[] = [
  { label: "基本の色", keys: [...BASE_COLORS] },
  {
    label: "トイレ",
    keys: ["toilet-men", "toilet-women", "toilet", "toilet-accessible"],
  },
  { label: "飲食・買い物", keys: ["food", "shop", "vending"] },
  {
    label: "休憩・サービス",
    keys: [
      "rest",
      "nursing",
      "first-aid",
      "info",
      "locker",
      "charging",
      "smoking",
    ],
  },
  { label: "出入口・集合", keys: ["entrance", "meeting"] },
  { label: "催し", keys: ["exhibit"] },
];
/** 新しく置く場所の既定の種類 */
export const DEFAULT_COLOR: PaletteKey = "room";
/** 範囲（区域）の色えらびに並べる色。部屋・目印の色えらびとは別にする */
export const AREA_PALETTE_KEYS: PaletteKey[] = [...AREA_COLORS];
/** 新しく描いた範囲（区域）の色 */
export const DEFAULT_AREA_COLOR: PaletteKey = "area-stone";
/**
 * 地図の色（塗り・縁・文字やアイコン）。お客さんの画面（ゲストページの案内マップ）と同じ決め方・同じ色の値（globals.css の --guest-map-*）を使う。
 * 色の値はここでは持たない（ゲストページとスタジオで 1 か所にそろえるため）。値は CSS の変数なので、ライト／ダークで自動で切り替わる。
 * 画像・印刷のように CSS の変数が効かない所は、guideMapSvg の resolveMapColors で実際の色に置き換える
 */
export function mapPaletteOf(key: string): MapPalette {
  if (key === BUILDING_KIND || isAreaColor(currentAreaColor(key)))
    return areaPalette(key);
  return placePalette(key, placeCategory(undefined, key));
}

/** 階段・エレベーターの色（ゲストページと同じ。部屋の形の物は soft の面に fill の縁とアイコン、小さな印は fill の面に ink のアイコン） */
export const CONNECTOR_COLORS = {
  fill: "var(--guest-map-connector-fill)",
  ink: "var(--guest-map-connector-ink)",
  soft: "var(--guest-map-connector-soft)",
} as const;
/**
 * 印の形の階段・エレベーターの色（ゲストページと同じ決め方）。小さな印は濃い札（fill の面に ink のアイコン）、
 * 部屋ほどの大きさ（短い辺が 56 より大きい）は淡い下地に縁（soft の面に fill の縁とアイコン）
 */
export function connectorMarkColors(w: number, h: number) {
  const large = Math.min(w, h) > 56;
  return large
    ? {
        fill: CONNECTOR_COLORS.soft,
        edge: CONNECTOR_COLORS.fill,
        icon: CONNECTOR_COLORS.fill,
      }
    : {
        fill: CONNECTOR_COLORS.fill,
        edge: CONNECTOR_COLORS.fill,
        icon: CONNECTOR_COLORS.ink,
      };
}
/** 名前の文字の色（ゲストページの部屋の名前と同じ） */
export const ROOM_INK = "var(--guest-map-room-ink)";

/** 色えらびの見本の見た目（地図と同じ：塗り・縁・マークの色） */
export function swatchStyle(key: string) {
  const pal = mapPaletteOf(key);
  return { background: pal.fill, borderColor: pal.stroke, color: pal.ink };
}

/** 色の名前（色えらびに出す）と、地図の色（mapPaletteOf） */
export function paletteOf(key: string) {
  const k =
    (key as PaletteKey) in PALETTE ? (key as PaletteKey) : DEFAULT_COLOR;
  return { ...PALETTE[k], ...mapPaletteOf(k) };
}

// 標準の色（tolo-web は slate・indigo・空を「標準の部屋」とみなし、場所なら名前から種類を推し量る）
const NEUTRAL_COLORS = new Set(["slate", "indigo", ""]);

/** 場所のマーク（tolo-web と同じ決め方。階段・エレベーターと文字・エリアには付けない） */
export function markOf(o: MapObject): PlaceKind {
  return o.kind === "place" && !isConnector(o)
    ? placeCategory(o.title, o.color)
    : "room";
}

/**
 * 色えらびで選ばれて見える色（tolo-web で描かれる色）。
 * 標準の色の場所は名前から推し量った種類、それ以外の標準の色は「基本（グレー）」にする
 */
export function shownColorOf(o: MapObject): PaletteKey {
  if (!NEUTRAL_COLORS.has(o.color))
    return (o.color as PaletteKey) in PALETTE
      ? (o.color as PaletteKey)
      : DEFAULT_COLOR;
  return markOf(o);
}

export const floorSize = (f: Floor | undefined) => ({
  w: f?.image?.w ?? DEFAULT_FLOOR_W,
  h: f?.image?.h ?? DEFAULT_FLOOR_H,
});

// 複数のマップ（エクセルのシートのようなタブ）をまとめて、このブラウザに保存するキー。イベントごとに分ける
export const studioBookKey = (eventId: string) =>
  `guide-map-studio:book:${eventId}`;

export const genId = (prefix = "o") =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? `${prefix}-${crypto.randomUUID()}`
    : `${prefix}-${Date.now()}-${Math.round(Math.random() * 1e6)}`;

/**
 * 読み込んだ地図（ブラウザの保存・ファイル・見本・保存ポイント）を、いまの形に直す。古い書き方はここでだけ扱う。
 *  - markerSize（正方形のマークの大きさ）→ markW / markH
 *  - photo（前の版で入れた写真）は外す
 *  - 範囲の名前と名前の大きさ（範囲には名前を付けなくなった）は外す
 */
/**
 * 範囲を今の形にする：名前・名前の大きさ（範囲には付けない）と、通行止め（範囲の通行止めはやめた）を外し、
 * 前の範囲の色（はっきりした緑・桃など）は、近い今の色に置き換える
 */
export function upgradeArea(o: AreaObject): AreaObject {
  const {
    title: _title,
    labelScale: _labelScale,
    closed: _closed,
    ...area
  } = o;
  void _title;
  void _labelScale;
  void _closed;
  return { ...area, color: currentAreaColor(o.color) };
}

export function normalizeDoc(d: GuideMapDoc): GuideMapDoc {
  type Old = { markerSize?: number; photo?: string };
  const old = (o: MapObject) =>
    "markerSize" in o ||
    "photo" in o ||
    (o.kind === "area" &&
      ("title" in o ||
        "labelScale" in o ||
        "closed" in o ||
        currentAreaColor(o.color) !== o.color));
  if (!d.objects.some(old)) return d;
  return {
    ...d,
    objects: d.objects.map((o) => {
      if (!old(o)) return o;
      if (o.kind === "area") return upgradeArea(o);
      const { markerSize, photo: _photo, ...rest } = o as MapObject & Old;
      void _photo;
      if (rest.kind !== "place" || markerSize === undefined)
        return rest as MapObject;
      return {
        ...rest,
        markW: rest.markW ?? markerSize,
        markH: rest.markH ?? markerSize,
      };
    }),
  };
}

// 開いた直後（ブラウザの保存を読み戻す前）に出す白紙の地図の階の ID。
// サーバーで描いた画面とブラウザで描いた画面がそろうよう（タブの ID が画面に出るので）、毎回同じにする
export const INITIAL_FLOOR_ID = "f-initial";

/** 白紙の地図（1F だけ）。floorId を決めて作るのは、開いた直後の地図だけ（上の INITIAL_FLOOR_ID） */
export function emptyDoc(floorId = genId("f")): GuideMapDoc {
  return {
    version: 1,
    floors: [{ id: floorId, name: "1F" }],
    activeFloorId: floorId,
    objects: [],
    north: 0,
    scale: 0,
  };
}

// 地図の範囲は、お客さんの案内マップと同じ色・同じ描き方にする（guest の guideMapStyle をそのまま使う）
//  - 建物の外枠（用途を「建物の外枠」にした範囲。いくつでも）は、通路の床の色で塗り、縁を壁にする
//  - それ以外の範囲は、選んだ色の淡い塗りと線
export const MAP_FLOOR = "var(--guest-map-floor)";
export const MAP_WALL = "var(--guest-map-wall)";
// buildingAreasOf は使う項目（kind・points・closed・color・x・y）しか見ず、渡した物をそのまま返すので、スタジオの形でも使える
export const buildingsOf = (objects: MapObject[]) =>
  buildingAreasOf(
    objects as unknown as Parameters<typeof buildingAreasOf>[0],
  ) as unknown as AreaObject[];
export { areaPalette };

// 説明を持つか。持つものだけタップで情報カードを出す。
export const hasInfo = (o: MapObject) => Boolean(o.description?.trim());

// 情報カードを出す位置（アンカー）。place=中心やや上、area=重心、route=始点。
export function anchorOf(o: MapObject): Pt {
  if (o.kind === "place")
    return { x: o.x, y: o.shape === "pin" ? o.y - 36 : o.y };
  if (o.kind === "text") return { x: o.x, y: o.y };
  if (o.kind === "route") return o.points[0] ?? { x: 0, y: 0 };
  return centroidOf(o.points); // area
}
