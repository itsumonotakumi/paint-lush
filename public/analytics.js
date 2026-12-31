// On the production site, load the Google tag only after a visitor opts in.
(() => {
  const id = document.currentScript?.dataset.measurement;
  if (!id || location.origin !== 'https://paintrush.takumilab.jp' || window.top !== window.self) return;
  const key = 'paint-rush:analytics:v1';
  let enabled = false;
  function preference() {
    try {
      return localStorage.getItem(key);
    } catch {
      return 'no';
    }
  }
  function gtag() {
    window.dataLayer.push(arguments);
  }
  function start() {
    if (enabled || preference() !== 'yes') return;
    enabled = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = gtag;
    gtag('consent', 'default', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
    gtag('js', new Date());
    gtag('config', id, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: location.origin + location.pathname,
    });
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.append(tag);
    document.addEventListener('click', (e) => {
      if (e.target instanceof Element && e.target.closest('a.play')) gtag('event', 'play_click');
    });
    window.addEventListener('paint-rush:match-start', () => gtag('event', 'match_start'));
    window.addEventListener('paint-rush:match-complete', () => gtag('event', 'match_complete'));
  }
  start();
  window.addEventListener('storage', (event) => {
    if ((event.key === key || event.key === null) && enabled && preference() !== 'yes') {
      window['ga-disable-' + id] = true;
      gtag('consent', 'update', { analytics_storage: 'denied' });
    }
  });
  const footer = document.querySelector('footer');
  if (!footer) return;
  const en = document.documentElement.lang === 'en';
  const box = document.createElement('aside');
  box.className = 'analytics-choice';
  const note = document.createElement('p');
  note.textContent = en
    ? 'Allow Google Analytics cookies to measure visits and play activity? You can play without accepting and change this choice below.'
    : '訪問やプレイ状況の集計にGoogleアナリティクスのCookieを使用してもよいですか？ 許可しなくても遊べます。選択はページ下部から変更できます。';
  const privacy = document.createElement('a');
  privacy.href = 'https://policies.google.com/technologies/partner-sites';
  privacy.textContent = en ? 'How Google uses data' : 'Googleのデータ利用について';
  note.append(' ', privacy);
  box.append(note);
  const change = document.createElement('button');
  change.textContent = en ? 'Analytics settings' : 'アクセス解析の設定';
  change.onclick = () => {
    box.hidden = false;
    box.querySelector('button').focus();
  };
  footer.append(change);
  for (const [choice, label] of [
    ['no', en ? 'Decline' : '許可しない'],
    ['yes', en ? 'Allow' : '許可する'],
  ]) {
    const button = document.createElement('button');
    button.textContent = label;
    button.onclick = () => {
      box.hidden = true;
      try {
        localStorage.setItem(key, choice);
      } catch {
        return;
      }
      if (choice === 'yes') start();
      else if (enabled) {
        window['ga-disable-' + id] = true;
        gtag('consent', 'update', { analytics_storage: 'denied' });
        location.reload();
      }
    };
    box.append(button);
  }
  box.hidden = preference() !== null;
  document.body.append(box);
})();
