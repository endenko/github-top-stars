#!/usr/bin/env node
/**
 * fetch-stars.mjs — Top-100 GitHub starred repositories by topic.
 *
 * Modes:
 *   --mode weekly  (default) — top 100 by stars, trend vs the last weekly snapshot
 *   --mode daily           — same data, trend vs the last daily snapshot
 *
 * Usage:
 *   node scripts/fetch-stars.mjs [--mode weekly|daily] [--topics all,ai] [--sleep-ms 9000] [--no-history]
 *
 * Writes:
 *   data/report.json                 — dashboard-friendly snapshot (committed)
 *   data/history/<topic>/<date>.json — append-only snapshots (for trend arrows)
 *
 * GitHub Search API unauthenticated rate limit: 10 req/min, so requests go out
 * sequentially with --sleep-ms between them. No token is required; optionally
 * set GITHUB_TOKEN to raise limits.
 */
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONFIG = JSON.parse(await readFile(path.join(ROOT, 'scripts', 'config.json'), 'utf8'));

const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : args[i + 1];
};
const flag = (name) => args.includes(`--${name}`);

const mode = getArg('mode', 'weekly');
const sleepMs = Number(getArg('sleep-ms', 9000));
const topics = getArg('topics', null)?.split(',').map(s => s.trim()).filter(Boolean) || null;
const noHistory = flag('no-history');

const now = new Date();
const dateStr = now.toISOString().slice(0, 10);
const iso = now.toISOString();

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

async function preflight() {
  const res = await fetch('https://api.github.com/rate_limit');
  if (!res.ok) throw new Error(`rate_limit check failed: ${res.status}`);
  const d = await res.json();
  const search = d.resources?.search;
  console.log(`[preflight] search limit: ${search?.remaining ?? '?'}/${search?.limit ?? '?'} remaining (${search?.reset ?? '?'})`);
  if (search && search.remaining < 2) {
    console.warn('[preflight] WARNING: search budget nearly exhausted — consider GITHUB_TOKEN or rerun later');
  }
}

async function fetchTopic(topic) {
  const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(topic.query)}&sort=stars&order=desc&per_page=${CONFIG.per_page}`;
  const res = await fetch(url, { headers: { 'Accept': 'application/vnd.github+json', 'User-Agent': 'github-top-stars-fetcher', ...(process.env.GITHUB_TOKEN ? { 'Authorization': `Bearer ${process.env.GITHUB_TOKEN}` } : {}) } });
  if (res.status === 422) throw new Error(`invalid query: ${q}`);
  if (!res.ok) throw new Error(`query failed for ${topic.id}: ${res.status} ${await res.text()}`);
  const data = await res.json();
  return data;
}

async function readHistory(topicId) {
  // find the newest history snapshot within window (weekly=7d, daily=1.5d)
  const winDays = mode === 'daily' ? 1.5 : 7;
  const dir = path.join(ROOT, 'data', 'history', topicId);
  let files = [];
  try { files = await readdir(dir); } catch { return null; }
  const cutoff = Date.now() - winDays * 24 * 3600 * 1000;
  const candidates = files.filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f));
  candidates.sort().reverse();
  for (const f of candidates) {
    const d = new Date(f.replace('.json', ''));
    if (d.getTime() >= cutoff) {
      try {
        const j = JSON.parse(await readFile(path.join(dir, f), 'utf8'));
        if (j.date !== dateStr) return j; // skip same-day file
      } catch { /* ignore */ }
    }
  }
  return null;
}

function trendFor(repo, prev) {
  if (!prev) return { delta: 0, rankChange: 0, isNew: false, isBaseline: true };
  const old = prev.repos.find(r => r.fullName === repo.fullName);
  const starsDelta = repo.stars - (old ? old.stars : 0);
  if (!old) return { delta: repo.stars, rankChange: +Infinity, isNew: true, isBaseline: false };
  return { delta: starsDelta, rankChange: old.rank - repo.rank, isNew: false, isBaseline: false };
}

async function main() {
  const topicList = (topics ? CONFIG.topics.filter(t => topics.includes(t.id)) : CONFIG.topics);
  console.log(`[fetch] mode=${mode} topics=${topicList.length} date=${dateStr}`);
  await preflight();

  const results = {};
  const startedAt = Date.now();
  for (let i = 0; i < topicList.length; i++) {
    const topic = topicList[i];
    process.stdout.write(`  → ${topic.id} (${i + 1}/${topicList.length}) … `);
    try {
      const data = await fetchTopic(topic);
      const prev = noHistory ? null : await readHistory(topic.id);
      const repos = (data.items || []).slice(0, CONFIG.per_page).map((item, idx) => {
        const repo = {
          rank: idx + 1,
          name: item.name,
          owner: item.owner?.login || '',
          fullName: item.full_name,
          description: item.description || '',
          stars: item.stargazers_count ?? 0,
          forks: item.forks_count ?? 0,
          openIssues: item.open_issues_count ?? 0,
          license: item.license?.spdx_id || null,
          language: item.language || null,
          topics: item.topics || [],
          url: item.html_url,
          updatedAt: item.updated_at,
          pushedAt: item.pushed_at,
          createdAt: item.created_at,
          trending: null, // filled below
        };
        repo.trending = trendFor(repo, prev);
        return repo;
      });
      results[topic.id] = {
        id: topic.id,
        label: topic.label,
        color: topic.color || '#7c6cf0',
        query: topic.query,
        totalCount: data.total_count ?? repos.length,
        repos,
        updatedAt: iso,
        source: 'github-search-api',
        prevSnapshot: prev ? prev.date : null,
      };
      console.log(`ok · ${repos.length} repos · total_count=${data.total_count} · prev=${prev ? prev.date : 'none'}`);
    } catch (err) {
      console.log(`FAIL: ${err.message}`);
      results[topic.id] = { id: topic.id, label: topic.label, color: topic.color, error: err.message, updatedAt: iso, repos: [] };
    }
    if (i < topicList.length - 1) await sleep(sleepMs);
  }

  // merge with existing report so partial runs don't clobber other topics
  let merged = {};
  try {
    const prevReport = JSON.parse(await readFile(path.join(ROOT, 'data', 'report.json'), 'utf8'));
    merged = prevReport.topics || {};
  } catch { /* no previous report yet */ }
  for (const [id, topic] of Object.entries(results)) merged[id] = topic;

  const report = {
    generatedAt: iso,
    date: dateStr,
    mode,
    source: 'github-search-api',
    topics: merged,
  };
  await writeFile(path.join(ROOT, 'data', 'report.json'), JSON.stringify(report, null, 2));

  if (!noHistory) {
    for (const [id, topic] of Object.entries(results)) {
      if (topic.error || !topic.repos?.length) continue;
      const dir = path.join(ROOT, 'data', 'history', id);
      await mkdir(dir, { recursive: true });
      const snap = { date: dateStr, mode, repos: topic.repos.map(r => ({ fullName: r.fullName, stars: r.stars, rank: r.rank })) };
      await writeFile(path.join(dir, `${dateStr}.json`), JSON.stringify(snap, null, 2));
    }
    console.log('[fetch] history snapshots written');
  }

  console.log(`[fetch] done in ${((Date.now() - startedAt) / 1000).toFixed(1)}s → data/report.json`);
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
