#!/usr/bin/env node
/**
 * embed.mjs — inject data/report.json into site/index.html (offline-ready).
 *
 * The dashboard must work offline (file://, sandboxed preview), so the data
 * is embedded inside <script id="injected-data">. Re-run after each pipeline
 * invocation:  node scripts/embed.mjs
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const reportPath = path.join(ROOT, 'data', 'report.json');
const indexPath = path.join(ROOT, 'site', 'index.html');

const report = await readFile(reportPath, 'utf8');
const reportObj = JSON.parse(report);
const payload = JSON.stringify(reportObj).replace(/<\//g, '<\\/');

let html = await readFile(indexPath, 'utf8');
const begin = '<!-- BEGIN INJECTED DATA -->';
const end = '<!-- END INJECTED DATA -->';
const i = html.indexOf(begin);
const j = html.indexOf(end);

if (i === -1 || j === -1 || i > j) throw new Error('markers not found in index.html');

const insertion = `${begin}\n<script type="application/json" id="injected-data">${payload}</script>\n${end}`;
html = html.slice(0, i) + insertion + html.slice(j + end.length);

await writeFile(indexPath, html);
console.log(`[embed] injected ${(payload.length / 1024).toFixed(1)} KB of data into site/index.html`);
