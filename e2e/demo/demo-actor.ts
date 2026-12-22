import { mkdir } from "node:fs/promises";
import { basename, dirname } from "node:path";
import { test as base, type Locator, type Page } from "@playwright/test";

// 発表用の動画を撮る E2E（*.demo.ts）で使う、人の操作のように動かす道具。
//  - 録画にはマウスが映らないので、カーソルとクリックの波紋をページに重ねる
//  - カーソルをすべらせて動かし、押す・ドラッグする
//  - 通ったテストの動画を e2e-video/<ファイル名>/<テスト名>.webm に残す

function overlay() {
  const css = `
    #demo-cursor { position: fixed; left: 0; top: 0; z-index: 2147483647; pointer-events: none; transform: translate(-200px, -200px); }
    #demo-cursor svg { display: block; transition: transform 90ms; transform-origin: 3px 2px; }
    #demo-cursor.down svg { transform: scale(0.85); }
    .demo-ripple { position: fixed; z-index: 2147483646; pointer-events: none; width: 40px; height: 40px; margin: -20px 0 0 -20px; border-radius: 50%;
      border: 3px solid rgba(221, 104, 48, 0.95); background: rgba(221, 104, 48, 0.18); animation: demo-ripple 520ms ease-out forwards; }
    nextjs-portal { display: none !important; }
    @keyframes demo-ripple { from { transform: scale(0.3); opacity: 1 } to { transform: scale(1.35); opacity: 0 } }
  `;
  const ready = () => {
    if (document.getElementById("demo-cursor")) return;
    const style = document.createElement("style");
    style.textContent = css;
    document.head.appendChild(style);
    const cursor = document.createElement("div");
    cursor.id = "demo-cursor";
    cursor.innerHTML = `<svg width="26" height="30" viewBox="0 0 26 30"><path d="M3 2 L3 24 L9 18.5 L13 27.5 L17 25.8 L13.2 17 L21.5 17 Z" fill="#1f1b17" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>`;
    document.body.appendChild(cursor);
  };
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", ready);
  else ready();
  const cursor = () => document.getElementById("demo-cursor");
  addEventListener(
    "pointermove",
    (e) => {
      const c = cursor();
      if (c) c.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    },
    true,
  );
  addEventListener(
    "pointerdown",
    (e) => {
      cursor()?.classList.add("down");
      const ripple = document.createElement("div");
      ripple.className = "demo-ripple";
      ripple.style.left = `${e.clientX}px`;
      ripple.style.top = `${e.clientY}px`;
      document.body.appendChild(ripple);
      setTimeout(() => ripple.remove(), 600);
    },
    true,
  );
  addEventListener("pointerup", () => cursor()?.classList.remove("down"), true);
}

type Point = { x: number; y: number };
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

export class DemoActor {
  private pos: Point = { x: 720, y: 460 };

  constructor(readonly page: Page) {}

  /** ページを開く前に呼ぶ（カーソルを重ねる） */
  async install() {
    await this.page.addInitScript(overlay);
  }

  wait(ms: number) {
    return this.page.waitForTimeout(ms);
  }

  async glide(x: number, y: number, ms?: number) {
    const from = this.pos;
    const distance = Math.hypot(x - from.x, y - from.y);
    const duration = ms ?? Math.min(850, 280 + distance * 0.8);
    const steps = Math.max(6, Math.round(duration / 16));
    for (let i = 1; i <= steps; i++) {
      const t = ease(i / steps);
      await this.page.mouse.move(
        from.x + (x - from.x) * t,
        from.y + (y - from.y) * t,
      );
      await this.wait(duration / steps);
    }
    this.pos = { x, y };
  }

  async clickAt(
    x: number,
    y: number,
    {
      button = "left",
      modifiers = [],
    }: { button?: "left" | "right"; modifiers?: "Shift"[] } = {},
  ) {
    await this.glide(x, y);
    await this.wait(150);
    for (const key of modifiers) await this.page.keyboard.down(key);
    await this.page.mouse.down({ button });
    await this.wait(90);
    await this.page.mouse.up({ button });
    for (const key of modifiers) await this.page.keyboard.up(key);
    await this.wait(350);
  }

  async drag(from: Point, to: Point, ms = 900) {
    await this.glide(from.x, from.y);
    await this.wait(180);
    await this.page.mouse.down();
    await this.wait(100);
    await this.glide(to.x, to.y, ms);
    await this.wait(120);
    await this.page.mouse.up();
    await this.wait(350);
  }

  /** 要素の真ん中へカーソルを動かして押す */
  async press(target: Locator, options?: Parameters<DemoActor["clickAt"]>[2]) {
    const box = await this.box(target);
    await this.clickAt(box.x + box.width / 2, box.y + box.height / 2, options);
  }

  async hover(target: Locator, ms = 500) {
    const box = await this.box(target);
    await this.glide(box.x + box.width / 2, box.y + box.height / 2, ms);
  }

  /** 1 文字ずつ打つ（いまの値は消してから） */
  async type(target: Locator, text: string) {
    await this.press(target);
    await this.page.keyboard.press("ControlOrMeta+a");
    await this.page.keyboard.type(text, { delay: 120 });
    await this.wait(300);
  }

  private async box(target: Locator) {
    await target.evaluate((el) => el.scrollIntoView({ block: "nearest" }));
    const box = await target.boundingBox();
    if (!box) throw new Error("押す場所が画面にありません");
    return box;
  }
}

export const test = base.extend<{ demo: DemoActor }>({
  demo: async ({ page }, use, testInfo) => {
    const demo = new DemoActor(page);
    await demo.install();
    await use(demo);
    if (testInfo.status !== testInfo.expectedStatus) return;
    await demo.wait(1200);
    const file = `e2e-video/${basename(testInfo.file, ".demo.ts")}/${testInfo.title}.webm`;
    await mkdir(dirname(file), { recursive: true });
    await page.close();
    await page.video()?.saveAs(file);
  },
});

export { expect } from "@playwright/test";
