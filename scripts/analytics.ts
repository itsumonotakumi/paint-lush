// Only the public GA4 web stream ID belongs in the browser.
export function withAnalytics(html: string, base: string) {
  const id = process.env.GA4_MEASUREMENT_ID?.trim();
  if (!id) return html;
  if (!/^G-[A-Z0-9]{6,20}$/.test(id)) throw new Error('Expected a GA4 measurement ID beginning with G-');
  const endpoints =
    'https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com';
  const scripts = "script-src 'self' https://www.googletagmanager.com";
  const policy = html.includes("script-src 'self'")
    ? html
        .replace("script-src 'self'", scripts)
        .replace("connect-src 'self'", "connect-src 'self' " + endpoints)
    : html.replace(
        "default-src 'none';",
        "default-src 'none'; " + scripts + '; connect-src ' + endpoints + ';',
      );
  return policy
    .replace("img-src 'self' data:", "img-src 'self' data: " + endpoints)
    .replace('</head>', `<script defer data-measurement="${id}" src="${base}analytics.js"></script></head>`);
}
