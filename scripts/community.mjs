/**
 * Queue every English poem as a community narration job (poetry#2).
 *
 * usage: node scripts/community.mjs [--dry-run]
 *
 * The job set is `communitySet` in web/src/audio/config.json: Kokoro v1.0, af_heart, English,
 * audio/mp4. Without one, a set is created and its id written there (the workflow commits it).
 * The platform is called with this workflow run's GitHub OIDC token, which it accepts only from
 * main of this repository. --dry-run lists the jobs and calls nothing.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { englishJobs } from '../web/src/lib/narration.mjs';

const API = 'https://api.freeappstore.online';
const APP = 'poetry';
const CONFIG = new URL('../web/src/audio/config.json', import.meta.url);
const CATALOG = new URL('../web/src/catalog/en.json', import.meta.url);
const MAX_BYTES = 25_000_000;
const BATCH_JOBS = 500;
const BATCH_CHARS = 4_000_000;

async function oidcToken() {
  const requestUrl = process.env.ACTIONS_ID_TOKEN_REQUEST_URL;
  const requestToken = process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN;
  if (!requestUrl || !requestToken) {
    throw new Error('Missing Actions OIDC environment. Run this from the community-narration workflow.');
  }
  const url = `${requestUrl}&audience=${encodeURIComponent(API)}`;
  const response = await fetch(url, { headers: { Authorization: `Bearer ${requestToken}` } });
  if (!response.ok) throw new Error(`OIDC ${response.status} ${await response.text()}`);
  const body = await response.json();
  if (typeof body.value !== 'string' || !body.value) throw new Error('OIDC response had no token');
  return body.value;
}

async function call(token, path, body) {
  const response = await fetch(`${API}/v1${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      // Cloudflare refuses the runtime's default agent (error 1010).
      'User-Agent': 'poetry-community-narration (+https://github.com/freeappstore-online/poetry)',
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`POST ${path}: ${response.status} ${text}`);
  return JSON.parse(text);
}

function batches(jobs) {
  const groups = [];
  let batch = [];
  let size = 0;
  for (const job of jobs) {
    const weight = JSON.stringify(job).length;
    if (batch.length && (batch.length === BATCH_JOBS || size + weight > BATCH_CHARS)) {
      groups.push(batch);
      batch = [];
      size = 0;
    }
    batch.push(job);
    size += weight;
  }
  if (batch.length) groups.push(batch);
  return groups;
}

const dryRun = process.argv.includes('--dry-run');
const poems = JSON.parse(readFileSync(CATALOG, 'utf8'));
const { jobs, skipped } = englishJobs(poems);
for (const id of skipped) console.log(`::warning::${id}: over 100000 characters, not queued`);
const characters = jobs.reduce((sum, job) => sum + job.input.text.length, 0);
console.log(`${jobs.length} English poem(s), ${characters} characters`);
if (dryRun) {
  for (const job of jobs) console.log(`  ${job.key}: ${job.input.text.length} chars`);
  process.exit(0);
}
if (jobs.length === 0) process.exit(0);

const config = JSON.parse(readFileSync(CONFIG, 'utf8'));
const token = await oidcToken();
let setId = config.communitySet;
if (!setId) {
  const created = await call(token, `/apps/${APP}/generation/sets`, {
    kind: 'tts',
    model: 'kokoro',
    modelVersion: 'v1.0',
    params: { voice: config.voice },
    language: config.language,
    formats: ['audio/mp4'],
    maxBytes: MAX_BYTES,
    replicas: 1,
  });
  setId = created.set.id;
  config.communitySet = setId;
  writeFileSync(CONFIG, `${JSON.stringify(config, null, 2)}\n`);
  console.log(`created job set ${setId}`);
}

const status = {};
for (const batch of batches(jobs)) {
  const result = await call(token, `/apps/${APP}/generation/sets/${setId}/jobs`, { jobs: batch });
  for (const job of result.jobs) status[job.status] = (status[job.status] ?? 0) + 1;
}
console.log(`set ${setId}: ${Object.entries(status).sort().map(([name, count]) => `${count} ${name}`).join(', ')}`);
