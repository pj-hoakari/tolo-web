<!-- intent-skills:start -->
## Skill Loading

Before substantial work:

- Skill check: run `pnpm dlx @tanstack/intent@latest list`, or use skills already listed in context.
- Skill guidance: if one local skill clearly matches the task, run `pnpm dlx @tanstack/intent@latest load <package>#<skill>` and follow the returned `SKILL.md`.
- Monorepos: when working across packages, run the skill check from the workspace root and prefer the local skill for the package being changed.
- Multiple matches: prefer the most specific local skill for the package or concern you are changing; load additional skills only when the task spans multiple packages or concerns.
<!-- intent-skills:end -->

## UI コンポーネント（インタラクティブ要素）

ボタン・タブ・トグル・チェックボックス・入力欄など、インタラクティブな HTML 要素を実装・修正するときは以下に従う（スタイル統一と React Aria Components による a11y 確保のため）。

- **React Aria Components ベースで実装する**: 素の `<button>` / `<input>` / `<select>` や、自前の `role="tab"` などの手書き ARIA は使わず、React Aria Components を利用したコンポーネントを使う。
- **`src/components/ui` の共通コンポーネントを優先して使う**: スタイリング済みの共通コンポーネント（`Button`, `Tabs`/`TabsList`/`TabsTrigger`/`TabsContent`, `Toggle`, `ToggleGroup`/`ToggleGroupItem`, `CheckboxField`, `FormTextField`/`FormSelect`, `Dialog`/`AlertDialog`, `DropdownMenuTrigger`/`DropdownMenu`, `Input`/`Textarea`, `Label` など）を使う。
- **`data-` prefix は使わない**: `tailwindcss-react-aria-components` プラグインを導入済みのため、状態スタイルはプラグインの変種で書く。`data-[...]:` を使っている箇所は見つけ次第修正する。shadcn/ui から取り込んだファイルは、上流のクラスをそのまま使うため対象外とする。
  - 主な対応: `data-[hovered]:`→`hover:`、`data-[focused]:`→`focus:`、`data-[focus-visible]:`→`focus-visible:`、`data-[focus-within]:`→`focus-within:`、`data-[selected]:`→`selected:`、`data-[disabled]:`→`disabled:`、`data-[pressed]:`→`pressed:`、`data-[indeterminate]:`→`indeterminate:`、`data-[invalid]:`→`invalid:`、`data-[orientation=vertical]:`→`orientation-vertical:`。グループ版も同様（例: `group-data-[selected]/x:`→`group-selected/x:`）。
  - 注意: `data-hovered`→`hover:`、`data-focused`→`focus:` のように変種名が短くなる（`hovered:` / `focused:` ではない）。
  - 例外: プラグインに変種が無い属性（例: `inert`）は `data-[inert]:` のまま使う。
- **未追加のコンポーネントが必要なときはフィードバックする**: 使いたい React Aria Component が `src/components/ui` に未追加の場合、その場で素の実装に逃げず、「追加が必要なこと」と「使用したい React Aria Component 名」をリストアップして報告する。
- **`src/components/ui` への追加方法**: 共通コンポーネントは shadcn/ui の React Aria ベース（`components.json` の `style` は `aria-vega`）で追加する。取り込んだファイルのクラスは上流のまま使い、色や角丸は `src/app/globals.css` のトークンで決める。ただし**この追加操作（shadcn/ui CLI の実行など）は確認なしに行ってはならない**。必ずユーザーの承認を得てから実行する。
  - 上流のファイルのうち `dialog.tsx`（関数の children、`role`、`overlayClassName`）と `alert-dialog.tsx`（関数の children）には手を加えてある。`--overwrite` で取り込み直すとこの変更が消えるので、上書きを聞かれたら「no」と答える。
  - `shadcn init`、`shadcn apply`、`shadcn migrate base-color` の実行と、theme や style の項目の追加は `globals.css` のトークンを書き換えるので行わない。
  - `textfield.tsx`、`form-select.tsx`、`checkbox-field.tsx`、`popover-dialog.tsx`、`menu-popover.tsx`、`grid-list.tsx` は shadcn/ui に無い自前のファイルで、CLI では更新されない。

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
