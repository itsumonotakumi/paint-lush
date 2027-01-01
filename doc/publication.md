# ペイントラッシュ！の公開と計測

本番URLは https://paintrush.takumilab.jp/ 。静的ページは scripts/site.ts で生成する。ゲーム本体の入口は /play/ 。英語の案内は /en/ にあり、試合中の表示は日本語。

## 本番ビルド

Cloudflare Workers Builds または Wrangler を呼び出す環境に以下の公開用の値を設定する。実行時の Worker の変数ではなく、ビルド時の環境変数を使用する。認証用の秘密鍵やトークンは入れない。

| 環境変数 | 取得元 |
| --- | --- |
| GA4_MEASUREMENT_ID | Google アナリティクスの「管理」→「データ ストリーム」で対象ドメインを選び、G- で始まる測定IDを確認 |
| GOOGLE_SITE_VERIFICATION | Search ConsoleのURLプレフィックスの「HTML タグ」にあるcontent値。ドメインプロパティをDNSで確認済みの場合は不要 |
| BING_SITE_VERIFICATION | Bing Webmaster Toolsのメタタグ認証で表示されるcontent値 |

未設定のタグは出力されない。所有権の確認後も確認用タグは維持する。GA4は本番ホストでユーザーが許可した場合のみ起動し、広告関連の同意は拒否のままにする。未同意の訪問は集計に含まれない。

```sh
npm ci --ignore-scripts
npm run build -- --base=/
node scripts/check-site.mjs
npx wrangler@4.177.0 deploy
```

wrangler.jsonc のビルドコマンドで再ビルドするため、上記の変数はデプロイまで維持する。既存のWorkerとDNSに競合がないことを確認してから実行する。

## 公開後

1. HTTPSでトップ、/play/、/guide/、/tips/、/mobile/、/en/、/robots.txt、/sitemap.xml、/og-paint-rush.png を確認。トップのソースには紹介文があり、ゲーム用のJavaScriptは /play/ にのみあることを確認する。
2. Search ConsoleのURLプレフィックスで所有権を確認し、https://paintrush.takumilab.jp/sitemap.xml を送信。Bingでも同じURLを送信する。サイトマップにはゲームを起動する専用ページを除く21ページが入る。
3. トップで計測を許可し、GA4のリアルタイムで page_view、play_click、match_start、match_complete を確認する。試合イベントは色取り合戦のみ。練習とチュートリアルは除外する。成績とプレイヤー名はイベントに加えない。
4. プレイ開始率はトップを閲覧したセッションのうち match_start があった割合とし、play_click までの割合と分けて見る。再訪はユーザー維持率、検索流入はSearch Consoleのクエリとページを照合する。

## 検索から試合開始までの確認

| 検索語 | 最初に案内したいページ | ページで答えること |
| --- | --- | --- |
| 陣取りゲーム 無料 | / | 無料で遊べる条件、CPU戦、勝敗の決まり方 |
| 色塗りゲーム ブラウザ | /guide/ | 試合動画、塗り返し、インク補充 |
| インクバトル 無料 | / と /tips/ | プレイ開始、残り時間に合わせた攻略 |
| スマホ 陣取りゲーム | /mobile/ | 画面の向き、移動と照準、タッチボタン |

公開後、Search ConsoleのURL検査で各ページの取得可否とGoogleが選択した正規URLを確認する。検索パフォーマンスは日本のウェブ検索に絞り、各語を構成する2語を含むクエリを語順にかかわらず集計する。公開後28日間と直前28日間の表示回数・クリック数・CTR・平均掲載順位をページ別に比較する。スマホ向けはモバイルでも絞り込む。新規の /mobile/ は初回を基準にする。

GA4ではセッションのデフォルトチャネルを Organic Search に絞る。ランディングページ別に play_click と match_start が発生したセッションの割合を確認する。検索語ごとの個人のプレイ履歴は推定しない。
