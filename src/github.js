'use strict';

const { extname } = require('node:path').posix;
const { getDisplayName } = require('./colors');
const supplemental = require('./data/supplemental-colors.json');

const CACHE_TTL_MS = 30 * 60 * 1000;
const REPO_BATCH_SIZE = 4;
const cache = new Map();
const pending = new Map();
const extraLanguages = Object.entries(supplemental).filter(([, token]) => token.extensions);

async function fetchExtraBytes(repoUrl, headers, reported) {
  const byExtension = new Map();
  for (const [name, token] of extraLanguages) {
    if (Object.hasOwn(reported, name)) continue;
    for (const ext of token.extensions) byExtension.set(ext, name);
  }
  if (!byExtension.size) return {};

  const res = await fetch(`${repoUrl}/git/trees/HEAD?recursive=1`, {
    headers, signal: AbortSignal.timeout(5000),
  });
  if (res.status === 409) return {}; // An empty repository has no HEAD tree.
  if (!res.ok) throw new Error(`GitHub file tree unavailable (HTTP ${res.status})`);
  const { tree, truncated } = await res.json();
  if (truncated) throw new Error('GitHub returned an incomplete file tree');

  const bytes = Object.create(null);
  for (const file of tree) {
    if (file.type !== 'blob' || !['100644', '100755'].includes(file.mode) || !(file.size > 0)) continue;
    const language = byExtension.get(extname(file.path).toLowerCase());
    if (language) bytes[language] = (bytes[language] || 0) + file.size;
  }
  return bytes;
}

function githubHeaders() {
  const headers = {
    'Accept': 'application/vnd.github+json',
    'User-Agent': 'github-repository-language-graph/1.0',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (process.env.GITHUB_TOKEN) {
    headers['Authorization'] = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return headers;
}

async function githubRequest(url, headers) {
  const res = await fetch(url, { headers });
  if (!res.ok) {
    const err = new Error(`GitHub API error: ${res.status} ${res.statusText}`);
    err.statusCode = res.status === 404 ? 404 : 502;
    throw err;
  }
  return res;
}

async function cachedResult(key, load, shouldCache = () => true) {
  const cached = cache.get(key);
  if (cached && Date.now() < cached.expiresAt) return cached.data;
  if (pending.has(key)) return pending.get(key);

  const request = load();
  pending.set(key, request);
  try {
    const data = await request;
    if (shouldCache(data)) cache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
    return data;
  } finally {
    pending.delete(key);
  }
}

function addBytes(totals, counts) {
  for (const [name, bytes] of Object.entries(counts)) {
    const language = getDisplayName(name);
    totals[language] = (totals[language] || 0) + bytes;
  }
}

async function loadRepositoryBytes(owner, repo, headers) {
  const repoUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const res = await githubRequest(`${repoUrl}/languages`, headers);
  const bytes = Object.create(null);
  addBytes(bytes, await res.json());
  try {
    Object.assign(bytes, await fetchExtraBytes(repoUrl, headers, bytes));
  } catch (error) {
    if (!Object.keys(bytes).length) {
      const err = new Error('Unable to get a complete GitHub file tree for language detection', { cause: error });
      err.statusCode = 502;
      throw err;
    }
    return { bytes, complete: false };
  }
  return { bytes, complete: true };
}

async function repositoryBytes(owner, repo, headers) {
  const result = await cachedResult(
    `${owner}/${repo}`.toLowerCase(),
    () => loadRepositoryBytes(owner, repo, headers),
    result => result.complete,
  );
  return result.bytes;
}

async function loadUserRepositories(owner, headers) {
  const reposUrl = `https://api.github.com/users/${encodeURIComponent(owner)}/repos`;
  const repositories = new Map();
  for (let page = 1; ; page++) {
    const res = await githubRequest(`${reposUrl}?type=owner&per_page=100&page=${page}`, headers);
    for (const repo of await res.json()) {
      if (!repo.private) repositories.set(repo.name, repo.fork);
    }
    if (!res.headers.get('link')?.includes('rel="next"')) break;
  }

  return repositories;
}

async function userBytes(owner, headers, { includeForks = false, excludeRepos = [] }) {
  const repositories = await cachedResult(owner.toLowerCase(), () => loadUserRepositories(owner, headers));
  const excluded = new Set(excludeRepos.map(name => name.toLowerCase()));
  const repos = [];
  for (const [name, fork] of repositories) {
    if ((includeForks || !fork) && !excluded.has(name.toLowerCase())) repos.push(name);
  }

  const bytes = Object.create(null);
  for (let i = 0; i < repos.length; i += REPO_BATCH_SIZE) {
    const batch = repos.slice(i, i + REPO_BATCH_SIZE);
    const results = await Promise.all(batch.map(repo => repositoryBytes(owner, repo, headers)));
    for (const counts of results) addBytes(bytes, counts);
  }
  return bytes;
}

async function fetchLanguages(owner, repo, options = {}) {
  const headers = githubHeaders();
  const bytes = repo
    ? await repositoryBytes(owner, repo, headers)
    : await userBytes(owner, headers, options);
  const totalBytes = Object.values(bytes).reduce((s, n) => s + n, 0);

  if (totalBytes === 0) {
    const err = new Error(repo ? 'Repository has no detectable language data' : 'No detectable languages in the selected repositories');
    err.statusCode = 404;
    throw err;
  }

  return Object.entries(bytes)
    .sort(([, a], [, b]) => b - a)
    .map(([language, bytes]) => ({
      language,
      bytes,
      percentage: (bytes / totalBytes) * 100,
    }));
}

module.exports = { fetchLanguages };
