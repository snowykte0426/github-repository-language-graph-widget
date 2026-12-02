'use strict';

const { readFile }       = require('node:fs/promises');
const { join }           = require('node:path');
const { fetchLanguages } = require('../src/github.js');
const { renderCard, THEME_NAMES } = require('../src/card.js');

const SAFE_NAME     = /^[a-zA-Z0-9_.\-]+$/;
const ALLOWED_THEMES = new Set(THEME_NAMES);
const DEFAULT_THEME  = 'auto';

// The landing page preview is the same for every visitor, so it is cached hard
// at the CDN and the last successful render is kept as a fallback.
const PREVIEW = { owner: 'vercel', repo: 'next.js', theme: 'auto' };
const PREVIEW_CACHE = 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800, stale-if-error=604800';
const PAGE_CACHE    = 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800';
let lastPreviewSvg = null;

module.exports = async function handler(req, res) {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if ((req.method === 'GET' || req.method === 'HEAD') &&
      (urlObj.pathname === '/favicon.svg' || urlObj.pathname === '/favicon.ico')) {
    const svg = urlObj.pathname === '/favicon.svg';
    const icon = svg
      ? await readFile(join(__dirname, '../public/favicon.svg'))
      : await readFile(join(__dirname, '../public/favicon.ico'));
    res.writeHead(200, {
      'Content-Type': svg ? 'image/svg+xml' : 'image/x-icon',
      'Content-Length': icon.length,
      'Cache-Control': 'public, max-age=86400',
    });
    res.end(req.method === 'HEAD' ? undefined : icon);
    return;
  }

  if (req.method !== 'GET') {
    res.writeHead(405, { 'Content-Type': 'text/plain' });
    res.end('Method Not Allowed');
    return;
  }

  if (urlObj.pathname === '/preview.svg') {
    return sendPreview(res);
  }

  if (!urlObj.pathname.startsWith('/api')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': PAGE_CACHE });
    res.end(landingPage());
    return;
  }

  const username  = (urlObj.searchParams.get('username') || '').trim();
  const repo      = urlObj.searchParams.get('repo')?.trim();
  const includeForks = urlObj.searchParams.get('include_forks') ?? 'false';
  const excludeRepos = (urlObj.searchParams.get('exclude_repos') || '')
    .split(',').map(name => name.trim()).filter(Boolean);
  const theme     = urlObj.searchParams.get('theme') || DEFAULT_THEME;
  const langsRaw   = urlObj.searchParams.get('langs_count');
  const langsCount = langsRaw ? Math.min(Math.max(1, parseInt(langsRaw, 10) || 20), 100) : 20;
  const widthRaw   = urlObj.searchParams.get('width');
  const cardWidth  = widthRaw ? Math.min(Math.max(300, parseInt(widthRaw, 10) || 495), 1000) : 495;
  const parsedPrecision = Number.parseInt(urlObj.searchParams.get('precision'), 10);
  const precision = Math.min(Math.max(Number.isNaN(parsedPrecision) ? 1 : parsedPrecision, 0), 6);

  if (!username) {
    return sendError(res, 400, 'Missing required query parameter: username');
  }
  if (!SAFE_NAME.test(username) || (repo !== undefined && !SAFE_NAME.test(repo))) {
    return sendError(res, 400, 'Invalid username or repo name');
  }
  if (!repo && !['true', 'false'].includes(includeForks)) {
    return sendError(res, 400, 'include_forks must be true or false');
  }
  if (!repo && excludeRepos.some(name => !SAFE_NAME.test(name))) {
    return sendError(res, 400, 'exclude_repos must contain repository names');
  }

  const resolvedTheme = ALLOWED_THEMES.has(theme) ? theme : DEFAULT_THEME;

  try {
    const languages = await fetchLanguages(username, repo, { includeForks: includeForks === 'true', excludeRepos });
    const svg = renderCard(languages, username, repo, resolvedTheme, langsCount, cardWidth, precision);

    res.writeHead(200, {
      'Content-Type':           'image/svg+xml',
      'Cache-Control':          'public, max-age=1800, s-maxage=1800, stale-while-revalidate=3600',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(svg);
  } catch (err) {
    sendError(res, err.statusCode || 500, err.message);
  }
};

async function sendPreview(res) {
  try {
    const languages = await fetchLanguages(PREVIEW.owner, PREVIEW.repo);
    lastPreviewSvg = renderCard(languages, PREVIEW.owner, PREVIEW.repo, PREVIEW.theme);
  } catch (err) {
    if (!lastPreviewSvg) return sendError(res, err.statusCode || 500, err.message);
  }
  res.writeHead(200, {
    'Content-Type':           'image/svg+xml',
    'Cache-Control':          PREVIEW_CACHE,
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(lastPreviewSvg);
}

function sendError(res, code, message) {
  const safe = escapeXml(String(message));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="495" height="80" viewBox="0 0 495 80">
  <rect width="495" height="80" rx="4.5" fill="#0d1117" stroke="#30363d" stroke-width="1"/>
  <text x="25" y="28" font-family="sans-serif" font-size="14" font-weight="600" fill="#f85149">Error ${code}</text>
  <text x="25" y="52" font-family="sans-serif" font-size="12" fill="#8b949e">${safe}</text>
</svg>`;
  res.writeHead(code, { 'Content-Type': 'image/svg+xml' });
  res.end(svg);
}

function escapeXml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function landingPage() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>GitHub Repository Language Graph</title>
  <link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48" type="image/x-icon" />
  <link rel="icon" href="/favicon.svg" sizes="any" type="image/svg+xml" />
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif;
      background: #0d1117;
      color: #e6edf3;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 64px 24px;
    }
    .container { width: 100%; max-width: 680px; }
    h1 { font-size: 28px; font-weight: 700; margin-bottom: 8px; }
    .subtitle { color: #8b949e; font-size: 15px; margin-bottom: 48px; }
    h2 { font-size: 14px; font-weight: 600; color: #8b949e; text-transform: uppercase;
         letter-spacing: .06em; margin-bottom: 12px; }
    .section { margin-bottom: 40px; }
    .preview { background: #161b22; border: 1px solid #30363d; border-radius: 6px;
               padding: 24px; text-align: center; margin-bottom: 40px; }
    .preview img { max-width: 100%; height: auto; }
    code, pre {
      font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace;
      font-size: 13px;
    }
    .code-block {
      background: #161b22;
      border: 1px solid #30363d;
      border-radius: 6px;
      padding: 16px 20px;
      overflow-x: auto;
      margin-bottom: 16px;
      color: #79c0ff;
      white-space: pre;
    }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 8px 12px; border-bottom: 1px solid #21262d; }
    th { color: #8b949e; font-weight: 600; }
    td:first-child { color: #79c0ff; font-family: 'SFMono-Regular', monospace; }
    td:nth-child(2) { color: #a5d6ff; }
    .badge { display: inline-block; background: #21262d; border: 1px solid #30363d;
             border-radius: 4px; padding: 2px 8px; font-size: 12px; color: #8b949e;
             font-family: monospace; }
    .footer { margin-top: 64px; color: #484f58; font-size: 12px; text-align: center; }
  </style>
</head>
<body>
  <div class="container">
    <h1>GitHub Repository Language Graph</h1>
    <p class="subtitle">GitHub language stats by bytes. Profile cards use public repositories.</p>

    <div class="preview">
      <img src="/preview.svg" alt="Language stats for vercel/next.js" />
    </div>

    <div class="section">
      <h2>README embed</h2>
      <pre class="code-block"><code>![Languages](https://github-repository-language-graph-wi.vercel.app/api?username=snowykte0426)</code></pre>
      <h2>Profile with filters</h2>
      <pre class="code-block"><code>/api?username=snowykte0426&amp;include_forks=true&amp;exclude_repos=archive,dotfiles</code></pre>
    </div>

    <div class="section">
      <h2>Parameters</h2>
      <table>
        <thead><tr><th>Parameter</th><th>Description</th><th>Default</th></tr></thead>
        <tbody>
          <tr><td>username</td><td>GitHub account name (required)</td><td>-</td></tr>
          <tr><td>repo</td><td>Repository name. Omit for a profile card.</td><td>-</td></tr>
          <tr><td>include_forks</td><td>Include forks in profile totals</td><td>false</td></tr>
          <tr><td>exclude_repos</td><td>Repository names to omit from profile totals, comma-separated</td><td>-</td></tr>
          <tr><td>theme</td><td><details><summary>Available themes</summary>${THEME_NAMES.map(n => `<span class="badge">${n}</span>`).join(' ')}</details></td><td>auto</td></tr>
          <tr><td>langs_count</td><td>Languages shown (1–100), remainder grouped as Other</td><td>20</td></tr>
          <tr><td>width</td><td>Card width (300–1000 px)</td><td>495</td></tr>
          <tr><td>precision</td><td>Decimal places (0–6)</td><td>1</td></tr>
        </tbody>
      </table>
    </div>

    <div class="footer">MIT License · <a href="https://github.com/snowykte0426/github-repository-language-graph-widget" style="color:#484f58;">GitHub</a></div>
  </div>
</body>
</html>`;
}
