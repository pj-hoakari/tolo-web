# テナント・イベント管理の PR 準備

対象は `feature/tenant-event-management` の Issue #675・#676。作業の土台は `feature/shared-layout-foundation` の `6315f0e`。

## Issue との対応

| Issue | 実装                                                                                                                                                    | 残作業                                                   |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| #675  | テナント概要にメンバー管理への入口を配置。`tenant.read` の閲覧と `tenant.write` の管理操作を Web の UI・RPC と Tenant Management の既存認可で確認する。 | 許可済みの実 IdP と 2 テナントでのエンドツーエンド検証。 |
| #676  | テナント概要を `/management/tenant` に分離。イベント一覧 `/management`、詳細・編集から一覧に戻る導線、一覧の絞り込み、管理プルダウン、Layer 1 を維持。  | 正式なテナント表示名の取得用 RPC の承認と提供。          |

## テナント表示名

Tenant Management の `tenants.name` が正式な表示名の保存先。サービスの `Tenant` 型にも `name` がある。公開 RPC `ResolveTenantSubdomain` の応答は `tenant_id` のみで、認証付きのテナント概要取得 RPC は公開されていない。現在の Web ではサブドメインを表示し、取得できない場合はテナント ID を使用する。 [Tenant Management の初期スキーマ](https://github.com/pj-hoakari/tolo-tenant-management/blob/f7d48e5f070cb2bf87fabc9b0c1e798f60f9b6db/migrations/000001_init.up.sql) · [TenantService の契約](https://github.com/pj-hoakari/tolo-tenant-management/blob/f7d48e5f070cb2bf87fabc9b0c1e798f60f9b6db/proto/tolo/tenant/v1/tenant.proto)

承認後の案は、`TenantService` に取得専用の `GetTenantOverview` を追加すること。リクエストにテナント選択引数を設けず、署名検証済みの `tenant_access` と `tenant.read` を要求する。サービス側ではトークンのテナントに対する有効なメンバーシップを確認し、既存のテナントコンテキスト付きリポジトリで取得する。応答は公開 ID と表示名に絞る。未認証、権限不足、アーカイブ済みテナントを拒否し、Web では応答 ID とホストの解決結果を照合する。

承認後は同一テナントの正常取得、未認証、権限なし、他テナントのトークン、アーカイブ済みテナント、名前が空のケースを検証する。Web の表示優先順位は表示名、サブドメイン、テナント ID。DB スキーマ変更は不要で、既存の公開サブドメイン解決 API はそのまま利用する。公開契約、Gateway への反映、生成クライアントの更新は承認後の作業。

## 認可と検証条件

| 条件                            | ローカルで確認した結果                                                                                                                               |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tenant.read` のみ              | ブックマークから閲覧可能。Web RPC は招待・テナントロール変更・イベントロール付与を 403 で拒否。                                                      |
| `tenant.read` と `tenant.write` | 一覧・招待・ロール管理の既存テストを通過。                                                                                                           |
| テナント権限なし                | メンバー管理リンクを非表示。直接 URL は 404、読む・書く RPC は 403。                                                                                 |
| 未認証・セッション失効          | ページはログインへ誘導。Web のメンバー RPC は 401。                                                                                                  |
| テナント不一致                  | 他テナント ID のイベント一覧・メンバー一覧・招待を Web RPC で拒否。未解決ホストの管理 URL は 404。個別イベントではホストに紐づくイベント認可を要求。 |

認可の境界は Web のサーバールート、RPC、セッションのユニットテストで確認した。ブラウザの E2E はモックのスタッフ・モック API で実行した。実 IdP のテスト環境・アカウント・テナントは未指定のため、実サービスでの権限および実在する 2 テナント間の検証は未実施。

## 依存関係と品質チェック

- Node.js `24.17.0` と pnpm `12.21.0` を選択した。`@pj-hoakari` の参照先は `npm.pkg.github.com`。ユーザーの npm 認証設定がなく、ロック済みの `tolo-observation-client-es@0.10.0` への参照は `401` (`authentication token not provided`)。`pnpm install --frozen-lockfile` も `401` で停止し、`package.json`・`.npmrc`・ロックファイルの差分はない。
- ローカルのユーザー npm 設定に、対象パッケージへのアクセス権と `read:packages` を持つ classic PAT が必要。設定後に `pnpm install --frozen-lockfile` と品質チェックを再実行する。 [GitHub Packages の認証仕様](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-npm-registry)
- Windows で `CLAUDE.md` のシンボリックリンクがプレーンファイルとして展開されるため、Biome からこのファイルだけを除外した。リンク本体と実体の `AGENTS.md` は変更していない。

| チェック     | 条件                                                                        |  成功 | 失敗 | スキップ |
| ------------ | --------------------------------------------------------------------------- | ----: | ---: | -------: |
| 関連ユニット | 管理ページ、テナント RPC、認証セッションの対象ケース。Vitest の絞り込み実行 |    42 |    0 |      113 |
| 全ユニット   | Vitest の `unit` プロジェクト。ローカル残存依存関係で実行                   | 1,312 |   20 |        7 |
| 全 Vitest    | ユニットと Storybook Chromium。ローカル残存依存関係で実行                   | 1,440 |   20 |        7 |
| 関連 E2E     | Chromium、モック認証/API、Turbopack のコンパイル専用ビルド、3 ワーカー      |   113 |    0 |        0 |
| Lint         | Biome `2.6.9`、Windows の CRLF 作業ツリー                                   |  合格 |    0 |        — |

全 Vitest では別途 Storybook の 2 ファイルで読み込みに失敗し、未処理エラーが 4 件あった。ローカルの観測クライアントは `0.9.0`、React Flow は `13.0.2` で、ロック済みの `0.10.0` と `13.0.3` に一致していない。TypeScript と標準の `pnpm build` は現在の観測クライアントに `AddObservationPoint` がないため型検査で止まった。Turbopack のバンドル生成とモック E2E 用コンパイルは成功した。ステージ差分の Gitleaks `8.30.1` 検査で秘密情報は検出されなかった。

## 変更ファイル一覧

- 設定と資料 `README.md`、`biome.json`、`docs/tenant-event-management-release.md`
- E2E `e2e/admin-layout-foundation.spec.ts`、`e2e/event-management-ux.spec.ts`、`e2e/tenant-management.spec.ts`、`e2e/tenant-members.spec.ts`
- 翻訳 `messages/{en,es,ja,ko,ne,zh-Hans,zh-Hant}.json`
- 管理ルート `src/app/tenant/[tenantId]/(management)/` 配下の `layout.tsx`、`layout.test.tsx`、`management/page.tsx`、`management/tenant/page.tsx`、`management/members/page.tsx`、`event/[eventId]/management/page.tsx`
- ルートテスト `src/app/tenant/[tenantId]/managementPages.test.tsx`
- 管理機能 `src/features/tenant/management/` 配下の `routes.ts`、`headerAccess.ts`、`headerAccess.test.ts`、`components/ManagementBreadcrumb.tsx`、`components/ManagementHeader.tsx`、`components/ManagementHomeTitle.tsx`、`events/EventListBackLink.tsx`、`events/TenantEvents.tsx`、`members/TenantMembers.tsx`、`members/useTenantMembers.ts`
- 認証・API `src/server/auth/login.test.ts`、`src/server/router.ts`、`src/server/router.test.ts`

## 判定

PR 提出は保留。正しい依存関係で全体チェックを再実行し、テナント表示名の API 契約を確認する。リリースは NO-GO。加えて許可済みの実認証サービスで権限とテナント分離の検証が必要。
