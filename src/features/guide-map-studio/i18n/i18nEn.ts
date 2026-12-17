// 英語の辞書（見出し＝画面の日本語の文、値＝英語）。{name} などは差し込み。
// 見出しは画面のコードの t("…") と完全に同じ文にすること（違うと日本語のまま表示される）。
export const EN: Record<string, string> = {
  // --- 上の帯（ファイル・チェック・つなぎ・一覧） ---
  ファイル: "File",
  作り方の見本を見る: "See how-to sample",
  "案内マップの作り方の例（KCG本館）を、新しいタブで開きます。部屋・階段・エレベーターの置き方や、名前・色の付け方の参考にしてください。いまのマップはそのまま残ります":
    "Opens an example of how to make a guide map (KCG main building) in a new tab. Use it as a reference for placing rooms, stairs and elevators and for names and colors. Your current map stays as it is.",
  "書き出した地図・グラフのファイルを開きます":
    "Opens an exported map or graph file",
  "チェック（要確認 {n}件）": "Check ({n} to review)",
  "地図の物を選んで、動かしたり大きさを変えたりします。何もない所をドラッグすると、まとめて選べます。動かすとほかの物の縁やグリッドにそろうよう吸い付きます。Alt（option）を押しながら操作すると、吸い付かずに好きな位置・大きさにできます。":
    "Select items on the map to move or resize them. Drag on an empty spot to select several. Items snap to the edges of others and to the grid; hold Alt (option) while working to place or size them freely.",
  "混雑を試す（混んだときの道を確かめる）":
    "Try crowds (check the route when it’s crowded)",
  混ませる度合い: "Crowd level",
  名前の大きさ: "Name size",
  "自動（100%）": "Auto (100%)",
  "{label}を数字で入力（いまは {value}）":
    "Type a number for {label} (now {value})",
  大きさ: "Size",
  // --- 始め方のカード ---
  案内マップを作りましょう: "Let’s make a guide map",
  "まず、どこから始めるか選んでください。": "First, choose how to start.",
  ファイルを読み込む: "Import a file",
  前に書き出した地図の続きを作ります: "Continue a map you exported before",
  部屋を描く: "Draw rooms",
  名前を付ける: "Name them",
  "階段・エレベーターを置く": "Place stairs and elevators",
  // --- 共通・ヘッダー ---
  使い方: "Help",
  "知りたいことを入力（例：コピー、階段、そろえる）":
    "Search (e.g. copy, stairs, align)",
  "「{q}」に当てはまる質問がありません。別のことばで探してみてください。":
    "No questions match “{q}”. Try other words.",
  "案内マップ・スタジオ": "Guide Map Studio",
  "元に戻す（⌘Z）": "Undo (⌘Z)",
  元に戻す: "Undo",
  "やり直し（⌘⇧Z）": "Redo (⌘⇧Z)",
  やり直し: "Redo",
  "見本（KCG本館）": "Sample (KCG main building)",
  読み込む: "Import",
  書き出す: "Export",
  完了: "Done",
  保存: "Save",
  "保存中…": "Saving…",
  保存しました: "Saved",
  "保存できませんでした。通信の状態を確かめて、もう一度お試しください。":
    "Couldn't save. Check your connection and try again.",
  "tolo-web が地図を受け付けませんでした。グラフに無い階や場所を指していないか、上の「チェック」で確認してください。":
    "tolo-web didn't accept the map. Use “Check” at the top to see whether it points to floors or places that aren't in the graph.",
  "このイベントの地図を保存する権限がありません。":
    "You don't have permission to save this event's map.",
  "（tolo-web に保存していない変更があります）":
    "(There are changes not saved to tolo-web)",
  "このブラウザで作業したあとに、tolo-web へ別の地図が保存されています。保存されている地図を開きますか？（いまの作業はそのまま残ります）":
    "A different map was saved to tolo-web after your work in this browser. Open the saved map? (Your current work stays as it is.)",
  保存されている地図を開く: "Open the saved map",
  保存されている地図: "Saved map",
  "tolo-web から読み込めませんでした。": "Couldn't load from tolo-web.",
  "保存した地図やグラフが出ていない可能性があります。通信の状態を確かめて、もう一度読み込んでください。":
    "The saved map or graph may be missing. Check your connection and load again.",
  もう一度読み込む: "Load again",
  "「{name}」（{floor}）がグラフのポイントに結び付いていません":
    "“{name}” ({floor}) isn't linked to a graph point",
  閉じる: "Close",
  編集: "Edit",
  プレビュー: "Preview",
  縮小: "Zoom out",
  拡大: "Zoom in",

  // --- 道具・種類 ---
  選択: "Select",
  エリア: "Area",
  文字: "Text",
  ルート: "Route",
  "（無題）": "(Untitled)",
  新しい場所: "New place",
  テキスト: "Text",
  "地図をクリックして置く（全部の階の同じ位置に置かれます）":
    "Click the map to place it (placed at the same spot on every floor)",

  // --- フロア ---
  "ドラッグで並べ替え／ダブルクリックで名前を変更／右クリックでメニュー":
    "Drag to reorder / double-click to rename / right-click for menu",
  道案内の経路が通る階: "The route passes this floor",
  フロアを追加: "Add floor",
  フロア: "Floor",
  フロア名: "Floor name",
  名前を変更: "Rename",
  左へ移動: "Move left",
  右へ移動: "Move right",
  最後の1フロアは削除できません: "The last floor can't be deleted",
  "{name}（コピー）": "{name} (copy)",
  "「{name}」と、その階の項目を削除します。よろしいですか？":
    "Delete “{name}” and everything on that floor?",

  // --- 地図上の表示 ---
  未接続: "Not linked",
  "{floor}を表示": "Show {floor}",
  出発: "Start",
  // --- 右パネル ---
  プレビュー中: "Previewing",
  "選択中（{n}件）": "Selected ({n})",
  選択中の項目: "Selected item",
  設定: "Settings",
  別の階へコピー: "Copy to another floor",
  "{floor}へ": "To {floor}",
  "{floor}へコピー": "Copy to {floor}",
  "{floor}にはすでにあります": "Already on {floor}",
  "{floor}にコピーしました（{n}件）": "Copied to {floor} ({n})",
  複製: "Duplicate",
  削除: "Delete",
  "（{n}件）": " ({n})",
  色をまとめて変更: "Change color for all",
  色を変える: "Change color",
  大きさをそろえる: "Match size",
  幅を統一: "Same width",
  高さを統一: "Same height",
  大きさを統一: "Same size",
  通行止めにする: "Close",
  解除: "Reopen",
  "まとめて移動はドラッグ、または矢印キー（Shiftで大きく）。":
    "Drag to move them together, or use the arrow keys (Shift for bigger steps).",
  "{type}にする": "Make it {type}",
  "地図の項目をクリックすると、ここで名前・説明・色などを変えられます。":
    "Click an item on the map to edit its name, description, color and more here.",
  "わからないときは「使い方（Q&A）」を見る": "Need help? Open the Q&A",

  // --- 誘導プレビュー ---
  "階段・エスカレーター・エレベーター": "stairs, escalator or elevator",
  "経路が見つかりません。通路がふさがっているか、エスカレーターの向きが合っていない可能性があります。":
    "No route found. A passage may be blocked, or an escalator may run the wrong way.",
  "手順を押すとその階を表示します。地図上の「〜へ」の目印からも移れます。":
    "Press a step to show that floor. You can also use the “to …” markers on the map.",

  // --- 階段・エレベーターの設定 ---
  種類: "Type",
  "マークの大きさ（全部の階に反映・角のハンドルでも変更可）":
    "Mark size (applies to every floor; you can also drag the corners)",
  幅: "Width",
  高さ: "Height",
  つながる階: "Connected floors",
  "フロアタブの「＋」で階を増やすと選べます。":
    "Add floors with “+” on the floor tabs to choose them.",
  "まだ別の階とつながっていません。": "Not linked to another floor yet.",
  "チェックした階にも同じ位置に置かれます。位置がずれる場合は、その階で動かしてください。":
    "It is placed at the same spot on each checked floor. If it's off, move it on that floor.",
  向き: "Direction",
  "上り・下り": "Up & down",
  上りのみ: "Up only",
  下りのみ: "Down only",
  "上り＝フロアタブで右側の階へ進む向きです。":
    "“Up” means toward the floors on the right of the floor tabs.",

  // --- 項目の設定 ---
  名前: "Name",
  書くとタップで情報カードに表示されます:
    "If written, it appears in the info card on tap",
  外す: "Remove",
  情報カードを表示してみる: "Preview the info card",
  色: "Color",
  形: "Shape",
  文字サイズ: "Font size",

  // --- グラフ連携・混雑 ---
  なし: "None",
  "混雑：中": "Congestion: medium",
  "混雑：高": "Congestion: high",
  危険: "Danger",

  // --- 色の名前 ---
  インディゴ: "Indigo",
  "トイレ（男性）": "Restroom (men)",
  "トイレ（女性）": "Restroom (women)",
  "トイレ（男女）": "Restroom (all genders)",
  多目的トイレ: "Accessible restroom",
  飲食: "Food & drink",
  "売店・物販": "Shop & merchandise",
  自販機: "Vending machine",
  "休憩・ラウンジ": "Rest & lounge",
  "授乳室・ベビー": "Nursing & baby",
  "救護・医務室": "First aid",
  "受付・案内": "Reception & info",
  "ロッカー・クローク": "Lockers & cloakroom",
  充電: "Charging",
  喫煙所: "Smoking area",
  出入口: "Entrance & exit",
  集合場所: "Meeting point",
  "展示・催し": "Exhibits & events",
  トイレ: "Restrooms",
  "飲食・買い物": "Food & shopping",
  "休憩・サービス": "Rest & services",
  "出入口・集合": "Entrances & meeting",
  催し: "Events",
  建物の外枠: "Building outline",
  用途: "Use",
  "建物（外枠）": "Building",
  区域: "Zone",
  "建物の外枠は、中を通路の床の色で塗り、縁を壁として太く描きます（色は選べません）。":
    "A building outline is filled with the floor color and drawn with thick walls (no color to choose).",
  "区域は、芝生広場・待機列・屋外の会場など。選んだ色の線と薄い塗りで描きます。":
    "Zones are lawns, queue areas, outdoor sites and so on, drawn with the chosen color's line and a light fill.",
  "普通の部屋は「基本の色」から選びます。トイレなどの種類を選ぶと、tolo-web と同じ色とマークで表示されます":
    'Pick ordinary rooms from "Basic colors". Choosing a type such as a restroom shows it with the same color and mark as tolo-web',
  ローズ: "Rose",
  アンバー: "Amber",
  "基本（グレー）": "Basic (gray)",
  "基本（藍色）": "Basic (indigo)",
  エメラルド: "Emerald",
  スカイ: "Sky",
  バイオレット: "Violet",
  基本の色: "Basic colors",
  スレート: "Slate",

  // --- マップのタブ・新規作成・書き出す選択 ---
  新規作成: "New",
  "白紙のマップを新しいタブで作ります（いまのマップはそのまま残ります）":
    "Create a blank map in a new tab (your current map stays)",
  マップのタブ: "Map tabs",
  マップ名: "Map name",
  "マップ{n}": "Map {n}",
  新しいマップのタブを追加: "Add a new map tab",
  最後の1つのタブは削除できません: "The last tab can't be deleted",
  "新しいタブ「{name}」で開きました": "Opened in a new tab “{name}”",
  "どのマップを書き出しますか？": "Which map do you want to export?",
  "選んだタブのマップを1つのファイルとして保存します。":
    "The map in the chosen tab is saved as one file.",
  "{f}フロア・{n}件": "Floors: {f} · Items: {n}",
  表示中: "Current",
  確認: "Confirm",
  お知らせ: "Notice",
  キャンセル: "Cancel",

  // --- 固定・探す・チェック・見比べる・印刷・保存の失敗 ---
  "固定しているので消せません。固定を外してください":
    "It's locked, so it can't be deleted. Unlock it first.",
  チェック: "Check",
  "全部の階を1ページずつ印刷します（PDF にも保存できます）":
    "Print every floor, one per page (you can also save as PDF)",
  印刷: "Print",
  "ブラウザに保存できませんでした。": "Couldn't save in the browser.",
  "名前で探す（⌘F）": "Find by name (⌘F)",
  名前で探す: "Find by name",
  見つかりませんでした: "No matches",
  固定中: "Locked",
  固定を外す: "Unlock",
  固定する: "Lock",
  "タブ「{name}」を削除しました": "Deleted tab “{name}”",
  書き出す前のチェック: "Check before export",
  "確認しています…": "Checking…",
  "問題は見つかりませんでした。": "No problems found.",
  念のため: "FYI",
  このまま書き出す: "Export anyway",
  "固定する（動かないようにする）": "Lock (prevent moving)",
  "固定中（押すと外す）": "Locked (press to unlock)",

  // --- 全体表示・保存ポイント ---
  全体を表示: "Fit to view",
  "読み込んでいます…": "Loading…",
  新しいタブで開く: "Open in new tab",
  この状態に戻す: "Restore",
  たった今: "Just now",
  "{n}分前": "{n} min ago",
  "{n}時間前": "{n} h ago",
  "{n}日前": "{n} days ago",
  "{time}の状態に戻しました（⌘Z で取り消せます）":
    "Restored the state from {time} (undo with ⌘Z)",
  "{name}（{time}）": "{name} ({time})",
  // --- 選択を外す ---
  "選択を外す（Esc）": "Deselect (Esc)",
  選択を外す: "Deselect",
  // --- 履歴（残す・削除・確認）・誘導プレビューのリセット ---
  "名前（任意）例：案A・入口を広げる前":
    "Name (optional), e.g. Plan A / before widening the entrance",
  "（名前なし）": "(No name)",
  削除する: "Delete",
  "目的地・混雑の試しを、はじめの状態に戻します（出発＝現在地はそのまま）":
    "Clear the destination and congestion trials (Start = current location stays)",
  リセット: "Reset",
  // --- 保存ポイント ---
  保存ポイント: "Save points",
  "いまの地図を保存ポイントにしたり、保存ポイントの状態に戻したりします":
    "Save the current map as a save point, or go back to one",
  "保存ポイントを作れませんでした。": "Couldn't create the save point.",
  "保存ポイント「{name}」を作りました": "Created save point “{name}”",
  "保存ポイントを作りました（名前は「保存ポイント」の一覧で付けられます）":
    "Created a save point (you can name it in the Save points list)",
  "名前を変えられませんでした。": "Couldn’t rename it.",
  "マスを押すと「{level}」で混ませます": "Click a cell to make it “{level}”",
  名前を変える: "Rename",
  "「{name}」に戻す前": "Before restoring “{name}”",
  "いまの地図に名前を付けて保存しておき、あとでその状態に戻せます。案を試す前などに作っておくと安心です。このブラウザの中だけに残り、ページを開き直しても使えます。":
    "Save the current map with a name and go back to that state later. Handy before trying out an idea. Save points stay in this browser only and remain after reopening the page.",
  保存ポイントの名前: "Save point name",
  いまの状態を保存: "Save current state",
  "まだ保存ポイントがありません。名前を入れて「いまの状態を保存」を押すと作れます。":
    "No save points yet. Enter a name and press “Save current state”.",
  "いまの地図が、この状態に置き換わります。いまの地図を残しておきたいときは「保存してから戻す」を選んでください（戻した直後なら ⌘Z でも取り消せます）。":
    "Your current map will be replaced with this state. To keep your current map, choose “Save, then restore” (right after, ⌘Z also undoes it).",
  "この保存ポイントを削除します。削除すると元に戻せません。":
    "Delete this save point? This can't be undone.",
  保存せずに戻す: "Restore without saving",
  保存してから戻す: "Save, then restore",
  この保存ポイントを削除: "Delete this save point",
  // --- 名前のかぶり・階の並び ---
  "{name}（コピー{n}）": "{name} (copy {n})",
  "階の並びを変えました。エスカレーターの上り・下りは並びで決まるので、向きを確かめてください":
    "Floor order changed. Escalator up/down depends on the order, so check their directions.",
  // --- ほかの階を重ねる・全体図・一覧 ---
  受付: "Reception",
  全体図: "Overview map",
  "全体図（押すとその場所へ移動）": "Overview map (press to go there)",
  一覧: "List",
  場所の一覧: "Places",
  "名前・色はここで直せます。「表示」でその場所へ移動します。":
    "Edit names and colors here. “Show” takes you to the place.",
  階で絞り込む: "Filter by floor",
  すべての階: "All floors",
  名前で絞り込む: "Filter by name",
  名前がないものだけ: "Only items without a name",
  "{n}件": "{n} items",
  階: "Floor",
  当てはまる場所がありません: "No matching places",
  表示: "Show",
  "保存できる量を超えています。このまま閉じると最後の変更が消えます。「書き出す」でファイルに保存するか、使っていないタブを減らしてください。":
    "This exceeds the space the browser allows. If you close now, your latest changes will be lost. Save a file with “Export”, or remove unused tabs.",
  // --- 定規・座標 ---
  定規: "Rulers",
  位置: "Position",
  "位置（左上）": "Position (top-left)",
  // --- 新規作成（建物／会場） ---
  // --- 道具の名前（用途で呼ぶ） ---
  "部屋・区画": "Room",
  丸い区画: "Round room",
  "目印（ピン）": "Marker",
  範囲: "Zone",
  "階段・EV": "Stairs/EV",
  四角い区画: "Rectangular",
  目印: "Marker",
  "階段・EVとして使うのをやめて、普通の{shape}に戻す":
    "Stop using as stairs/EV (back to a plain {shape})",
  "{floor}から別の階へ移れる{what}がありません。道具の「階段・EV」で置き、つながる階を選んでください。":
    "There is no {what} to leave {floor}. Place one with the “Stairs/EV” tool and choose the floors it connects.",
  "範囲を「通行止め」にすると、その道は避けて再計算します。":
    "Set a zone to “Closed” and the route will avoid it.",
  "真ん中に目印（ピン）を表示": "Show a marker in the center",
  通行止め: "Closed",
  "通行止め（ここは避けて案内）": "Closed (routes avoid it)",
  // --- tolo-web のグラフ・混雑を避けて誘導 ---
  つなぎ: "Links",
  "混雑を避けて誘導（プレビュー）": "Crowd-avoiding guidance (preview)",
  "名前のある場所を2つ以上置くと、お客さんの画面と同じように、混雑を避けて目的地へ誘導する道を試せます。":
    "Place two or more named places to try guidance that avoids crowds, just like the visitors’ screen.",
  "お客さんの現在地は、読み取った QR コードの場所が先です。分からないときに、ここで選んだ場所が現在地になります。":
    "The visitors’ current location comes from the scanned QR code first. When it's unknown, the place chosen here is used.",
  すべて外す: "Clear all",
  "地図のどれとも結び付いていないので、道には影響しません":
    "Not linked to anything on the map, so it doesn't affect the route",
  "ルート（通路）": "Routes (passages)",
  混雑の度合い: "Crowd level",
  "危険な所を通らないと行けないため、その道を案内しています。":
    "The only way passes a dangerous spot, so that route is shown.",
  "混雑を避けた道に変えて案内しています。灰色の点線は、混雑が無いときの道です。":
    "Guiding along a route that avoids the crowd. The gray dotted line is the route without crowds.",
  "混んでいる所を通らない道なので、そのまま案内しています。":
    "The route doesn't pass crowded spots, so it stays the same.",
  "（結び付けない）": "(Not linked)",
  "グループ {g}・ポイント {p}・ルート {r}":
    "Groups {g} · Points {p} · Routes {r}",
  グラフを読み直す: "Reload graph",
  グラフを読み込む: "Load graph",
  "階（グループ）": "Floors (groups)",
  "ポイント（場所）": "Points (places)",
  結び付いていないものだけ: "Only unlinked",
  "選んでいる物：{name}": "Selected: {name}",
  地図の物を選んでいません: "Nothing selected on the map",
  未設定: "Not set",
  ポイント: "Point",
  結び付いている地図の物: "Linked map items",
  当てはまるものがありません: "No matches",
  "なし（ここが混んでも避けられません）":
    "None (can't be avoided when crowded)",
  結び付きを外す: "Unlink",
  先に地図の物を選んでください: "Select something on the map first",
  ルートは範囲か線に結び付けます: "Routes are linked to zones or lines",
  選んでいる物に結び付ける: "Link to selected",
  混雑とのつなぎ: "Crowd link",
  "決めていないと、お客さんの画面では「{name}」が現在地になります。":
    "If not set, “{name}” becomes the current location on the visitors’ screen.",
  ここにする: "Use this",
  // --- 混雑を試す（階段・EV をまとめて） ---
  台: "",
  基: "",
  か所: "",
  "{type}{n}{unit}": "{n} × {type}",
  "{name} ほか{n}件": "{name} + {n} more",
  地図に無し: "not on map",
  "階段・エレベーター：マスを押すと、その台のその階だけ混みます。名前を押すとその台の全部の階、階を押すとその階の全部の台をまとめて混ませます。":
    "Stairs & elevators: press a cell to crowd that one on that floor only. Press a name for all its floors, or a floor for everything on that floor.",
  "{floor}の全部の台": "Everything on {floor}",
  "{name}の全部の階": "{name} on all floors",
  "{name}（{floor}）": "{name} ({floor})",
  // --- 道具（左の縦の並び）・右の設定（基本／くわしい設定） ---
  道具: "Tools",
  くわしい設定: "Advanced settings",
  表示する文字: "Text to show",
  "例：受付・101教室・売店": "e.g. Reception, Room 101, Shop",
  "名前を入れると、地図に表示され、お客さんが目的地に選べます":
    "With a name, it shows on the map and visitors can choose it as a destination",
  説明: "Description",
  "ドラッグして、部屋や売り場を描きます。部屋どうしのすき間が、お客さんの通る道になります。":
    "Drag to draw rooms or shops. The gaps between rooms become the paths visitors walk.",
  "ドラッグして、丸い形の区画（ブース・広場など）を描きます。":
    "Drag to draw a round area (booth, plaza, etc.).",
  "クリックした所に目印を置きます。入口・案内所など、部屋ではない場所に使います。":
    "Click to place a marker. Use it for places that aren’t rooms, like entrances or info desks.",
  "ドラッグして範囲を囲みます。待機列の場所、通行止めにする所、建物全体などを示すのに使います。":
    "Drag to outline a zone, such as a queue area, a closed spot, or the whole building.",
  "クリックした所に文字を置きます。建物名や「本館」などの見出しに使います。":
    "Click to place text, for headings like a building name.",
  "クリックした所に階段・エスカレーター・エレベーターを置きます。全部の階の同じ位置に置かれます。":
    "Click to place stairs, an escalator or an elevator. It’s placed at the same spot on every floor.",
  // --- 作業場のレイアウト ---
  "部屋・目印を表で見て、名前や色を直す":
    "See rooms & markers in a table and fix names/colors",
  選んでいる物の色も変わります: "The selection’s color changes too",
  "お客さんから見た表示（プレビュー）": "As visitors see it (preview)",
  "右の設定を出す（\\）": "Show the side panel (\\)",
  右の設定を出す: "Show the side panel",
  右の設定: "Side panel",
  誘導: "Guidance",
  "右の設定をしまう（\\）": "Hide the side panel (\\)",
  右の設定をしまう: "Hide the side panel",
  "お客さんから見たときの表示です。説明を書いた項目は、タップすると説明が出ます。戻るときは地図の上の「編集」を押します。":
    "This is how visitors see the map. Tap an item with a description to see it. Press “Edit” above the map to go back.",
  // --- チェックの文（何が・どうする・どこへ） ---
  "ファイルを読み込めませんでした。この画面で書き出した案内マップか、グラフ（.json）を選んでください。":
    "Couldn't read the file. Choose a guide map exported from this studio, or a graph (.json).",
  "グラフを読み込めませんでした。グラフ編集で作ったグラフ（.json）を選んでください。":
    "Couldn't read the graph. Choose a graph (.json) made in the graph editor.",
  "「{name}」（{floor}）へたどり着けません": "Can't reach “{name}” ({floor})",
  "現在地「{from}」から行ける道がありません。部屋・区画どうしのすき間が狭すぎないか、通路がふさがれていないか確かめてください。":
    "There’s no path from the current location “{from}”. Check that the gaps between rooms aren’t too narrow and that no passage is blocked.",
  その場所を表示: "Show the place",
  お客さんの現在地が決まっていません:
    "The visitors’ current location isn’t set",
  "QR コードの場所が分からないとき、どこから案内を始めるかを「誘導」の「現在地」で選んでください。":
    "Choose where guidance starts when the QR code location is unknown, in “Current location” on the Guidance tab.",
  "「現在地」を開く": "Open “Current location”",
  "名前のない目印があります（{floor}）": "A marker has no name ({floor})",
  "名前が無いと、お客さんが目的地として選べません。名前を入れるか、要らなければ消してください。":
    "Without a name, visitors can’t choose it as a destination. Give it a name, or delete it if it isn’t needed.",
  その目印を表示: "Show the marker",
  "「{name}」（{floor}）が、ほかの階とつながっていません":
    "“{name}” ({floor}) isn’t linked to other floors",
  "この階段・エレベーターでは別の階へ移れません。右の「つながる階」で、行き来できる階に印を付けてください。":
    "These stairs/elevator can’t take visitors to another floor. Check the floors it connects in “Connected floors” on the right.",
  "{floor}へ行ける階段・エレベーターがありません":
    "No stairs or elevator lead to {floor}",
  "ほかの階からこの階へ案内できません。道具の「階段・EV」で置いてください。":
    "Visitors can’t be guided to this floor from other floors. Place one with the “Stairs/EV” tool.",
  その階を表示: "Show the floor",
  "「{a}」と「{b}」が重なっています（{floor}）":
    "“{a}” and “{b}” overlap ({floor})",
  "2つを選んで表示": "Select both and show",
  "{floor}には、まだ何も置かれていません": "Nothing is placed on {floor} yet",
  "使わない階なら、消してもかまいません。":
    "If you don’t use this floor, you can delete it.",
  "混雑の情報と、まだつながっていません": "Not linked to crowd info yet",
  "グラフ（グラフ編集で作ったもの）を読み込むと、混んでいる所を避けた案内を確かめられます。":
    "Load the graph (made in the graph editor) to check guidance that avoids crowds.",
  "「つなぎ」を開く": "Open “Links”",
  "{floor}が、グラフのどの階か決まっていません":
    "{floor} isn’t matched to a floor in the graph",
  "決めないと、お客さんの画面でこの階が正しく出ません。「つなぎ」の「階」で選んでください。":
    "Otherwise this floor won’t appear correctly on the visitors’ screen. Choose it under “Floors” in “Links”.",
  "「つなぎ」の階を開く": "Open floors in “Links”",
  "「{name}」の結び付け先が、グラフに見つかりません":
    "The link of “{name}” isn’t in the graph",
  グラフと地図を結び付ける: "Link the map to the graph",
  "グラフの階（グループ）": "Floor in the graph (group)",
  "決めないと、お客さんの画面でこの階が正しく出ません":
    "Otherwise this floor won’t appear correctly on the visitors’ screen",
  "お客さんの画面と同じ計算で、混んでいる所を避けて目的地へ誘導する道を出します。":
    "Shows the route that avoids crowded spots, calculated the same way as the visitors’ screen.",
  "まだグラフがありません。グラフ編集で作ったグラフ（.json）を読み込んでください。":
    "No graph yet. Load a graph (.json) made in the graph editor.",
  直してください: "Fix this",
  // --- チェック（3 段階・指摘を非表示・場所に印を付ける）・右の設定のたたみ・グリッド線・マークの大きさ ---
  チェックに戻る: "Back to Check",
  "OK（このままでよい）": "OK (leave it as is)",
  "階段・EVとして使う": "Use as stairs / elevator",
  グリッド線: "Grid lines",
  "拡大率を100%に戻す（いまは {n}%）": "Reset zoom to 100% (now {n}%)",
  確認してください: "Please check",
  "「{title}」の指摘を非表示にする": "Hide the note “{title}”",
  指摘を非表示: "Hide this",
  "非表示にした指摘（{n}件）": "Hidden notes ({n})",
  "「{title}」の指摘を表示に戻す": "Show the note “{title}” again",
  表示に戻す: "Show again",
  マークの大きさ: "Mark size",
  "ふつう（100%）": "Normal (100%)",
  "選んだ階の同じ位置にコピーします。":
    "Copies to the same position on the floor you choose.",
  "選ぶと、全部の階の同じ位置に置かれます。":
    "Once chosen, it is placed at the same position on every floor.",
  "グラフが作り直された可能性があります。上の「つなぎ」で、ポイントを選び直してください。":
    "The graph may have been rebuilt. Choose the point again in Links at the top.",
  "グラフが作り直された可能性があります。上の「つなぎ」で、ルートを選び直してください。":
    "The graph may have been rebuilt. Choose the route again in Links at the top.",
  "重なっていると、その間を通る道が作れなかったり、押しにくくなったりします。わざと重ねているときは「指摘を非表示」で消せます。":
    "When items overlap, no route can pass between them and they are harder to click. If you overlapped them on purpose, press “Hide this” to hide it.",
  "気になる所が{n}件あります。「その場所を表示」で、地図の上の場所に印が付きます。意図してそうしている所は「指摘を非表示」で消せます。":
    "{n} things to look at. “Show the place” marks the spot on the map. Press “Hide this” for anything you did on purpose.",
  // --- グラフへの自動の結び付け ---
  "グラフを読み込みました（グループ {g}・ポイント {p}・ルート {r}）。名前の同じ {n} か所を自動で結び付けました":
    "Graph loaded ({g} groups, {p} points, {r} routes). Linked {n} places with matching names automatically.",
  "お客さんの画面は、混雑の情報をグラフのポイント・ルートごとに受け取り、結び付いた地図の場所・範囲を避けて案内します。階・階段・エレベーターなどは、名前の同じポイントに自動で結び付きます。自動で決まらなかった物だけ、地図の物を選んでからここで結び付けてください。":
    "The visitors’ screen receives crowd info per graph point and route, and guides around the linked places and zones on the map. Floors, stairs, elevators and so on link automatically to points with the same name. Only for items that couldn’t be linked automatically, select the item on the map and link it here.",
  "名前の同じポイントが無いか、いくつもあって、自動で結び付けられませんでした。階段・エレベーターは混雑を避けて階をまたぐのに使うので、上の「つなぎ」で選んでください。":
    "It couldn’t be linked automatically (no point with the same name, or more than one). Stairs and elevators are used to change floors while avoiding crowds, so choose a point in Links at the top.",
  // --- 部品の読み上げ用の名前（タブ・メニュー・切り替え） ---
  マップのタブのメニュー: "Map tab menu",
  階のタブのメニュー: "Floor tab menu",
  階のタブ: "Floor tabs",
  置く種類: "Kind to place",
  表示の切り替え: "View mode",
  結び付けるもの: "What to link",
  "{floor}の結び付け先": "Link target for {floor}",
  選んでいる物のメニュー: "Menu for the selected items",
  知りたいことを入力: "What do you want to know?",
  // --- 位置・案内から外す ---
  "形・目印（ピン）": "Shape and pin",
  "（定規と同じ座標）": "(same coordinates as the rulers)",
  案内から外す: "Exclude from guidance",
  "案内から外しています（押すと案内に戻す）":
    "Excluded from guidance (press to include again)",
  案内から外しています: "Excluded from guidance",
  "地図には出しますが、お客さんの目的地には出しません。誘導のプレビューとチェックでも使いません。":
    "Shown on the map, but not offered to guests as a destination. Also left out of the route preview and the check.",
  "使っていない教室・テナント募集中など、案内したくない場所に使います。":
    "Use this for places you do not want to guide guests to, such as unused classrooms or vacant tenant spaces.",
  // --- まとめて変える ---
  "名前（{n}件まとめて）": "Name ({n} items at once)",
  "{items}は、選んだ物で同じときだけまとめて変えられます（いまは違います）。":
    "{items} can be changed at once only when the selected items share the same value (they differ now).",
  // --- グループ（並んだエレベーターなど） ---
  グループ: "Group",
  "グループにしました（{n}つ）": "Grouped ({n})",
  グループを解きました: "Ungrouped",
  "グループ：{type} {n}つ": "Group: {n} × {type}",
  "グループ：{n}つ": "Group: {n}",
  "まとめて動かせます。名前・種類・大きさなどの設定は、1 つを選んで変えると全部に反映されます。":
    "You can move them together. To change the name, type, size and so on, select one; the change applies to all of them.",
  "名前・種類・つながる階・大きさ・色・つなぎ（グラフとの結び付け）などは、グループの全部にまとめて反映します。位置は 1 つずつ変えられます。":
    "The name, type, connected floors, size, color, graph link and so on apply to the whole group. Positions can be changed one at a time.",
  "グループは編集のためだけの印で、保存してもお客さんの画面には出ません。":
    "Groups are only for editing. They are not shown on the guest screen, even after saving.",
  まとめて選ぶ: "Select all in group",
  グループを解く: "Ungroup",
  "グループにする（設定をまとめる）": "Group (edit settings together)",
  "並んだエレベーターなどをまとめて、名前・種類・大きさなどを一緒に変えられるようにします。保存してもお客さんの画面には出ません。":
    "Group side-by-side elevators and the like so you can change their name, type, size and so on together. Not shown on the guest screen, even after saving.",
  // --- ダイアログの説明・右クリックメニュー ---
  この画面について: "About this screen",
  案内に戻す: "Include in guidance",
  "tolo-web に保存（⌘S）": "Save to tolo-web (⌘S)",
  // --- 階を外枠ごと足す ---
  外枠を引き継いで階を追加: "Add a floor with this outline",
  "外枠を引き継いで {name} を追加しました":
    "Added {name} with the building outline",
  "この階の外枠を引き継いで、階を追加": "Add a floor with this floor’s outline",
  "この階には建物の外枠がありません。範囲を描いて、用途を「建物（外枠）」にすると使えます。":
    "This floor has no building outline. Draw a zone and set its use to “Building (outline)” to use this.",
  "建物の外枠だけを写した階を足します。部屋などは写しません（階段・エレベーターは「＋」と同じく置かれます）。":
    "Adds a floor with only the building outline copied. Rooms are not copied (stairs and elevators are placed just like with “+”).",
  // --- マップのタブの整理 ---
  マップのタブを整理: "Organize map tabs",
  "いらないタブを選んで、まとめて削除できます。全部は削除できません（1 つは残します）。":
    "Select the tabs you don’t need and delete them together. You can’t delete all of them (one stays).",
  すべて選ぶ: "Select all",
  "{n}件を選択中（全{total}件）": "{n} selected (of {total})",
  "全部のタブは削除できません。1 つは残してください。":
    "You can’t delete every tab. Keep at least one.",
  "選んだタブを削除（{n}件）": "Delete selected tabs ({n})",
  "次の {n}件のタブを削除しますか？": "Delete these {n} tabs?",
  "削除したタブは元に戻せません。必要なら、先に「書き出す」でファイルに残してください。":
    "Deleted tabs can’t be restored. If needed, save them to a file with “Export” first.",
  "削除する（{n}件）": "Delete ({n})",
  "{n}件のタブを削除しました": "Deleted {n} tabs",
  // --- 範囲だけの色 ---
  範囲の色: "Zone color",
  "部屋・目印の色とは別の、範囲だけの色です。中の部屋や目印と見分けやすくなります。":
    "Colors just for zones, separate from room and marker colors, so the rooms and markers inside stay easy to tell apart.",
  "緑（芝生・広場）": "Green (lawn, plaza)",
  "青緑（水辺・休憩）": "Teal (waterside, rest)",
  "青（会場・ゾーン）": "Blue (venue, zone)",
  "だいだい（待機列）": "Orange (queue)",
  "桃（催し・ステージ）": "Pink (event, stage)",
  "石色（そのほかの区域）": "Stone (other zones)",
  // --- チェックのまとまり・混雑とのつなぎ ---
  グラフ: "Graph",
  グラフの階との結び付け: "Links to graph floors",
  ほかの階とつながっていない階: "Floors not connected to other floors",
  何も無い階: "Empty floors",
  "ほかの階とつながっていない階段・エレベーター":
    "Stairs and elevators not connected to other floors",
  "グラフに無い階段・エレベーター": "Stairs and elevators not in the graph",
  結び付け先がグラフに無い物: "Items linked to something not in the graph",
  結び付け先がグラフに無い通路: "Paths linked to something not in the graph",
  行けない場所: "Places that can’t be reached",
  現在地: "Current location",
  名前のない場所: "Places without a name",
  "重なっている部屋・区画": "Overlapping rooms",
  "ポイント・ルートは全部、地図と結び付いています。":
    "All points and routes are linked to the map.",
  "地図と結び付いていないもの：ポイント {p}件・ルート {r}件（ここが混んでも避けられません。意図して結び付けないものもあります）":
    "Not linked to the map: {p} points, {r} routes (guidance can’t avoid crowds there; some may be left unlinked on purpose)",
  結び付いていないものを見る: "See unlinked items",
  // --- 保存ポイントに戻す・保存の状態・表示の切り替え ---
  "いまの地図を保存ポイントにできなかったため、戻していません（いまの地図はそのままです）。もう一度試すか、保存せずに戻すかを選んでください。":
    "The current map couldn’t be saved as a save point, so nothing was restored (your current map is unchanged). Try again, or restore without saving.",
  "もう一度、保存してから戻す": "Try again: save, then restore",
  未保存: "Unsaved",
  "表示の切り替え（グリッド線・定規・全体図）":
    "Display options (grid, rulers, overview)",
  // --- 始め方のカード ---
  白紙から作る: "Start from a blank map",
  "校舎・ビルでも、屋外の会場でも。1つ目の階から描き、階はあとから足せます":
    "A school, a building or an outdoor site. Draw the first floor; add floors later.",
  // --- 作り方の見本 ---
  "これは作り方の見本です。このまま保存すると、お客さんの画面に KCG本館の地図が出ます。保存しますか？":
    "This is a how-to sample. Saving it shows the KCG main building map on the visitors' screen. Save anyway?",
  "これは作り方の見本です。書き出したファイルを tolo-web に読み込むと、お客さんの画面に KCG本館の地図が出ます。書き出しますか？":
    "This is a how-to sample. If the exported file is loaded into tolo-web, visitors will see the KCG main building map. Export anyway?",
  // 作り方のカード（見本のタブで、物にカーソルを合わせたとき）
  "作り方：{title}": "How it’s made: {title}",
  "左の「範囲」（A）で、建物の形の角を順に押してなぞります":
    "With Area (A) on the left, click the corners of the building in turn",
  "右の設定の「用途」で「建物（外枠）」を選びます":
    "Under Use in the settings on the right, choose Building (outline)",
  "中が通路の床の色になり、縁が壁として太く描かれます":
    "The inside gets the corridor floor color and the edge is drawn as a thick wall",
  通行止めの区域: "Closed zone",
  "左の「範囲」（A）で、角を順に押して形をなぞります":
    "With Area (A) on the left, click the corners in turn",
  "右の設定の「用途」で「区域」を選び、「範囲の色」を選びます":
    "Under Use on the right, choose Zone, then pick an area color",
  "「通行止め」にチェックすると、道案内はここを避けます":
    "Check Closed and guidance avoids it",
  "左の「文字」（T）で、書きたい所を押して文字を入れます":
    "With Text (T) on the left, click where you want it and type",
  "階の見出しなど、目的地ではない文字に使います":
    "Use it for floor headings and other text that isn’t a destination",
  線: "Line",
  "道や順路を、線で描いています": "A road or route drawn as a line",
  "左の「階段・EV」（E）で置き、右の設定の「種類」で「{kind}」を選びます":
    "Place it with Stairs/EV (E) on the left, then choose {kind} under Type on the right",
  "「つながる階」で、同じ位置に置く階を選びます（この{kind}は {floors}）":
    "Under Connected floors, choose the floors to place it on at the same spot (this one: {floors})",
  "お客さんの道案内で、階を移る所になります。混雑の情報と結び付けると、混んでいるときは避けて案内します":
    "Guidance uses it to change floors. Link it to crowd data and guidance avoids it when it’s crowded",
  "現在地（{name}）": "Current location ({name})",
  "左の「目印（ピン）」（P）で置いて、名前を付けます":
    "Place it with Marker (pin) (P) on the left and name it",
  "右の「誘導」タブの「現在地」でこの場所を選ぶと、QR コードが分からないときの出発地になります":
    "Choose it as Current location in the Guidance tab on the right: it becomes the start when the QR code isn’t known",
  "案内から外した場所（{name}）": "Place left out of guidance ({name})",
  "左の「部屋・区画」（R）でドラッグして描き、名前を付けます":
    "Drag with Room/section (R) on the left and name it",
  "右の設定の「案内から外す」を押します。地図には出ますが、お客さんの目的地には出ません（使っていない教室など）":
    "Press Leave out of guidance on the right. It stays on the map but isn’t offered as a destination (unused classrooms, etc.)",
  "左の「丸い区画」（C）でドラッグして描き、名前を付けます":
    "Drag with Round section (C) on the left and name it",
  "{name}（種類の色）": "{name} (kind color)",
  "右の設定の「色」で「{kind}」を選びます":
    "Under Color on the right, choose {kind}",
  "お客さんの画面でも、同じ色とマークで出ます":
    "Visitors see the same color and mark",
  部屋: "Room",
  "名前を付けると、地図に名前が出て、お客さんが目的地に選べます":
    "Once named, the name shows on the map and visitors can choose it as a destination",
  "普通の部屋は「基本の色」のままでかまいません。トイレなどは、色で種類を選びます":
    "Ordinary rooms can keep a basic color. For toilets and the like, choose the kind by color",
  保存する: "Save",
  // --- マップのタブの × ---
  "「{name}」のタブを削除": "Delete the “{name}” tab",
  "「{name}」のタブを削除します。よろしいですか？":
    "Delete the “{name}” tab? This removes the map in it.",
  // --- 説明のチップ（ⓘ） ---
  "{label}の説明": "About {label}",
  グループにする: "Group",
  "階段・エレベーター": "Stairs and elevators",
};
