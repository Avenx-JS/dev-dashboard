#!/usr/bin/env node
/**
 * Collects the roadmap of all repositories from GitHub into
 * .cache/collected/roadmap.json.
 *
 * It needs no checkout of the framework and takes a few seconds, so the
 * workflow runs it more often than the other steps. When GitHub cannot be
 * read, an earlier roadmap.json is left in place: the page then shows the
 * older data with its date, and scripts/status.js fails the run.
 *
 * Usage: GITHUB_TOKEN=… node scripts/collect-roadmap.js [--out .cache/collected]
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib/history.js';
import { fetchRoadmap, githubClient } from './lib/roadmap-source.js';

const i = process.argv.indexOf('--out');
const out = path.resolve(i > -1 ? process.argv[i + 1] : path.join(ROOT, '.cache/collected'));
fs.mkdirSync(out, { recursive: true });

const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
const started = Date.now();
const status = { attemptedAt: new Date().toISOString(), status: 'ok', reason: null };
try {
  if (!token) throw new Error('GITHUB_TOKEN is not set (locally: GITHUB_TOKEN=$(gh auth token))');
  const roadmap = await fetchRoadmap(githubClient(token));
  fs.writeFileSync(path.join(out, 'roadmap.json'), JSON.stringify(roadmap) + '\n');
  for (const r of roadmap.repositories) console.log(`  ${r.name}: ${r.milestones.length} milestones, ${r.issues.length} issues`);
} catch (err) {
  status.status = 'failed';
  status.reason = err.message;
  console.error(`Roadmap not collected: ${err.message}`);
}
status.seconds = Math.round((Date.now() - started) / 100) / 10;
fs.writeFileSync(path.join(out, 'roadmap-status.json'), JSON.stringify(status) + '\n');
