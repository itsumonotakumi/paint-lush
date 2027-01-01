import { readFileSync } from 'node:fs';
import { withAnalytics } from './analytics.ts';
import type { Plugin } from 'vite';
import { CHARACTERS } from '../src/engine/render/characters/defs.ts';

const origin = 'https://paintrush.takumilab.jp/';
const name = 'ペイントラッシュ！';
const title = '無料の陣取りゲーム｜ペイントラッシュ！【スマホ・PCのブラウザで遊べる】';
const description =
  'ペイントラッシュ！はスマホ・PCのブラウザで遊べる無料の陣取りゲーム。味方の忍者とインクで床を塗り合い、最後に広い陣地を取れば勝ち！ 1人で楽しめる4対4のCPU戦で、1試合は1〜5分。登録不要・インストール不要です。';
const faq = [
  [
    'どんな陣取りゲームですか？',
    '忍者がインクで床を塗り合う3Dの色塗りゲームです。自分の色を塗った場所が陣地になり、そこに潜るとインクを補充しながら素早く移動できます。',
  ],
  ['インクバトルは無料で遊べますか？', 'はい。ブラウザから無料で遊べます。アカウント登録もアプリのインストールも必要ありません。'],
  [
    'スマホで遊べますか？',
    'はい。スマホを横向きにして画面のボタンで操作します。JavaScriptとWebGL 2が使えるブラウザで開いてください。',
  ],
  [
    '友達とオンライン対戦できますか？',
    '現在は1人用です。あなたと味方CPU3人で、相手CPU4人と戦います。共有に対応した端末では、結果画面から戦績を友達にシェアできます。',
  ],
  [
    'どうすれば勝てますか？',
    '時間切れの時点で、チームの色で塗った面積がより広ければ勝ちです。相手の色を塗り返すと、相手の陣地を減らしながら自分の陣地を増やせます。',
  ],
  ['試合時間は何分ですか？', '標準は3分です。「しあいの じゅんび」で1分、2分、3分、5分から選べます。'],
];
const weapons = [
  [
    'iro-shuriken',
    '彩手裏剣',
    'いろしゅりけん',
    '初めての一戦に。連射しながら歩けば、移動用の道をすばやく作れます。',
    '1発の消費は0.9、発射間隔は0.125秒。正面に撃ち続けると同じ場所に重なるので、左右に歩きながら照準を少しずつずらしましょう。',
    '修行場で床に二本の道を引き、片方を染遁で戻ってみましょう。',
  ],
  [
    'oofude',
    '大筆',
    'おおふで',
    '広い床を一気に塗りたい人向け。転がして道を作り、近くの敵には振り下ろしで応戦します。',
    '転がすと毎秒6のインクを使い、移動速度は通常の75％になります。長い直線を塗ったあとは染遁に切り替えて移動すると、補充もできます。',
    '広場の端まで塗って折り返し、最初の帯と少しだけ重なるように隣を塗りましょう。',
  ],
  [
    'naga-fukiya',
    '長吹き矢',
    'ながふきや',
    '遠くの通路に一本の線を引くならこの武器。ボタンを長く押すほど遠くまで届きます。',
    '最大までためる時間は1秒。最大時はインクを18使います。ためている間は移動速度が半分になるため、物陰でため始めてから狙いを定めましょう。',
    '同じ場所から短くためた一発と、1秒ためた一発を並べて撃ち、届く距離を比べましょう。',
  ],
];
const stages = [
  [
    'neon-town',
    'ネオン城下町',
    '中央の広場を囲む四つの台とカラフルな段差が目印です。',
    '開幕は中央に向かって道を一本引きましょう。相手が正面に集まったら、台の外側から回って広場の端を塗り返します。',
    '終盤は台の上から床の色を見渡し、塗り残した帯を探してみてください。',
  ],
  [
    'karakuri-port',
    'からくり港',
    '高さの違う足場が並び、地上と高所を行き来できるステージです。',
    '床だけを見ていると、高い足場からの攻撃に気づきにくくなります。まずは上へ通じる足場を一つ見つけ、戻り道に自分の色を残しましょう。',
    '高い場所に着いたら、長吹き矢で下の通路を狙ってみましょう。相手の位置を確認してから降りると安全です。',
  ],
];
const controls = [
  ['移動', 'WASD / 矢印', '左スティック'],
  ['視点', 'マウス', '右スティック'],
  ['射撃', '左クリック', 'RT'],
  ['ジャンプ', 'Space', 'A'],
  ['染遁（潜る）', '左Shift 長押し', 'LT / B'],
  ['彩煙玉', 'E', 'RB'],
  ['奥義', 'Q', 'Y'],
  ['試合開始・ポーズ・再開', 'Esc（ポーズ・再開）', 'Menu ☰'],
  ['メニュー移動', 'Tab', '十字キー・左スティック・LB / RB'],
  ['決定・戻る', 'Enter（決定）', 'A / B'],
];
const rules =
  'インクで床を塗って、チームの陣地を広げよう。時間切れの瞬間に、より広く塗っていたチームが勝ち！';
type Page = { path: string; heading: string; intro: string; body: string; en?: boolean; imageId?: string };
const pageImage = (id: string) => origin + 'media/' + id + '.webp';
const pages: Page[] = [];
const link = (path: string, label: string) => `<a href="@BASE@${path}">${label}</a>`;
const photo = (id: string, alt: string) =>
  `<img src="@BASE@media/${id}.webp" ${id === 'battle' ? 'fetchpriority="high" width="800" height="420"' : 'loading="lazy" width="1200" height="630"'} alt="${alt}">`;
const list = (rows: string[][], section: string) =>
  rows
    .map(([id, label, sub]) => link(section + '/' + id + '/', label + '<small>' + sub + '</small>'))
    .join('');
const keys = `<table><thead><tr><th>操作</th><th>キーボード・マウス</th><th>ゲームパッド</th></tr></thead><tbody>${controls.map((row) => '<tr>' + row.map((t) => '<td>' + t + '</td>').join('') + '</tr>').join('')}</tbody></table>`;
const cards = CHARACTERS.map((c) =>
  link(
    'characters/' + c.id + '/',
    `<img loading="lazy" src="@BASE@media/${c.id}.webp" alt="" width="229" height="146">${c.name}`,
  ),
).join('');
const play = (en = false) =>
  `<a class="play" href="@BASE@play/">▶　${en ? 'Play for free' : '無料でプレイ'}</a>`;
const hero = (
  en = false,
) => `<section class="hero"><div><span class="eyebrow">4 VS 4　/　${en ? 'SINGLE PLAYER' : 'ひとりで遊べるCPU戦'}</span>
<h1>${en ? 'Paint Rush!' : name + '<small>無料の陣取りゲーム</small>'}</h1><p>${en ? 'Cover the arena in ink with three CPU teammates. The team with the most territory when time runs out wins.' : 'スマホやPCのブラウザで遊べる無料の陣取りゲーム。忍者になって床を塗り、4対4のインクバトルに挑もう！'}</p>
${play(en)}<small>${en ? 'No sign-up or install · Japanese game UI' : '登録・インストール不要　｜　スマホ・PC対応'}</small></div>
<figure>${photo('battle', en ? 'Ninja ink battle in Neon Town' : 'ネオン城下町で忍者がインクを放つ4対4の試合画面')}</figure></section>`;
pages.push({
  path: '',
  imageId: 'battle',
  heading: name,
  intro: description,
  body:
    hero() +
    `
<div class="pair"><section><h2>インクバトルの勝ち方</h2><p>${rules}</p>
<ol><li>「あそびかた」で塗り方を練習。</li><li>「色取り合戦」で忍者と武器を選択。</li><li>自分の色に潜る「染遁」でインクを補充しながら、相手の色を塗り返そう。</li></ol>
${link('guide/', '動画で見る色塗りゲームの遊び方 →')}<br>${link('tips/', '勝てないときに試す3つのコツ →')}</section>
<section><h2>スマホ・PCの操作方法</h2><p>XboxコントローラーはUSBまたはBluetoothで接続し、ゲーム画面を開いてAを押します。未認識のときはChromeでこのタブを選び直し、接続状態を確認してください。</p><p>スマホ・タブレットは横向きにしてタッチ操作。PCではキーの変更もできます。</p><p>${link('mobile/', 'スマホでの移動・照準・インク補充のコツ →')}</p>${keys}</section></div>
<section><h2>武器を選ぶ</h2><div class="tiles">${list(weapons, 'weapons')}</div></section>
<section><h2>ステージを知る</h2><div class="pair">${stages.map(([id, label]) => link('stages/' + id + '/', photo(id, label + 'の全景') + label)).join('')}</div></section>
<section><h2>10人の忍者</h2><p>見た目とセリフで選ぼう。どの忍者でも強さは同じです。</p><div class="roster">${cards}</div></section>
<section><h2>よくある質問</h2>${faq.map(([q, a]) => `<h3>${q}</h3><p>${a}</p>`).join('')}</section>
<section>${link('updates/', '更新履歴・開発ノート →')}</section>`,
});
pages.push({
  path: 'en/',
  imageId: 'battle',
  en: true,
  heading: 'Paint Rush!',
  intro:
    'Play a free 4v4 ninja ink game in your browser. Team up with three bots on mobile or desktop. No download or registration required.',
  body:
    hero(true) +
    `
<section><h2>How to play</h2><p>Tap the start button, then choose あそびかた for the tutorial, 修行場 for practice or 色取り合戦 for a CPU match. Select a weapon and tap はじめる, then たたかう. The default match lasts three minutes. This is a single-player game.</p>
<h2>Controls</h2><p>Turn your phone sideways for touch controls. On desktop, move with WASD or the arrow keys, aim with the mouse and left-click to fire. Jump with Space. Hold left Shift in friendly ink to refill and move faster. Throw an ink bomb with E and activate your special with Q.</p>
<h2>Pick a weapon</h2><p>彩手裏剣 fires rapidly, 大筆 paints wide strips as you move, and 長吹き矢 lets you charge a long shot for one second. Start with 彩手裏剣 and paint a path back to safety before you push forward.</p></section>`,
});
pages.push({
  path: 'guide/',
  heading: 'ブラウザで遊ぶ色塗りゲームのルールと操作方法',
  intro: 'ペイントラッシュ！は、ブラウザでインクを撃って陣地を広げる色塗りゲームです。試合動画で塗り返しの様子を見ながら、移動・射撃・インク補充の順に覚えましょう。',
  body: `
<h2>どこを塗ると有利？</h2><p>${rules} 同じ広さなら、まだ誰も塗っていない床より、相手の色を塗り返すほうが点差を縮められます。自分の陣地が増えると同時に、相手の陣地も減るからです。</p>
<h2>初めての一戦</h2><p>スタート後に「いざ、まいる！」を押し、「あそびかた」で練習します。「色取り合戦」では味方CPU3人と4人チームを組みます。初回は「やさしい」と3分を選び、「はじめる」から「たたかう！」へ進みましょう。</p>
<h2>試合の様子</h2>
<video controls muted playsinline preload="none" width="800" height="420" poster="@BASE@media/battle.webp" aria-label="ネオン城下町でインクを塗り合う試合のダイジェスト" src="@BASE@media/match.mp4"></video>
<p>ネオン城下町での試合を早送りで紹介します（音声なし）。オレンジと青のインクで、床の色が変わっていく様子に注目してください。</p>
<h2>インクが切れたら？</h2><p>味方の色の上で染遁（せんとん）を使います。潜っている間は移動が速くなり、インクと体力が回復します。相手の色の上では足が遅くなるので、まず足元を塗り直しましょう。</p>
<h2>PCとゲームパッドの操作一覧</h2>
${keys}<p>${link('mobile/', 'スマホのタッチ操作はこちら')}。音が出るので、プレイ前に音量を確認しましょう。</p>
<h2>Xboxコントローラーで遊ぶには？</h2>
<p>USBまたはBluetoothで端末に接続し、ゲーム画面を開いてAを押します。ブラウザが標準のゲームパッドとして認識すると、方向パッドか左スティックで移動、Aで決定、Bで戻れます。LB・RBで前後の項目に移動し、設定の数値は左右で調整できます。</p>
<p>試合準備でメニューボタン（☰）を押すと開始します。試合中は☰でポーズ、Aか☰で再開、ポーズ中のBで試合終了です。「あそびかた」ではXで次の課題へ進み、LBで練習を終了します。</p>
<p>反応しない場合は画面を一度タップまたはクリックし、コントローラーのボタンを押してください。ブラウザによっては音声の開始にもタップやクリックが必要です。</p>
<h2>忍術を試そう</h2><p>彩煙玉は投げてから約1.2秒で破裂します。奥義「百花繚乱」は塗ってゲージをためると使えます。8秒間、攻撃の間隔や塗りの範囲が強化されます。</p>
${link('tips/', '次は勝つためのコツへ →')}`,
});
pages.push({
  path: 'mobile/',
  heading: 'スマホで遊ぶ陣取りゲームのタッチ操作',
  intro: 'ペイントラッシュ！はスマホのブラウザで無料で遊べる陣取りゲームです。端末を横向きにして、左手で移動、右手で照準を操作します。アプリのインストールや登録は不要です。',
  body: `
<h2>最初は「修行場」で道を一本塗ろう</h2>
<ol><li>「修行場」に入ると、武器は「彩手裏剣」です。画面の右側をなぞって、少し先の床に照準を合わせます。</li>
<li>右手で「うつ」を押したまま、左手で画面の左側を上になぞります。歩きながら撃つと、足元から先へインクの道が伸びます。</li>
<li>「うつ」を離し、自分の色の上で「もぐる」を押しながら、塗った道を戻ります。インクが回復したら、隣に二本目の道を作ってみましょう。</li></ol>
<h2>画面のボタンはいつ使う？</h2>
<ul><li>「ジャンプ」で段差を越えます。着地する場所を先に塗ると、すぐに潜れます。</li>
<li>「ボム」は相手のいる角の先に投げます。投げた後はインク残量を確認しましょう。</li>
<li>「おうぎ」は塗ってゲージがたまったら使えます。相手の色が広がる場所で発動し、一気に塗り返しましょう。</li></ul>
<h2>片手で狙いを動かすのが難しいときは？</h2>
<p>右手で照準の高さだけ決めてから「うつ」に指を移し、左手で横に歩いてみてください。照準を動かさなくても、床に幅の広い帯を塗れます。${link('weapons/oofude/', '大筆を転がして床を塗る方法')}も試せます。</p>
<h2>スマホで試合を始めるには？</h2>
<p>JavaScriptとWebGL 2が使えるブラウザで開きます。画面が縦のままなら端末の回転ロックを解除してください。「色取り合戦」で難易度を「やさしい」、時間を1分にすると、短い試合で操作を試せます。</p>
<p>${link('guide/', '動画で勝敗のルールを見る')} ／ ${link('tips/', '試合の終盤に塗り返すコツ')}</p>`,
});
pages.push({
  path: 'tips/',
  heading: 'インクバトルで勝てないときに試す3つのコツ',
  intro: '無料のインクバトル「ペイントラッシュ！」は、最後に残った色の広さで勝負が決まります。序盤の道作り、中盤のインク管理、残り10秒の塗り返しを練習しましょう。',
  body: `
<h2>1. 序盤は戻れる道を作る</h2><p>仲間と同じ道を塗ると、きれいに塗れても増える面積はわずか。少し横にずれて、スタート地点から中央まで、潜って戻れる道をもう一本作りましょう。</p>
<h2>2. 中盤はインクを残しておく</h2><p>彩煙玉を投げるにはインクが40必要です。角に入る前に染遁で補充し、逃げ道を塗る分も確保してから相手のいる方向へ投げてみましょう。</p>
<h2>3. 最後の10秒は近くを塗り返す</h2><p>倒されると復帰まで約5秒かかります。遠くの敵を追いかけるより、近くに残る相手色の広い場所を狙うと、最後まで陣地を増やせます。</p>
${link('weapons/iro-shuriken/', '彩手裏剣で塗る練習 →')}`,
});

for (const [id, label, reading, intro, detail, practice] of weapons)
  pages.push({
    path: 'weapons/' + id + '/',
    heading: label + '（' + reading + '）の使い方',
    intro,
    body: `<h2>立ち回り</h2><p>${detail}</p><h2>修行場で試そう</h2><p>${practice}</p><h2>武器一覧</h2><div class="tiles">${list(weapons, 'weapons')}</div>`,
  });
for (const [id, label, intro, opening, finish] of stages)
  pages.push({
    path: 'stages/' + id + '/',
    imageId: id,
    heading: label + 'の攻略',
    intro,
    body:
      photo(id, label + 'のスタート地点と足場') +
      `<h2>最初の道を作ろう</h2><p>${opening}</p><h2>高い場所からの狙い方</h2><p>${finish}</p>${link('tips/', '試合の流れをつかむ →')}`,
  });
for (const c of CHARACTERS)
  pages.push({
    path: 'characters/' + c.id + '/',
    imageId: c.id,
    heading: c.name,
    intro: `ペイントラッシュ！の忍者・${c.name}を紹介。${c.tagline} 「色取り合戦」での選び方と、試合準備画面での姿を確認できます。`,
    body: `<img class="portrait" src="@BASE@media/${c.id}.webp" alt="${c.name}の試合準備画面での姿" width="229" height="146"><blockquote>「${c.catchphrase}」</blockquote><h2>${c.name}で遊ぶには</h2><p>「色取り合戦」の準備画面で「${c.name}」を選びます。「うしろ」で背中側のデザインも確認できます。どのキャラも移動速度・体力は共通で、3種類すべての武器を使えます。</p><h2>ほかの忍者</h2><div class="roster">${cards}</div>`,
  });
pages.push({
  path: 'updates/',
  heading: '更新履歴と開発ノート',
  intro: 'ペイントラッシュ！の操作や遊び方がどう変わったかを紹介します。',
  body: `
<h2>v0.2.0　視点を合わせやすくする工夫</h2>
<p>地面を塗りながら横を向くとき、マウスが少し斜めに動くと、狙いが床から離れてしまいます。そこで上下の感度を左右の半分にし、縦方向の最初の6ピクセルは視点を動かさないようにしました。上下の向きを切り替えたときにも同じ遊びがあります。</p>
<p>横に振りながら道を塗り、次に少し大きくマウスを持ち上げて高台を狙ってみてください。キーボードの矢印キーでも移動できるようになりました。</p>
<h2>v0.1.0　最初の公開版</h2><p>忍者10人、武器3種、ステージ2面でスタート。タッチ操作と8つの練習課題を用意しました。</p>`,
});

function verificationTags() {
  const tokens = [
    ['google-site-verification', process.env.GOOGLE_SITE_VERIFICATION],
    ['msvalidate.01', process.env.BING_SITE_VERIFICATION],
  ];
  return tokens
    .map(([key, token]) => {
      if (!token) return '';
      if (!/^[a-zA-Z0-9_-]{1,256}$/.test(token)) throw new Error('Invalid verification code: ' + key);
      return `<meta name="${key}" content="${token}">`;
    })
    .join('\n');
}

function render(page: Page, base: string) {
  const { path, heading, intro, body, en } = page;
  const home = !path || en;
  const lang = en ? 'en' : 'ja';
  const url = origin + path;
  const label = en ? 'Paint Rush!' : name;
  const pageTitle = en ? 'Paint Rush! – Free 4v4 Ninja Browser Game' : path ? heading + '｜' + name : title;
  const image = origin + 'og-paint-rush.png';
  const site = {
    '@type': 'WebSite',
    '@id': origin + '#website',
    name,
    alternateName: 'PAINT RUSH!',
    url: origin,
    inLanguage: ['ja', 'en'],
  };
  const web = {
    '@type': 'WebPage',
    '@id': url + '#webpage',
    name: pageTitle,
    url,
    description: intro,
    inLanguage: lang,
    isPartOf: { '@id': site['@id'] },
    about: { '@id': origin + '#game' },
    ...(page.imageId && {
      primaryImageOfPage: { '@type': 'ImageObject', contentUrl: pageImage(page.imageId) },
    }),
    ...(home ? { mainEntity: { '@id': origin + '#game' } } : { breadcrumb: { '@id': url + '#breadcrumb' } }),
  };
  const graph: object[] = [site, web];
  if (home)
    graph.push({
      '@type': ['VideoGame', 'SoftwareApplication', 'WebApplication'],
      '@id': origin + '#game',
      name,
      alternateName: 'PAINT RUSH!',
      url: origin,
      description: intro,
      image,
      inLanguage: 'ja',
      genre: en ? ['Territory control', 'Action shooter'] : ['陣取りゲーム', 'アクションシューティング'],
      screenshot: origin + 'media/battle.webp',
      applicationCategory: 'GameApplication',
      gamePlatform: 'Web browser',
      playMode: 'https://schema.org/SinglePlayer',
      browserRequirements: 'WebGL 2, JavaScript',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: 0, priceCurrency: 'JPY', url: origin },
    });
  else
    graph.push({
      '@type': 'BreadcrumbList',
      '@id': url + '#breadcrumb',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name, item: origin },
        { '@type': 'ListItem', position: 2, name: heading, item: url },
      ],
    });
  if (!path)
    graph.push({
      '@type': 'FAQPage',
      '@id': origin + '#faq',
      isPartOf: { '@id': web['@id'] },
      inLanguage: 'ja',
      mainEntity: faq.map(([q, a]) => ({
        '@type': 'Question',
        name: q,
        acceptedAnswer: { '@type': 'Answer', text: a },
      })),
    });
  return `<!doctype html>
<html lang="${lang}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self'; img-src 'self' data:; media-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'">
<title>${pageTitle}</title>
${path ? '' : verificationTags()}
<meta name="description" content="${intro}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="${url}">
${home ? `<link rel="alternate" hreflang="ja" href="${origin}"><link rel="alternate" hreflang="en" href="${origin}en/"><link rel="alternate" hreflang="x-default" href="${origin}">` : ''}
<meta property="og:type" content="website">
<meta property="og:locale" content="${en ? 'en_US' : 'ja_JP'}">
<meta property="og:site_name" content="${label}">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${pageTitle}">
<meta property="og:description" content="${intro}">
<meta property="og:image" content="${image}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="PAINT RUSH! 4 vs 4">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${pageTitle}">
<meta name="twitter:description" content="${intro}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:image:alt" content="PAINT RUSH! 4 vs 4">
<link rel="icon" type="image/svg+xml" href="@BASE@icon.svg">
<link rel="manifest" href="@BASE@manifest.webmanifest">
<meta name="theme-color" content="#fff8ed">
<link rel="stylesheet" href="@BASE@site.css">
<script defer src="@BASE@rush-pad.js"></script>
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replaceAll('<', '\\u003c')}</script>
</head><body>
<header><a class="brand" href="@BASE@"><img src="@BASE@icon.svg" width="36" height="36" alt="">PAINT RUSH!</a>
<nav>${en ? link('', '日本語') : link('guide/', '遊び方') + link('tips/', '攻略') + link('en/', 'English')}</nav></header>
<main>${home ? body + `<section>
    <h2>${en ? "More free games" : "ほかの無料ゲーム"}</h2>
    <p><a href="https://blockrush.takumilab.jp/${en ? "en/" : ""}">Block Rush</a> — ${en ? "Clear rows and chain combos against rivals." : "落ちるブロックを並べて連続消しで対戦。"}</p>
    <p><a href="https://mergerush.takumilab.jp/${en ? "en" : ""}">Merge Rush</a> — ${en ? "Merge blocks and fill orders in three minutes." : "同じブロックを合体させ、3分間で注文を届けよう。"}</p>
    <p><a href="https://drumrush.takumilab.jp/">Drum Rush</a></p>
    <p><a href="https://rush.takumilab.jp/${en ? "en/" : ""}">${en ? "Browse all games on Rush Arcade" : "Rush Arcadeで全ゲームを見る"} →</a></p>
  </section>` : `<article><nav aria-label="パンくず">${link('', name)}　›　${heading}</nav><h1>${heading}</h1><p>${intro}</p>${body}<p>${play()}</p></article>`}</main>
${home ? "" : `<nav class="series" aria-label="${en ? 'More games' : 'ほかのゲーム'}"><a href="https://rush.takumilab.jp/">RUSH ARCADE</a><a href="https://blockrush.takumilab.jp/">Block Rush</a><a href="https://mergerush.takumilab.jp/">Merge Rush</a><a href="https://drumrush.takumilab.jp/">Drum Rush</a></nav>`}
<footer>${link('', name)} · ${link('updates/', '更新履歴')} · <a href="https://github.com/itsumonotakumi/paint-lush">GitHub</a><div class="contact">${en ? 'Contact' : 'お問い合わせ'}　<a href="https://x.com/Itutaku3D" target="_blank" rel="noopener noreferrer">X @Itutaku3D</a> · <a href="https://www.threads.com/@itsumonotakumi" target="_blank" rel="noopener noreferrer">Threads @itsumonotakumi</a></div><small lang="ja">© 2027 いつもの匠</small></footer>
</body></html>`.replaceAll('@BASE@', base);
}

// Serve the same static pages during development and in the production build.
export function sitePlugin(): Plugin {
  let base = '/';
  const files = new Map<string, string>();
  return {
    name: 'paint-rush-pages',
    configResolved(config) {
      base = config.base;
      files.set('rush-pad.js', readFileSync('src/rush-pad.js', 'utf8'));
      for (const page of pages) files.set(page.path + 'index.html', withAnalytics(render(page, base), base));
      files.set(
        'sitemap.xml',
        `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${pages.map(({ path, imageId }) => {
  const image = imageId ? `<image:image><image:loc>${pageImage(imageId)}</image:loc></image:image>` : '';
  return `<url><loc>${origin + path}</loc>${image}</url>`;
}).join('\n')}
</urlset>`,
      );
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (ctx.filename.replaceAll('\\', '/').endsWith('/play/index.html')) return withAnalytics(html, base);
        return files.get('index.html');
      },
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0];
        if (!path?.startsWith(base)) return next();
        const key = path.slice(base.length) + (path.endsWith('/') ? 'index.html' : '');
        const value = files.get(key);
        if (!value) return next();
        res.setHeader('Content-Type', key.endsWith('.js') ? 'text/javascript' : key.endsWith('.xml') ? 'application/xml' : 'text/html; charset=utf-8');
        res.end(value);
      });
    },
    generateBundle() {
      for (const [fileName, source] of files)
        if (fileName !== 'index.html') this.emitFile({ type: 'asset', fileName, source });
    },
  };
}
