# ステージングの画面めぐり（発表用の動画）

lab のステージング（https://test.tolo.mercuryksm.net）を見て回る動画を撮る。見るだけで、データは変えない。

```bash
pnpm exec playwright install chromium   # 初回だけ
pnpm test:e2e:staging-demo
```

1. 画面つきのブラウザが開き、ログイン画面に移る。手でログインする（イベント管理が出るまで 9 分待つ）
2. ログインの状態を `playwright/.auth/staging.json` に保存して閉じ、録画が始まる（ログインは映らない）
3. 動画は `test-results/` の tour のフォルダーの `video.webm`。場面の区切りは同じフォルダーの `chapters.txt`

ログインの状態がまだ使えるうちは、次の実行ではログインを聞かれない。やり直すときは `playwright/.auth/staging.json` を消す。

モックの web で流れを確かめるときは、`pnpm dev` で web を起動して次のように流す。

```bash
TOLO_DEMO_BASE_URL=http://test.localhost:3000 TOLO_DEMO_EVENT_ID=test pnpm test:e2e:staging-demo
```
