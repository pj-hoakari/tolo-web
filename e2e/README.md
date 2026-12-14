# 操作デモの再現と録画

リポジトリのルートで実行する。Playwright のモックで再現するため、実機や本番データは不要。初回は `pnpm exec playwright install chromium` でブラウザーを用意する。

## CI の分割実行

CI は `scripts/e2e-shard.mjs` でテストを 8 分割する。Playwright の `--shard` は spec ファイル単位でしか分けないため、`observation.spec.ts` のような大きいファイルが 1 台の担当になり、台数を増やしても待ち時間が減らない。このスクリプトはファイル内のテストもローテーションで配るので、各 shard が同じファイル構成・同じテスト数になる。

ローカルで同じ分割を試すときは次のように実行する。

```sh
pnpm test:e2e --shard=1/8
```

CI では各 shard が 2 worker で動く（4 vCPU のランナーで Next.js サーバーとブラウザーが取り合わないため）。失敗時の trace は既定で記録しない。調べたいときは `PLAYWRIGHT_TRACE=retain-on-failure` を付けるか、PR に `e2e-trace` ラベルを付ける。

| 動画の操作                       | 対応するシナリオ                                                                                                                                                                           |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| イベント一覧・作成・公開         | [tenant-management.spec.ts](tenant-management.spec.ts) の作成ダイアログから一覧への追加、状態ボタンから下書き → 公開中                                                                     |
| 地点追加・ルート接続・片方向     | [graph-editor-routes.spec.ts](graph-editor-routes.spec.ts) のキーボードで案内所を追加・接続する一連の操作                                                                                  |
| ポイントへの観測点の紐づけ       | [management.spec.ts](management.spec.ts) のポイントへの紐づけと件数表示                                                                                                                    |
| 案内マップ                       | [guide-map-studio.spec.ts](guide-map-studio.spec.ts) の区画の描画・編集・プレビュー・保存と、丸い区画・目印・階段・エレベーターの配置                                                      |
| 観測デバイスと映像接続           | [observation-devices.spec.ts](observation-devices.spec.ts) のデバイス登録と URL 発行、[observation-multi-camera.spec.ts](observation-multi-camera.spec.ts) の2台の合成映像の接続と切り替え |
| 複数の観測ライン                 | [observation.spec.ts](observation.spec.ts) のライン生成、端点の微調整、2本目だけの forward 方向反転                                                                                        |
| イベントスタッフの権限設定       | [event-roles.spec.ts](event-roles.spec.ts) のメンバーへのイベントロール割り当て                                                                                                            |
| ゲストの目的地案内とおすすめ入口 | [guest.spec.ts](guest.spec.ts) の混雑回避経路、おすすめ入口の階への切り替え                                                                                                                |

総合紹介の操作は表の各シナリオで再現する。実機の人物検知映像・静止画、ネイティブのスタッフアプリの指示・報告と配置転換、発表用の編集や字幕は録画対象外。既知の OD-080 と OD-081 はこの対応と分けて扱う。

通常の実行では録画しない。録画する場合は対象をファイル名や `--grep` で絞る。以下は案内マップの2本を録画する例。

```sh
PLAYWRIGHT_VIDEO=on pnpm test:e2e e2e/guide-map-studio.spec.ts --grep '同一区画を描画|丸い区画・目印'
```

PowerShell の場合

```powershell
$env:PLAYWRIGHT_VIDEO = "on"
pnpm test:e2e e2e/guide-map-studio.spec.ts --grep '同一区画を描画|丸い区画・目印'
Remove-Item Env:PLAYWRIGHT_VIDEO
```

生成した `video.webm` は `test-results/` 内のケース別フォルダーに保存される。録画結果とローカル原本の `e2e-video/` は Git の追跡対象外。
