// 1つの階を、ひとつながりの SVG（文字列）として描く。
// 印刷と保存ポイントの小さな画像に使う。色は画面と同じく、ゲストページの地図の色（globals.css の --guest-map-*）を使う。
// 画像や印刷では CSS の変数が効かないので、出す前に resolveMapColors で実際の色に置き換える。

import type { ConnectorType, Floor, GuideMapDoc } from "../type";
import {
  CONNECTOR_COLORS,
  connectorMarkColors,
  floorSize,
  isConnector,
  MAP_WALL,
  mapPaletteOf,
  markBoxOf,
  ROOM_INK,
  shownColorOf,
} from "./guideMapDoc";
import { boxOf, unionBox } from "./guideMapSnap";
import { connectorRoomLayout, roomLabel } from "./roomLabel";

export type SvgTheme = {
  bg: string;
  surface: string;
  /** 部屋の面の元の色（画面と同じく、お客さんの画面の部屋の色 --guest-map-room-fill） */
  room: string;
  divider: string;
  text: string;
  muted: string;
  accent: string;
};
export const SVG_LIGHT: SvgTheme = {
  bg: "#f5f0e8",
  surface: "#fbf8f3",
  room: "#f0ece6",
  divider: "#e2dace",
  text: "#2a2622",
  muted: "#6e655c",
  accent: "#e07a3f",
};
export const SVG_DARK: SvgTheme = {
  bg: "#1c1916",
  surface: "#26221e",
  room: "#423c37",
  divider: "#3a342e",
  text: "#ede6da",
  muted: "#9a9086",
  accent: "#f0955a",
};

/** 建物の外枠の中（通路の床）と壁の色（ゲストページと同じ） */
const FLOOR = "var(--guest-map-floor)";
const WALL = MAP_WALL;

const FONT =
  "'IBM Plex Sans JP','Hiragino Sans','Hiragino Kaku Gothic ProN','Noto Sans JP','Yu Gothic',sans-serif";
const MONO = "'IBM Plex Mono',ui-monospace,Menlo,monospace";

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// 枠に入る長さまで文字を切る（全角は 1 文字 ≒ fontSize、半角は ≒ 0.6 倍）
function fitText(text: string, width: number, size: number) {
  let used = 0;
  let out = "";
  for (const ch of text) {
    used += /[\x20-\x7e]/.test(ch) ? size * 0.6 : size;
    if (used > width) return `${out}…`;
    out += ch;
  }
  return out;
}

const ICON: Record<ConnectorType, string> = {
  stairs: '<path d="M3 20h5v-5h5v-5h5V5h3"/>',
  escalator: '<path d="M3 20h4L17 8h4"/><path d="m14 4 3 0 0 3"/>',
  elevator:
    '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="m9 10 3-3 3 3"/><path d="m9 14 3 3 3-3"/>',
};
const icon = (
  type: ConnectorType,
  cx: number,
  cy: number,
  size: number,
  color: string,
) =>
  `<g transform="translate(${cx - size / 2} ${cy - size / 2}) scale(${size / 24})" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[type]}</g>`;

/** 階の中身が収まる範囲（何も無ければ階の広さ） */
export function floorBounds(
  doc: Pick<GuideMapDoc, "floors" | "objects">,
  floor: Floor,
  pad = 40,
) {
  const objs = doc.objects.filter((o) => o.floor === floor.id);
  const boxes = objs.map((o) => {
    const b = boxOf(o);
    // ピン・文字は点なので、名前の分だけ広げる
    if (o.kind === "text")
      return { l: b.l - 80, t: b.t - o.size, r: b.r + 80, b: b.b + o.size };
    if (o.kind === "place" && o.shape === "pin")
      return { l: b.l - 70, t: b.t - 36, r: b.r + 70, b: b.b + 24 };
    return b;
  });
  if (floor.image)
    boxes.push({ l: 0, t: 0, r: floor.image.w, b: floor.image.h });
  if (boxes.length === 0) {
    const { w, h } = floorSize(floor);
    return { x: 0, y: 0, w, h };
  }
  const u = unionBox(boxes);
  return {
    x: u.l - pad,
    y: u.t - pad,
    w: u.r - u.l + pad * 2,
    h: u.b - u.t + pad * 2,
  };
}

export type FloorSvgOptions = {
  theme?: SvgTheme;
  untitled?: string;
  title?: string;
};

/** 階を SVG 文字列にする。width/height は SVG の大きさ（地図の 1 単位 = 1px） */
export function floorSvg(
  doc: Pick<GuideMapDoc, "floors" | "objects">,
  floorId: string,
  opts: FloorSvgOptions = {},
) {
  const th = opts.theme ?? SVG_LIGHT;
  const floor = doc.floors.find((f) => f.id === floorId) ?? doc.floors[0];
  const box = floorBounds(doc, floor);
  const head = opts.title ? 44 : 0;
  const objs = doc.objects.filter((o) => o.floor === floor.id);
  const out: string[] = [];
  out.push(
    `<rect x="${box.x}" y="${box.y - head}" width="${box.w}" height="${box.h + head}" fill="${th.bg}"/>`,
  );
  if (opts.title)
    out.push(
      `<text x="${box.x + 24}" y="${box.y - head + 30}" font-family="${FONT}" font-size="18" fill="${th.text}" letter-spacing="1">${esc(opts.title)}</text>`,
    );
  if (floor.image)
    out.push(
      `<image href="${esc(floor.image.src)}" x="0" y="0" width="${floor.image.w}" height="${floor.image.h}" preserveAspectRatio="none"/>`,
    );

  // エリア（最背面）
  for (const o of objs) {
    if (o.kind !== "area") continue;
    const { fill: pal } = mapPaletteOf(o.color);
    const pts = o.points.map((p) => `${p.x},${p.y}`).join(" ");
    // ここでは塗りだけ。縁の線は、部屋などに隠れないよう、部屋・ピンを描いたあとに描く（画面と同じ）。
    // 建物の外枠は、ゲストページと同じく中を通路の床の色で塗る
    const building = o.color === "building";
    out.push(
      `<polygon points="${pts}" fill="${building ? FLOOR : pal}" fill-opacity="${building ? 1 : 0.55}"/>`,
    );
    // 範囲には名前を出さない（画面と同じ）
  }
  // 線（順路など）
  for (const o of objs) {
    if (o.kind !== "route" || o.points.length < 2) continue;
    const pal = mapPaletteOf(shownColorOf(o)).stroke;
    out.push(
      `<polyline points="${o.points.map((p) => `${p.x},${p.y}`).join(" ")}" fill="none" stroke="${pal}" stroke-width="${o.width}" stroke-linecap="round" stroke-linejoin="round"${o.dash ? ' stroke-dasharray="10 8"' : ""}/>`,
    );
  }
  // 部屋・ピン・階段など
  for (const o of objs) {
    if (o.kind !== "place") continue;
    // 色はゲストページと同じ役割で使う：面＝fill、縁＝stroke、マーク・名前＝ink（階段・エレベーターは専用の色）
    const colors = mapPaletteOf(shownColorOf(o));
    const pal = colors.stroke;
    const ln = colors.stroke;
    const title = o.title || "";
    if (isConnector(o) && o.shape === "pin") {
      const mb = markBoxOf(o);
      const mc = connectorMarkColors(mb.w, mb.h);
      out.push(
        `<rect x="${o.x - mb.w / 2}" y="${o.y - mb.h / 2}" width="${mb.w}" height="${mb.h}" rx="6" fill="${mc.fill}" stroke="${mc.edge}"/>`,
      );
      out.push(
        icon(o.connector, o.x, o.y, Math.min(mb.w, mb.h) * 0.56, mc.icon),
      );
      if (title)
        out.push(
          `<text x="${o.x}" y="${o.y + mb.h / 2 + 14 * (o.labelScale ?? 1)}" text-anchor="middle" font-family="${MONO}" font-size="${10 * (o.labelScale ?? 1)}" letter-spacing="0.8" fill="${th.text}" stroke="${th.bg}" stroke-width="3" paint-order="stroke">${esc(title)}</text>`,
        );
      continue;
    }
    if (o.shape === "pin") {
      const ms = o.markScale ?? 1; // マークの大きさ（画面と同じ倍率）
      out.push(
        `<circle cx="${o.x}" cy="${o.y}" r="${8 * ms}" fill="none" stroke="${ln}"/>`,
      );
      out.push(`<circle cx="${o.x}" cy="${o.y}" r="${4 * ms}" fill="${pal}"/>`);
      if (title) {
        const tw = Math.min(
          160,
          [...title].reduce(
            (s, ch) => s + (/[\x20-\x7e]/.test(ch) ? 6.6 : 11),
            0,
          ) + 16,
        );
        out.push(
          `<rect x="${o.x - tw / 2}" y="${o.y - 34 - 9 * (ms - 1)}" width="${tw}" height="20" rx="6" fill="${th.surface}" stroke="${th.divider}"/>`,
        );
        out.push(
          `<text x="${o.x}" y="${o.y - 20 - 9 * (ms - 1)}" text-anchor="middle" font-family="${FONT}" font-size="${11 * (o.labelScale ?? 1)}" fill="${th.text}">${esc(fitText(title, tw - 12, 11 * (o.labelScale ?? 1)))}</text>`,
        );
      }
      continue;
    }
    // 四角・丸
    const x = o.x - o.w / 2;
    const y = o.y - o.h / 2;
    const conn = isConnector(o);
    const fill = conn ? CONNECTOR_COLORS.soft : colors.fill;
    const edge = conn ? CONNECTOR_COLORS.fill : ln;
    if (o.shape === "circle")
      out.push(
        `<ellipse cx="${o.x}" cy="${o.y}" rx="${o.w / 2}" ry="${o.h / 2}" fill="${fill}" stroke="${edge}"/>`,
      );
    else
      out.push(
        `<rect x="${x}" y="${y}" width="${o.w}" height="${o.h}" rx="6" fill="${fill}" stroke="${edge}"/>`,
      );
    if (isConnector(o)) {
      // アイコンと名前を部屋の真ん中に縦に並べる。大きさは画面と同じ（部屋の大きさに合わせる）
      const box = connectorRoomLayout(o, title);
      const lineH = box.size * 1.2;
      const gap = box.lines.length ? 4 : 0;
      const top = o.y - (box.icon + gap + box.lines.length * lineH) / 2;
      out.push(
        icon(
          o.connector,
          o.x,
          top + box.icon / 2,
          box.icon,
          CONNECTOR_COLORS.fill,
        ),
      );
      box.lines.forEach((text, i) => {
        const y = top + box.icon + gap + lineH * (i + 0.5);
        out.push(
          `<text x="${o.x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" font-size="${box.size}" letter-spacing="${box.size * 0.04}" fill="${ROOM_INK}">${esc(fitText(text, o.w - 16, box.size))}</text>`,
        );
      });
      continue;
    }
    // 「101 受付」のような名前は、番号を左上に小さく出す（画面と同じ）
    const m = title
      .trim()
      .match(/^([0-9０-９A-Za-zＡ-Ｚａ-ｚ\-－]+)(?:\s+(.+))?$/);
    const num = m
      ? m[1].replace(/[０-９Ａ-Ｚａ-ｚ－]/g, (c) =>
          String.fromCharCode(c.charCodeAt(0) - 0xfee0),
        )
      : "";
    const name = m ? (m[2] ?? "") : title.trim();
    if (num && name)
      out.push(
        `<text x="${x + 10}" y="${y + 16}" font-family="${MONO}" font-size="10" letter-spacing="1" fill="${colors.ink}" fill-opacity="0.7">${esc(num)}</text>`,
      );
    // 名前（無ければ番号）は部屋の大きさに合わせた大きさで、入らなければ 2 行に分ける（画面と同じ roomLabel.ts）
    const ms = o.markScale ?? 1; // 目印の大きさ（画面と同じ倍率）
    const label = roomLabel(name || num, o.w, o.h, {
      reserved: o.pin ? 18 * ms + 6 : 0,
      spacing: name ? 0.04 : 0.12,
      mono: !name,
      scale: o.labelScale ?? 1, // 名前の大きさ（スタジオで変えた倍率。その大きさで行の分け方も決める）
    });
    const size = label.size;
    // 目印（18px）・すき間（6px）・名前を 1 つにまとめて、部屋の真ん中に縦に並べる（画面と同じ並び）
    const pinH = o.pin ? 18 * ms + (label.lines.length ? 6 : 0) : 0;
    const lineH = size * 1.2;
    const top = o.y - (pinH + label.lines.length * lineH) / 2;
    if (o.pin) {
      out.push(
        `<circle cx="${o.x}" cy="${top + 9 * ms}" r="${8 * ms}" fill="none" stroke="${ln}"/>`,
      );
      out.push(
        `<circle cx="${o.x}" cy="${top + 9 * ms}" r="${4 * ms}" fill="${pal}"/>`,
      );
    }
    label.lines.forEach((line, i) => {
      const y = top + pinH + lineH * (i + 0.5);
      out.push(
        `<text x="${o.x}" y="${y}" text-anchor="middle" dominant-baseline="central" font-family="${name ? FONT : MONO}" font-size="${size}" letter-spacing="${size * (name ? 0.04 : 0.12)}" fill="${colors.ink}">${esc(fitText(line, o.w - 16, size))}</text>`,
      );
    });
  }
  // 範囲の縁：画面と同じ実線の枠。部屋・ピンより手前に描く
  for (const o of objs) {
    if (o.kind !== "area") continue;
    const pts = o.points.map((p) => `${p.x},${p.y}`).join(" ");
    const building = o.color === "building";
    const stroke = building ? WALL : mapPaletteOf(o.color).stroke;
    out.push(
      `<polygon points="${pts}" fill="none" stroke="${stroke}" stroke-width="${building ? 3 : 2}" stroke-linejoin="round"/>`,
    );
  }
  // 文字
  for (const o of objs) {
    if (o.kind !== "text") continue;
    out.push(
      `<text x="${o.x}" y="${o.y}" text-anchor="middle" dominant-baseline="central" font-family="${FONT}" font-size="${o.size}" letter-spacing="1" fill="${ROOM_INK}">${esc(o.title || "")}</text>`,
    );
  }

  const vb = { x: box.x, y: box.y - head, w: box.w, h: box.h + head };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.x} ${vb.y} ${vb.w} ${vb.h}" width="${vb.w}" height="${vb.h}">${out.join("")}</svg>`;
  return { svg, width: vb.w, height: vb.h };
}

/**
 * SVG の中のゲストページの地図の色（var(--guest-map-*)）を、実際の色に置き換える（画像・印刷では CSS の変数が効かないため）。
 * 色の値は、ページに読み込まれている globals.css から読む（:root＝ライト、.dark＝ダーク）。
 * 色の値をここで持たないのは、ゲストページ・スタジオの画面・画像と印刷の色を、1 か所（globals.css）にそろえるため。
 * ブラウザの外（テストなど）では、そのまま返す
 */
export function resolveMapColors(svg: string, mode: "light" | "dark") {
  const tokens = mapColorTokens();
  if (!tokens) return svg;
  const table = mode === "dark" ? tokens.dark : tokens.light;
  return svg.replace(
    /var\((--guest-map-[a-z0-9-]+)\)/g,
    (whole, name: string) => table.get(name) ?? tokens.light.get(name) ?? whole,
  );
}

let cachedTokens: {
  light: Map<string, string>;
  dark: Map<string, string>;
} | null = null;
function mapColorTokens() {
  if (cachedTokens) return cachedTokens;
  if (typeof document === "undefined") return null;
  const light = new Map<string, string>();
  const dark = new Map<string, string>();
  const visit = (rules: CSSRuleList) => {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSStyleRule) {
        const target =
          rule.selectorText === ":root"
            ? light
            : rule.selectorText === ".dark"
              ? dark
              : null;
        if (!target) continue;
        for (const prop of Array.from(rule.style)) {
          if (prop.startsWith("--guest-map-"))
            target.set(prop, rule.style.getPropertyValue(prop).trim());
        }
      } else if ("cssRules" in rule) {
        // @layer・@media などの中も見る
        visit((rule as CSSGroupingRule).cssRules);
      }
    }
  };
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      visit(sheet.cssRules);
    } catch {
      // ほかのサイトの CSS は読めないので飛ばす
    }
  }
  if (light.size === 0) return null;
  cachedTokens = { light, dark };
  return cachedTokens;
}
