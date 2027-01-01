# Paint Rush 公開引き継ぎ

## 2027-01-01 の作業状況

Cloudflare 本番公開は未確認。Linux 側の Wrangler は未認証で、通信プロキシが本番ドメインへの接続を拒否した。デプロイ ID は未取得。Windows 側の作業ツリー、認証、既存の HANDOFF.md はこの環境から見えない。リポジトリの 34472d61c58d4b52c86b014c3a763685ab90b624 には HANDOFF.md がなかった。ローカル版があれば両方の記録を残す。

- リポジトリは itsumonotakumi/paint-lush、ブランチは deploy/paintrush-cloudflare。指定コミット 34472d6 を取り込み、実装を bce4b108dda7d18484f97bd00474bd5dc25624ef に追加。この文書を含む最新の HEAD を公開対象として記録する。
- URL は https://paintrush.takumilab.jp/ 、プレイは /play/ 。設定ファイル上の Worker は paintrush-takumilab。dist を配信し、カスタムドメインを使用する。
- 入力の例外と未接続を区別し、画面に接続状況と対処方法を表示。Windows で標準配列にならない特定の Xbox 10 軸配列のトリガー、右スティック、Menu を補正。標準配列とユーザー設定を優先。実機の障害原因は未確定。
- HTML は再検証を優先し、オフライン時に検証済みキャッシュを使用。SW 登録は updateViaCache を none に変更。ハッシュ付き JS と CSS は長期キャッシュを維持。
- 日本語トップ、/guide/、/tips/、/mobile/ の検索語、FAQ、構造化データ、相互リンク、© 2027 いつもの匠、X と Threads を検査。サイトマップは21ページ。/play/ は noindex。
- Linux で型チェック、lint、audit:llm、66ファイル1,005件の自動テスト、本番ビルド、SEO検証、Wrangler dry-run が成功。テスト用の公開タグを別ディレクトリで検証。実際の GA4 受信、検索管理サービスの所有権やサイトマップ送信は未確認。実機は未接続。

## Windows 側での再開

1. C:\Users\takum\dev\paintrush でローカル版 HANDOFF.md と git status -sb、git diff、git diff --cached を確認する。未追跡の同名文書は作業ツリー外にコピーして内容を統合する。既存変更とローカル設定を保全する。git fetch origin deploy/paintrush-cloudflare で取得し、差分を確認して統合する。ローカル変更がない同ブランチでは git merge --ff-only FETCH_HEAD が使える。競合は個別に解消し、公開するコードをコミットして同ブランチに反映する。秘密値はコミットしない。
2. Cloudflare ダッシュボードでアカウント、既存 Worker、カスタムドメイン、DNS、直近のデプロイを照合する。別の Worker や一時アカウントを作成しない。既存の GA4_MEASUREMENT_ID、GOOGLE_SITE_VERIFICATION、BING_SITE_VERIFICATION をローカル環境変数または .env.production 等に維持する。DNS 所有権は管理画面で確認する。LP 用測定 ID を流用しない。詳細は doc/publication.md を参照。
3. リポジトリ直下で Node.js 24 と npm を使う。

```powershell
npm ci --ignore-scripts
npx wrangler@4.177.0 whoami
npm run release:paint -- --deploy
```

この公開コマンドは現在のブランチと SHA、Worker の既存デプロイを確認し、テストとビルドを再実行する。公開中の計測タグや検証タグが失われる場合は停止する。公開に成功したら Cloudflare の deployment ID と version ID を区別して記録する。配信内容を dist と比較する。反映待ちのときは再デプロイせず node scripts/check-production.mjs で再確認する。照合で差分が出たときは対象ファイルとキャッシュ、Cloudflare の HTML 変換設定を調べる。

4. Windows Chrome で旧版を使っていたタブと新しいタブの両方でトップ、/mobile/、/play/ を開き、再読み込み後も起動するか確認する。USB と Bluetooth の Xbox One / Series X|S で A、B、十字キー、LB/RB、Menu、両スティック、LT/RT、Y を確認。設定、選択、チュートリアル、試合、切断・再接続、ポーズ、再開、リザルトを確認する。仮想テストとは別に機種と接続方式を記録する。
5. GA4 は同意後にリアルタイムの page_view、play_click、match_start、match_complete を確認する。Google Search Console と Bing Webmaster Tools の所有権を確認し、両方に https://paintrush.takumilab.jp/sitemap.xml を再送信する。受理状況、テスト結果、未解決事項を記録する。
