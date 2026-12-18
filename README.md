This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## 認証

`web` のサーバーはブラウザのセッションに対応する外部トークンを、Service Gateway と tolo-edge-bridge への呼び出しに付けます。トークンの得かたは環境変数 `AUTH_MOCKING` で切り替えます。

`AUTH_MOCKING` が `enabled` のときは、ログインのないモックを使います。テナントのサブドメインのホストへの要求は、そのテナントのスタッフからの要求として扱います。スタッフのユーザー ID は `AUTH_MOCK_USER_ID` の値で、既定は `user-owner` です。呼び出しには環境変数に設定した固定のトークンを付けます。`tenant_access` には `TENANT_ACCESS_TOKEN`、管理ページの `event_access` には `GRAPH_ACCESS_TOKEN`、観測ページの `event_access` には `OBSERVATION_ACCESS_TOKEN` を使います。`compose.yaml`、`.env.example`、e2e の `playwright.config.ts` は、この変数を `enabled` にします。

モックを使えるのは、`ROOT_DOMAIN` が `localhost` か `localhost` の下のドメインのときです。`ROOT_DOMAIN` を設定しないときは `localhost` になります。ほかのルートドメインでモックを使うときは、そのドメインを `AUTH_MOCKING_ALLOWED_ROOT_DOMAINS` にカンマで区切って並べます。許可されていないルートドメインで `AUTH_MOCKING` を `enabled` にすると、サーバーは起動時に終了します。

`AUTH_MOCKING` が `enabled` でないときは、Better Auth のセッションを使います。セッションと外部トークンは BFF 専用の PostgreSQL に置きます。次の環境変数がすべて必要です。1 つでも欠けていると、サーバーは起動時に終了します。

| 環境変数                 | 内容                                                           |
| ------------------------ | -------------------------------------------------------------- |
| `AUTH_DATABASE_URL`      | BFF 専用の PostgreSQL の接続 URL                               |
| `AUTH_SECRET`            | Better Auth の秘密鍵（32 文字以上）                            |
| `AUTH_IDP_ISSUER`        | tolo-idp の issuer。エンドポイントは Discovery で解決します    |
| `AUTH_IDP_CLIENT_ID`     | BFF の client ID（`console-ui`）                               |
| `AUTH_IDP_CLIENT_SECRET` | BFF の client secret                                           |
| `AUTH_RESOURCE_HOST`     | `resource` の URI に使う論理ホスト。このホストへは通信しません |

データベースのテーブルは、`db/migrations` のマイグレーションを [golang-migrate](https://github.com/golang-migrate/migrate) の `migrate` で適用して作ります。`migrate` は mise で入ります。適用済みのバージョンは `schema_migrations` のテーブルに残るので、未適用のマイグレーションだけが適用されます。イメージには同じファイルを `/app/db/migrations` に入れています。`migrate` は既定で TLS を求めるので、TLS のないサーバーへは URL に `sslmode=disable` を付けます。

```bash
migrate -path db/migrations -database "$AUTH_DATABASE_URL" up
```

`db/auth.sql` を適用して作ったデータベースには `schema_migrations` がありません。最初の 1 回だけ、`000001_init` を適用済みとして記録してから `up` を実行します。

```bash
migrate -path db/migrations -database "$AUTH_DATABASE_URL" force 1
```

スキーマを変えるときは、マイグレーションを追加します。適用済みのマイグレーションは書き換えません。

```bash
migrate create -ext sql -dir db/migrations -seq <name>
```

`migrate create` は `.up.sql` と `.down.sql` を作ります。`.down.sql` は使わないので消します。

### ログインとセッションの引き渡し

管理ページを開いたホストにスタッフのセッションがなければ、そのテナントのホストの `/auth/login` へ移ります。ログインは次の順に進みます。

1. テナントのホストがログインを結び付ける値をそのホストに限る Cookie（`SameSite=Lax`、10 分）に置きます。そのあと、ルートドメインの `/auth/begin` へ移ります。
2. ルートドメインが `resource` にテナントの URI、`audience` に `backend-api` を付けて、tolo-idp の認可へ進みます。
3. callback を受けたルートドメインは、ルートドメインのセッションを消し、Better Auth の account の行にも外部トークンを残しません。外部トークンは引き渡しのために保ち、一回限りの引き渡しコード（1 分）を付けて、テナントのホストの `/auth/handoff` へ移ります。
4. テナントのホストは、コードがそのホストのもので期限内であり、1 の Cookie と合うときだけ、そのホストのセッションを作ります。コードは 1 回しか使えません。そのあと、コードを含まない元のページへ移ります。

Better Auth の `baseURL` はルートドメインの origin です。`ROOT_DOMAIN` が `localhost` か `localhost` の下のドメインなら `http`、それ以外なら `https` で、ポートは付けません。tolo-idp の `console-ui` には `redirect_uri` として `<baseURL>/api/auth/callback/tolo-idp` を登録します。認可で求める scope は `openid` と、`tenant.read`、`tenant.write`、`events.read`、`events.manage`、`events.operate`、`events.report` です。tolo-idp は、このうちロールに許された scope だけを発行します。

`/rpc` への要求には、ヘッダ `x-csrf-token: orpc` が必要です。このヘッダのない要求は 403 で拒否します。ブラウザの oRPC のクライアントは、このヘッダを付けて送ります。

### テナントのオンボーディングと招待の受諾

仮テナントの所有権の取得（ClaimTenantOwnership）と招待の受諾（AcceptTenantInvitation）には、tolo-idp の `registration` トークンを使います。`registration` トークンはテナントを持たないので、`web` は認可、サインアップ、所有権の取得、受諾を同じテナントで行います（ADR-0124）。

`registration` トークンの認可は、ログインと同じく `/auth/begin` から始めます。ルートドメインは `resource` にテナントの URI、`audience` に `backend-api`、`scope` に `tenant.join` だけを付けて認可へ進みます。招待の受諾では `invitation_token` に招待トークンを、オンボーディングでは `ownership_claim_token` に所有権の取得のトークンを付けます（ADR-0139）。このトークンは認可を始めるまで `pendingLogin` の行に置き、認可へ進むときに消します。PKCE と `state` は `web` が作り、`pendingLogin` の行に置きます。callback は同じ `<baseURL>/api/auth/callback/tolo-idp` で受け、`state` がこの行のものなら `web` が認可コードを交換します。それ以外の callback は Better Auth が処理します。callback の後は、ルートドメインのセッションも Better Auth のユーザーも作りません。`registration` トークンは一回限りの引き渡しコード（1 分）を付けて、認可を始めたホストへ渡します。

オンボーディングは次の順に進みます。

1. ルートドメインの `/onboarding` で送信すると、`web` は StartTenantRegistration で仮テナントを作ります。仮テナントの公開 ID、所有権取得トークン、入力を `tenantRegistration` の行に置き、行をそのブラウザに結び付ける値を Cookie（`__Host-tolo.onboarding`）に置きます。Cookie と行の期限は、所有権取得トークンの期限と同じです。
2. `/onboarding/start` が仮テナントを `resource` にした `registration` トークンの認可を始めます。tolo-idp のログイン画面でアカウントを作ります。
3. ルートドメインの `/onboarding/claim` が引き渡しコードで `registration` トークンを受け取り、ClaimTenantOwnership を呼びます。所有権を取得できたら行と Cookie を消し、確定したサブドメイン名のテナントのホストの `/auth/login?return=/management` へ移ります。tolo-idp のログイン状態が残っていれば、入力なしで管理ページに着きます。
4. サブドメイン名の重複などで所有権を取得できないときは、行を残したまま理由を付けて `/onboarding` へ戻ります。フォームには前の入力が入っています。送り直すと、`web` は仮テナントを作り直さず、行のサブドメイン名と表示名だけを書き換えて、2 から進みます。テナント名は変えられません。ほかの理由で取得できないときは、行と Cookie を消して `/onboarding` へ戻ります。次の送信では仮テナントを作り直します。

招待の受諾は次の順に進みます。

1. 招待先のテナントのホストで参加のボタンを押すと、`/auth/join` へ移ります。招待トークンの Cookie がなければ、`/auth/join` は `/invitation/accept` へ戻します。ここからルートドメインの `/auth/begin` までは、ログインの 1 と同じです。
2. 招待先のテナントを `resource` にした `registration` トークンの認可へ進み、tolo-idp のログイン画面でアカウントを作るか、作成済みのアカウントでログインします。
3. テナントのホストの `/invitation/handoff` は、ログインの 4 と同じ条件のときだけ `registration` トークンを受け取ります。Cookie の招待トークンで AcceptTenantInvitation を呼び、受諾できたら招待トークンの Cookie を消して `/auth/login?return=/management` へ移ります。受諾できないときは、理由を付けて `/invitation/accept` へ戻ります。

`AUTH_MOCKING` が `enabled` のときは、これらの経路は 404 を返します。

### ログイン画面

tolo-idp は、ログイン状態のない認可要求を受けると、login challenge を付けてルートドメインの `/login` へ移します。`/login` は ID とパスワードを受け取り、challenge と一緒にブラウザから tolo-idp の `POST /api/login` へ送ります。tolo-idp が受け付けたら、challenge を付けて認可エンドポイントへ戻り、tolo-idp が元の認可要求を続けます。ID かパスワードが違うときは、同じ画面で入力し直せます。

`/auth/begin` が `registration` トークンの認可を始めたブラウザでは、`/login` はサインアップの入力を出します。`/auth/begin` は、ルートドメインに限る Cookie（`__Host-tolo.signup`、10 分）にその `pendingLogin` の行を指す値を置き、`/login` はその行で判断します。通常のログインを始めたときと callback を受けたときは、この Cookie を消します。サインアップは ID とパスワードを challenge と一緒に tolo-idp の `POST /api/signup` へ送ります。ID は空白と制御文字を含まない 50 文字まで、パスワードは 8 文字以上で 72 バイトまでです。ID が使用済みのときは、tolo-idp が 409 を返し、画面は別の ID を求めます。そのテナントのアカウントを持つ人のために、作成済みのアカウントでログインする入力にも切り替えられます。

`/login` の応答には `Content-Security-Policy: frame-ancestors 'none'` を付けて、ほかのサイトに埋め込ませません。`AUTH_MOCKING` が `enabled` のときは、`/login` は 404 を返します。

tolo-idp には login challenge がまだありません（MER-338）。それまでは、次の約束事を仮に置いています。約束事は `src/features/auth/idpLogin.ts` にまとめています。

- tolo-idp は、ログイン画面を `/login?challenge=<challenge>` で開きます。
- `POST /api/login` は issuer と同じ origin にあり、JSON の `username`、`password`、`challenge` を受け取ります。ID かパスワードが違うときは 401 を返します。
- 受け付けた後に、Discovery の `authorization_endpoint` を `challenge=<challenge>` を付けて開くと、tolo-idp は元の認可要求を続けます。

tolo-idp の `POST /api/login` の CORS では、ルートドメインの origin から Cookie を付けて送る要求を許可します。

### ログインに失敗したとき

ログインの途中で失敗すると、ルートドメインの `/auth/error` へ移ります。たとえば、ログインの開始から 10 分を過ぎたとき、引き渡しのコードが使えないとき、tolo-idp が callback にエラーを返したときです。ログインを始めたテナントのホストが分かるときは、そのホストの管理ページへのリンクを出します。リンク先は、ルートドメインの 1 階層下のホストに限ります。

`registration` トークンの認可が callback で失敗したときは、`/auth/error` ではなく、認可を始めたページへ戻します。招待の受諾では、tolo-idp が `access_denied` を返したときは招待が使えないことを、それ以外は参加できなかったことを `/invitation/accept` に出します。オンボーディングでは、テナントを作れなかったことを `/onboarding` に出します。どちらも Cookie と仮テナントの記録は消しません。

### ログアウト

管理ページのヘッダの「ログアウト」は、そのテナントのホストの `/auth/logout` へ POST します。`/auth/logout` は、`Origin` ヘッダがそのホストの origin でない要求を 403 で拒否します。受け付けると、そのホストのセッションと外部トークンを消し、tolo-idp の `end_session_endpoint` へ移ります。ほかのテナントのホストのセッションは残ります。

`end_session_endpoint` には、`id_token_hint` にセッションの ID Token を、`post_logout_redirect_uri` に `<baseURL>/auth/logged-out` を付けます。ID Token は、Refresh で tolo-idp が発行し直すたびに新しいものへ入れ替えます。tolo-idp の `console-ui` には、この URL を `post_logout_redirect_uri` として登録します。ログアウトしたテナントのホストは `state` で渡し、`/auth/logged-out` はそのホストの管理ページへのリンクを出します。

セッションがすでに切れているホストでは ID Token がないので、tolo-idp を通らずに `/auth/logged-out` へ移ります。このとき tolo-idp のログイン状態は残ります。`AUTH_MOCKING` が `enabled` のときは、ボタンを出さず、`/auth/logout` は 404 を返します。

## Docker Compose での開発環境

`compose.yaml` は Firebase エミュレータ（Firestore と Auth）、開発用の偽 IdP（`fakeidp`）、tolo-edge-bridge、Next.js の開発サーバー（`web`）を起動します。tolo-edge-bridge はすべての RPC で `event_access` トークンを検証します。`compose.yaml` は `AUTH_MOCKING` を `enabled` にするので、`web` は「認証」の節のモックで動きます。このとき `web` は、管理ページと観測デバイス管理ページからの呼び出しでは環境変数 `GRAPH_ACCESS_TOKEN`、観測ページからの呼び出しでは `OBSERVATION_ACCESS_TOKEN` のトークンを `Authorization: Bearer` で tolo-edge-bridge へ送ります。

ブラウザは、tolo-edge-bridge が発行した Firebase のカスタムトークンで Auth エミュレータにサインインしてから、シグナリング文書を読み書きします。Firebase エミュレータはこのリポジトリの `firebase-emulator/` からビルドし、同じディレクトリのセキュリティルール（tolo-edge-bridge のシグナリング文書のルールと同じもの）を適用します。ホストへは Firestore を `localhost:8080`、Auth を `localhost:9099`、Emulator UI を `http://localhost:4000` で公開します。

Service Gateway と Observation は起動しません。代わりに、`web` は環境変数 `OBSERVATION_API_MOCKING` が `enabled` のとき、Observation の手続き（端末一覧、観測地点、ハートビート、計測値の送信、観測設定の取得と保存）に Service Gateway を呼ばずに応答します。端末一覧は MSW のモックと同じサンプル（`src/mocks/fixtures/edges.ts`）で、観測デバイス管理ページには、稼働中の 2 台とオフラインの 1 台が表示されます。計測値は捨てます。観測設定はイベント種別が未設定の既定値を返し、保存した値は保持しません。シグナリングはこの切り替えの対象外で、tolo-edge-bridge を通ります。`compose.yaml` はこの変数を既定で `enabled` にします。この切り替えは `NODE_ENV` が `development` のときだけ働きます。

ホストで起動する Next.js（`pnpm dev`）では、`.env.example` のとおりこの変数を `disabled` にし、`GATEWAY_URL` の Service Gateway を呼びます。

`web` はホスト名のサブドメイン名を Service Gateway に問い合わせて、テナントの公開 ID を得ます。環境変数 `TENANT_SUBDOMAIN_MOCKING` が `enabled` のときは問い合わせず、サブドメイン名 `test` だけをテナント `0123456789abcdef` に対応させます。ほかのサブドメイン名のページは見つからない扱いになります。`compose.yaml` はこの変数を既定で `enabled` にします。`.env.example` と、e2e の `playwright.config.ts` も `enabled` にします。e2e は本番ビルドで動くので、この切り替えは `NODE_ENV` によらず働きます。

### トークンの発行

`fakeidp` を先に起動し、管理ページ用と観測ページ用の `event_access` を発行します。

```bash
docker compose up -d fakeidp
export GRAPH_ACCESS_TOKEN=$(curl -sf http://localhost:8082/token \
  -H 'Content-Type: application/json' \
  -d '{"token_use":"event_access","sub":"dev-console","client_id":"console-ui","scope":"events.read","tenant_id":"0123456789abcdef","event_id":"fedcba9876543210","ttl_seconds":86400}' \
  | jq -r .access_token)
export OBSERVATION_ACCESS_TOKEN=$(curl -sf http://localhost:8082/token \
  -H 'Content-Type: application/json' \
  -d '{"token_use":"event_access","sub":"dev-edge","client_id":"edge-page","scope":"events.report","tenant_id":"0123456789abcdef","event_id":"fedcba9876543210","ttl_seconds":86400}' \
  | jq -r .access_token)
```

`client_id` は、管理ページ用を tolo-edge-bridge の `CONSOLE_CLIENT_ID`（`console-ui`）に、観測ページ用を `EDGE_CLIENT_ID`（`edge-page`）に合わせます。tolo-edge-bridge は `client_id` からシグナリングでの役割（`console` または `edge`）を決めます。`tenant_id` と `event_id` は、開くページのテナント ID とイベント ID に合わせます。tolo-edge-bridge は 16 桁の小文字 16 進数以外の ID を拒否します。

`fakeidp` が発行するトークンの有効期限は既定で 5 分なので、`ttl_seconds` で延ばしています。`fakeidp` は起動のたびに署名鍵を作り直すため、再起動した後はトークンを発行し直します。

### 起動

```bash
docker compose up -d --build
```

ソースを編集しながら開発するときは `docker compose watch` を使います。変更したファイルは `web` のコンテナへ同期され、`package.json` や `pnpm-lock.yaml` を変更したときはイメージを再ビルドして依存関係を更新します。

`web` の依存関係（`node_modules`）と pnpm のキャッシュ、Next.js のビルドキャッシュは、名前付きボリューム（`web-node-modules`、`web-pnpm-store`、`web-pnpm-cache`、`web-next`）に保存します。コンテナやイメージを作り直しても再利用されるので、初回起動のあとは依存関係のインストールとビルドをやり直しません。ボリュームを消して初期状態から作り直すときは `docker compose down -v` を実行します。

トークンを発行し直したときは、`docker compose up -d web` で `web` を作り直します。

### 開く URL

テナントはサブドメイン名で決まります。サブドメイン名 `test` が上のトークンのテナント `0123456789abcdef` に対応します。上のトークンに対応する URL は次のとおりです。

- 管理ページ: `http://test.localhost:3000/event/fedcba9876543210/management`
- 観測デバイス管理ページ: `http://test.localhost:3000/event/fedcba9876543210/observation`
- 観測デバイスの観測ページ: `http://test.localhost:3000/event/fedcba9876543210/observation/{edgeDeviceId}`

テナントの公開 ID をホストにした URL（`http://0123456789abcdef.localhost:3000/...`）は 404 になります。

観測ページから映像を配信するには、`public/models` に人検出モデルが必要です（[人検出モデルセットアップ](docs/setup-for-detection-model.md)）。

### トレースの確認（Jaeger）

サーバー側のトレースは、環境変数 `OTEL_EXPORTER_OTLP_ENDPOINT` か `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` を設定したときだけ OTLP/HTTP で export します。どちらも未設定ならトレーシングは無効です。トレースの `service.name` は `OTEL_SERVICE_NAME` で変えられ、既定は `tolo-web` です。ヘッダ・タイムアウトなどその他の `OTEL_EXPORTER_OTLP_*` は exporter がそのまま解釈します。export する span は、Next.js が組み込みで作るもの（要求、レンダリング、`fetch` など）です。

オーバーライドファイル `compose.o11y.yaml` を重ねると、Jaeger が起動し、`web` に `OTEL_EXPORTER_OTLP_ENDPOINT` などが設定されます。

```bash
docker compose -f compose.yaml -f compose.o11y.yaml up -d --build
```

Jaeger UI は `http://localhost:16686` で開きます。止めるときは `docker compose -f compose.yaml -f compose.o11y.yaml down` を実行します。

### ESP32 カメラを観測ページにつなぐ

ESP32-S3 のファームウェア（`esp-edge-device`）は tolo-edge-bridge の Firestore
シグナリングに edge ピアとして参加する。観測ページは ESP セッションの console 役として
offer を書き、ESP の `jpeg` DataChannel を canvas 経由で映像化し、人検出を行ってから
既存の管理UI向け経路で再配信する。ESP 経路のシグナリングは両端ともポーリングである。

1. fakeidp で ESP 用の `event_access` を発行する（`client_id` は `edge-page`、
   `tenant_id` / `event_id` は観測ページを開くイベントに合わせる）。
2. ESP のシリアルコンソールで `signaling`、`cloud`、`token` を設定し、`reboot` する。
   Firestore / Auth エミュレータのホストは、ESP から到達できる PC の LAN IP を指定する
   （`127.0.0.1` は ESP 自身を指す）。手順は
   `esp-edge-device/esp_webcam/README.md` の「tolo-edge-bridge 接続」を参照する。
3. 観測ページ `http://test.localhost:3000/event/<eventId>/observation/<観測ページのedgeDeviceId>?camera=<ESPのedgeDeviceId>`
   を開き、映像ソースを開始する。
4. 観測デバイス管理ページから観測ページの edgeDeviceId を選ぶと、検出オーバーレイ付きの
   映像が管理UIに届く。

ESP の `edgeDeviceId` は 16 桁小文字 hex とする。`?camera=` を省くと従来どおりブラウザの
カメラを使う。ESP は登録・Heartbeat を持たないため、観測デバイス一覧には出ない。

観測ページは ESP セッションの console 用 Firestore トークンを使う。同じイベント内の
スタッフページに console 相当の書き込み権限が渡る点は、PoC の割り切りである。将来は
edge-bridge にカメラ専用ロールを追加するか、BFF で権限を絞る。

### スマートフォンから開く

スマートフォンなど別の端末からは、Cloudflare の Quick Tunnel が発行する HTTPS の URL で開きます。カメラと画面の常時点灯は、HTTPS か `localhost` で開いたページでしか使えません。LAN の IP アドレスを http で開いても、観測ページのカメラは起動できません。

Quick Tunnel はローカルの環境をインターネットに公開します。そのため、メール認証を必須にしています。ページを開いた人は `TUNNEL_ALLOWED_MAIL` に指定したアドレスで届くワンタイム PIN を入力して入ります。開く人にもトンネルを立てる人にも、Cloudflare のアカウントは要りません。

`.env` に次を設定します。

```bash
TUNNEL_ALLOWED_MAIL=alice@example.com,bob@example.com
```

トンネルの URL にはテナントのサブドメイン名を付けられないので、単一オリジン・固定テナントモードで動かします。トンネルで開くテナントのサブドメイン名を `SINGLE_ORIGIN_TENANT_SUBDOMAIN` に指定します。既定は `test` です。`ROOT_DOMAIN` は公開ホストですが、Quick Tunnel のホストは起動するまで分からないため、`task tunnel` が接続後に自動で設定し直します。`TUNNEL_ALLOWED_MAIL` には、許可するアドレスをカンマで区切って並べます。`*@example.com` と書くと、そのドメインのアドレスをすべて許可します。

`task tunnel` で、`compose.tunnel.yaml` を重ねて起動します。トンネルがつながると、公開 URL を表示します。起動したあとで URL を確かめるときは、`task tunnel:url` を実行します。`task` は mise で入ります。

```bash
task tunnel
```

`ROOT_DOMAIN` を自分で指定して Next.js を起動する場合（`task tunnel` を使わない場合）は、公開 URL のホスト名を `ROOT_DOMAIN` に、固定テナントを `SINGLE_ORIGIN_TENANT_SUBDOMAIN` に設定してください。`task tunnel` は 1 ホストの下でパスだけを使って `web` と Firebase エミュレータを振り分けます。

観測ページは `https://{発行された URL}/event/fedcba9876543210/observation/{edgeDeviceId}` で開きます。URL は起動のたびに変わります。トンネルを止めると、全員がアクセスできなくなります。

```bash
task tunnel:stop
```

`tunnel-proxy`（Caddy）がトンネルからの通信を Firebase エミュレータと `web` に振り分けます。HTTPS で開いたページは、ページと同じオリジンを通してエミュレータに接続します。

## テナントのイベント管理ページ

`/management` は、テナントのイベントを一覧し、作成し、アーカイブするページです。`AUTH_MOCKING` が `enabled` のとき、`web` はこのページからの呼び出しで、環境変数 `TENANT_ACCESS_TOKEN` の `tenant_access` トークンを Service Gateway（`GATEWAY_URL`）へ送ります。Service Gateway はその呼び出しを Tenant Management へ転送します。

`compose.yaml` は Service Gateway と Tenant Management を起動しません。開発では、tolo-service-gateway の compose で Service Gateway、偽 IdP、Tenant Management を起動し、Next.js はホストで起動します。tolo-service-gateway の Service Gateway は、この compose の Firestore エミュレータと同じポート 8080 を使います。そのため、2 つの compose は同時に起動できません。

### テナントとトークンの用意

tolo-service-gateway のディレクトリで、Tenant Management を含む compose を起動します。次に仮テナントを作り、所有権を取得してから、そのテナントの `tenant_access` トークンを発行します。手順の詳細は tolo-service-gateway の `docs/dev_tenant_management.md` にあります。

```bash
docker compose -f compose.yml -f compose.tm.yml up -d --build

TENANT=$(curl -sS -X POST -H 'Content-Type: application/json' -d '{"name":"acme","contractPlan":"standard"}' \
  http://localhost:8080/tolo.tenant.v1.TenantService/StartTenantRegistration)
TID=$(printf '%s' "$TENANT" | jq -r .tenant.tenantId)
CLAIM=$(printf '%s' "$TENANT" | jq -r .ownershipClaimToken)

REG=$(./scripts/dev/fakeidp-token.sh -k registration -b user-owner -s "tenant.join")
curl -sS -X POST -H 'Content-Type: application/json' -H "Authorization: Bearer $REG" \
  -d "{\"tenantId\":\"$TID\",\"ownershipClaimToken\":\"$CLAIM\",\"subdomain\":\"acme\",\"displayName\":\"Owner\"}" \
  http://localhost:8080/tolo.tenant.v1.TenantService/ClaimTenantOwnership

export TENANT_ACCESS_TOKEN=$(./scripts/dev/fakeidp-token.sh -k tenant_access -b user-owner -t "$TID" -s "tenant.read tenant.write events.read events.manage" -l 86400)
echo "$TID"
```

所有権の取得で、テナントのサブドメイン名が `acme` に、オーナーの表示名が `Owner` に決まります。サブドメイン名は後から変えられません。

トークンの `tenant_id` は、開くページのテナント ID と同じでなければなりません。違う場合は Tenant Management が呼び出しを拒否し、一覧は取得に失敗します。

### 起動と開く URL

同じシェルで、このリポジトリのディレクトリから Next.js を起動します。`NEXT_PUBLIC_API_MOCKING` が `enabled` だと API がモックに置き換わるので、ここでは `disabled` にします。サブドメイン名を Service Gateway に問い合わせるため、`TENANT_SUBDOMAIN_MOCKING` も `disabled` にします。`TENANT_ACCESS_TOKEN` を使うため、`AUTH_MOCKING` は `enabled` にします。

```bash
GATEWAY_URL=http://127.0.0.1:8080 NEXT_PUBLIC_API_MOCKING=disabled TENANT_SUBDOMAIN_MOCKING=disabled AUTH_MOCKING=enabled pnpm dev
```

`http://acme.localhost:3000/management` を開きます。`acme` は所有権の取得で決めたサブドメイン名です。

### オンボーディングページでテナントを作る

上の curl の手順の代わりに、ルートドメインのトップ（`http://localhost:3000/`）の「テナントを作成」から `/onboarding` を開いてもテナントを作れます。フォームはテナント名、サブドメイン名、オーナーの表示名を受け取ります。表示名は 64 文字までです。オーナーの ID とパスワードは、tolo-idp のサインアップで決めます（「テナントのオンボーディングと招待の受諾」の節）。

`AUTH_MOCKING` が `enabled` のときは、送信すると `web` がテナントの登録を始め、偽 IdP から `sub` が `AUTH_MOCK_USER_ID`（既定は `user-owner`）で scope が `tenant.join` の `registration` トークンを発行し、所有権を取得します。

`web` は偽 IdP の URL を環境変数 `FAKEIDP_URL` から読みます。未設定のときは `http://127.0.0.1:8082` を使います。

## テナントのメンバー管理ページ

テナント管理 `/management` の左のパネル（狭い画面では一覧の上）にある「メンバー管理」から、`/management/members` を開きます。テナント全体の招待とロールは、このページで管理します。イベント一覧の「管理」からはイベント管理 `/event/[eventId]/management` を開き、そこからイベントスタッフ管理 `/event/[eventId]/management/members` へ進みます。イベントスタッフ管理では、そのイベントにメンバーを割り当てたり、割り当てを外したりします。どちらのページも、URL を直接開く場合を含めて `tenant.read` が必要です。オーナーには自分を割り当てていないイベントも一覧に出ます。そのイベントの行には「管理」の代わりに「自分を割り当てる」が出て、押すと自分を割り当ててからイベント管理を開きます。`web` は `tenant_access` トークンを Service Gateway へ送り、Service Gateway は呼び出しを Tenant Management の RelationAdminService へ転送します。招待の作成・一覧・取り消し、テナントロールの変更、メンバーの削除は `tenant.write` を求めます。上の手順の `TENANT_ACCESS_TOKEN` はこの 2 つの scope を持ちます。

招待を作るときは、招待する人の表示名を決めます。招待で付けるテナントロールはスタッフだけです。オーナーを加えるときは、スタッフとして参加した人をメンバーの一覧からオーナーにします。画面はオーナーにする前に電話や対面など別の経路で本人に確かめるよう促し、その手がかりとして参加日時を出します。最後のオーナーをスタッフにする操作と削除する操作は Tenant Management が拒否し、画面はオーナーが 1 人以上必要であることを表示します。

メンバーの一覧の「イベントロール」から、メンバーにイベントごとのイベントロールを割り当てたり外したりできます。どちらも `tenant.write` を求めます。tolo-idp は対象のイベントのイベントロールを持つ人にだけ `event_access` を発行します（ADR-0123）。そのため、招待で参加したスタッフや、ほかの人が作ったイベントのオーナーは、イベントロールを割り当てるまでそのイベントのページを使えません。割り当てるイベントロールはメンバーのテナントロールと同じで、アーカイブ済みのイベントには割り当てられません。イベントを作った人には、Tenant Management の CreateEvent がイベントロールを付けます（MER-350 で実装中）。

招待を作ると、画面は招待 URL を一度だけ表示します。招待 URL はページを開いているテナントのホストの `/invitation` に招待トークンを付けたもので、テナントの公開 ID を含みません。

### 招待の受諾

招待 URL（`/invitation?token=<招待トークン>`）を開くと、`web` は招待トークンを、そのホストにだけ送る Cookie（`__Host-tolo.invitation`、`HttpOnly`、`Secure`、`SameSite=Lax`、30 分）に移し、招待トークンを含まない `/invitation/accept` へリダイレクトします。このリダイレクトの応答には `Referrer-Policy: no-referrer` を付けます。開発サーバーは `token=` を含む URL への要求をログに出しません。ルートドメインには招待 URL がなく、404 を返します。

`/invitation/accept` は、Cookie に招待トークンがあれば参加のボタンを出し、なければ招待 URL を開き直すよう案内します。参加のボタンを押すと、`web` はホスト名から照会したテナントの公開 ID と Cookie の招待トークンで AcceptTenantInvitation を呼びます。受諾に要る `registration` トークンの得かたと、受諾の後の移り先は、「テナントのオンボーディングと招待の受諾」の節のとおりです。招待トークンが使用済み、期限切れ、取り消し済みのときは、招待したオーナーに連絡するよう案内します。

`AUTH_MOCKING` が `enabled` のときは、参加のボタンを押すとすぐに受諾します。`registration` トークンは、オンボーディングと同じく偽 IdP から、`sub` が `AUTH_MOCK_USER_ID` で scope が `tenant.join` のものを発行します。受諾できたら Cookie を消し、`/management` へ移ります。オーナーはすでにテナントに所属しているので、受諾を試すときは `AUTH_MOCK_USER_ID` にほかの値を設定します。

## E2E 操作デモ

操作と既存テストの対応、Playwright での録画手順は [E2E 操作デモの再現と録画](e2e/README.md) を参照してください。

## 案内マップ・スタジオ

`/event/<イベント ID>/management/guide-map/edit` は、ゲスト画面の案内マップを作るページです。作業途中の地図はブラウザに一時保存し、「保存」で `graph.saveGuideMapLayout` を通して Graph Authoring に保存します。ブラウザに一時保存がなければ、Graph Authoring に保存した地図を開きます。

`NEXT_PUBLIC_API_MOCKING` が `enabled` のときは、スタジオに KCG 本館の見本（`src/mocks/fixtures/guideMapLayout.json`、ゲスト画面の案内マップと同じもの）が最初から入ります。モックで保存した地図は localStorage の `msw:saved-guide-map` に残るので、ページを開き直しても、同じホストのゲスト画面（`/event/<イベント ID>/guest`）でも同じ地図が出ます。見本に戻すときは、`msw:saved-guide-map` と、スタジオの一時保存（`guide-map-studio:book:<イベント ID>`）を消します。

スタジオは、開いたときにイベントのグラフ（グラフ編集で保存したもの）を `graph.getGraph` で取り、地図に結び付けます。モックの既定のグラフ（`PLACEHOLDER_GRAPH`）は KCG 本館の見本と合わないので、見本の場所をグラフと結び付けて試すときは、URL に `?layoutFixture=guide-map` を付けて KCG 本館のグラフに差し替えます。読み込みの失敗は、`msw:overrides`（sessionStorage）に `{"getGuideMapLayoutError":true}` か `{"getGraphError":true}` を入れると再現できます。

```sh
pnpm dev
# http://test.localhost:3000/event/test/management/guide-map/edit?layoutFixture=guide-map を開く
```

## 流れのコンソール

`/event/<イベント ID>/management/console` は、ルート図の上で混雑と流れの提案を確かめ、提案の採用、通行止めの再開、危険フラグの操作をするページです。ルートかポイントを選ぶと、その場所の提案と操作が横のパネルに出ます（狭い画面では図の下）。混雑の色はゲスト向けの `guest.getCrowd` の混雑レベル（低・中・高）で、危険の表示は危険フラグだけから決めます。

`NEXT_PUBLIC_API_MOCKING` が `enabled` のときのモックは、既定では提案も通路の状態も空で返します。URL に `?flowFixture=demo` を付けて開くと、既定のグラフ（`PLACEHOLDER_GRAPH`）に合わせた見本（`src/mocks/fixtures/flowConsole.ts`）が入り、混雑、一方通行、通行止め、危険フラグと、方向・通行止め・流入制限・迂回の提案が出ます。採用や再開はモックの中で反映され、ページを開き直すと見本に戻ります。`msw:overrides`（sessionStorage）に値を入れてあれば、見本の同じ項目よりそちらが優先されます。

```sh
pnpm dev
# http://test.localhost:3000/event/test/management/console?flowFixture=demo を開く
```

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## PWA

Tolo はオンライン専用の PWA としてインストールできます。Next.js 標準の Metadata API・Route Handler とブラウザのインストール機能を使用し、追加ライブラリは使用していません。オフライン対応、PWA 用の Service Worker、Push 通知は対象外です。

### 配信と起動

- 本番環境は HTTPS で配信してください。開発時は `http://localhost:3000` で確認できます。スマートフォンなど別端末から確認する場合は、その端末が信頼する HTTPS URL が必要です。
- 本番ビルドでは `NEXT_PUBLIC_API_MOCKING` を `enabled` に設定しないでください。既存の MSW Service Worker は開発・テスト用の API モックで、PWA のオフライン機能ではありません。
- Manifest の `id`・`scope` は `/` です。テナントのページはサブドメイン名のホストでだけ開けるので、テナントの origin は 1 つです。その origin の全ページが同じアプリ内で開きます。ルートドメインと異なるテナントは別の origin なので、それぞれの URL でインストールしてください。
- 各ページの Metadata は `/manifest.webmanifest?start={公開ページのパス}` を参照し、Manifest の `start_url` にインストールしたページを指定します。初回起動はブラウザの Cookie / localStorage の引き継ぎに依存しません。起動したいページを開いてからインストールしてください。
- 同じ origin の最後の閲覧パスも保存し、アプリが `/` から起動した場合の復帰を補助します。サイトデータを消去すると保存した復帰先は消去されますが、Manifest の起動先は維持されます。
- `/manifest.webmanifest` と PNG アイコンはテナントの内部パスへ書き換えず配信します。公開 URL は引き続き `/event/{eventId}/...` で、`/tenant/{tenantId}/...` は内部ルーティング用です。

### インストール

各ページの「アプリをインストール」ボタンから、端末とブラウザに応じた案内を開けます。

- Chrome / Edge: インストール確認画面を開ける場合は、案内内のボタンでブラウザの確認画面を開き、インストールを確定します。確認画面を開けない場合は表示されたブラウザメニューの手順に従ってください。
- iPhone / iPad: Safari の共有メニューから「ホーム画面に追加」を選び、「追加」で確定します。
- macOS Safari: 「ファイル」メニューの「Dock に追加」から追加します（対応する macOS / Safari が必要です）。
- インストールに対応しないブラウザでは、案内された対応ブラウザで同じ URL を開いてください。

ブラウザのメニュー名は OS・言語・バージョンで異なる場合があります。アプリとして起動している場合はインストールボタンを表示しません。

### アイコンの差し替え

暫定アイコンは既存の `src/app/favicon.ico` に含まれるデフォルト画像から生成しています。ブランドアイコンを用意したら、次のファイルを差し替えてください。PNG は記載の寸法を維持します。

| ファイル                      | 用途 / 寸法                  |
| ----------------------------- | ---------------------------- |
| `public/icon-192x192.png`     | Manifest / 192 × 192         |
| `public/icon-512x512.png`     | Manifest / 512 × 512         |
| `public/apple-touch-icon.png` | Apple ホーム画面 / 180 × 180 |
| `src/app/favicon.ico`         | ブラウザタブ                 |

現在のアイコンは `purpose: "any"` です。Android 用の maskable アイコンを追加する場合は、専用のセーフエリアを確保した別画像を用意して Manifest に追加してください。インストール済みのアイコン更新はブラウザ・OS の更新タイミングに依存するので、差し替え確認は再インストールでも行ってください。

### 動作確認

```bash
pnpm test --run
pnpm build
pnpm start
```

自動テストではインストール案内・ブラウザイベント・起動先復帰、Manifest の必須項目、PNG の実寸と宣言寸法、テナントのルーティングを確認します。OS が管理するインストール確認画面は実機で確認してください。

1. Chrome / Edge と Android Chrome、iPhone / iPad Safari で対象テナントのゲストページを開き、インストールボタンの案内に従って追加できることを確認します。
2. ホーム画面やアプリ一覧から起動し、ブラウザのアドレスバーがないアプリ表示と、インストールしたページからの初回起動を確認します。Cookie / localStorage が引き継がれない環境でも起動先が保たれることを確認します。
3. ゲスト、管理、グラフ編集、観測、端末別観測の各公開 URL をアプリ内で開き、画面表示・ページ遷移・オンライン API・既存操作が動作することを確認します。観測はカメラ権限と既存のモデル / API 設定も必要です。
4. ページを再読み込みしても動作し、アプリ内ではインストールボタンが非表示であることを確認します。
5. 開発者ツールの Application → Manifest でエラーがなく、ルートとテナント両方の `/manifest.webmanifest` と各アイコンが 200 で配信されることを確認します。
6. macOS Safari の Dock 追加、確認画面をキャンセルした場合、インストール非対応のブラウザでも案内が表示されることを確認します。オフライン動作は確認対象外です。

参考: [Next.js PWA ガイド](https://nextjs.org/docs/app/guides/progressive-web-apps)、[MDN: Making PWAs installable](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable)。
