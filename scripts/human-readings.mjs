import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const API = 'https://api.freeappstore.online';
const items = ['en', 'ru'].flatMap(language => JSON.parse(readFileSync(new URL(`../web/src/catalog/${language}.json`, import.meta.url), 'utf8'))).map(poem => ({
  key: poem.id, title: poem.title, language: poem.language,
  textHash: createHash('sha256').update(poem.stanzas.map(stanza => stanza.join('\n')).join('\n\n')).digest('hex'),
}));
if (process.argv.includes('--dry-run')) { console.log(`${items.length} public works accepting human readings`); process.exit(0); }
const oidc = await fetch(`${process.env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=${encodeURIComponent(API)}`, { headers: { Authorization: `Bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` } });
if (!oidc.ok) throw new Error(`OIDC failed (${oidc.status})`);
const { value } = await oidc.json();
const response = await fetch(`${API}/v1/apps/poetry/readings/catalog`, { method: 'PUT', headers: { Authorization: `Bearer ${value}`, 'Content-Type': 'application/json', 'User-Agent': 'poetry-human-readings (+https://github.com/freeappstore-online/poetry)' }, body: JSON.stringify({ items }) });
if (!response.ok) throw new Error(`Register readings catalog: ${response.status} ${await response.text()}`);
console.log(`Registered ${items.length} public works for human readings.`);
