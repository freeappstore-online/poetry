/** Production asset preparation: run on the GitHub Actions build runner. */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const audioDir = join(root, 'web/public/audio');
const target = { integratedLufs: -18, maximumTruePeakDbtp: -1, encoderTruePeakDbtp: -2 };
const analyzeOnly = process.argv.includes('--analyze');
const verifyOnly = process.argv.includes('--verify');
const files = readdirSync(audioDir).filter(name => /^en-[a-z0-9-]+\.m4a$/.test(name)).sort();
if (!files.length) throw new Error('No bundled readings found');

function ffmpeg(args) {
  return execFileSync('ffmpeg', ['-nostdin', '-hide_banner', '-nostats', ...args], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 2_000_000,
  });
}
function measure(path) {
  // loudnorm prints its JSON to stderr even when the decoded audio is discarded.
  const result = measureProcess(path);
  const match = /\{\s*"input_i"[\s\S]*?\}/.exec(result.stderr);
  if (!match) throw new Error(`Missing loudness measurement for ${path}`);
  const data = JSON.parse(match[0]);
  const values = Object.fromEntries(Object.entries(data).map(([key, value]) => [key, Number(value)]));
  for (const key of ['input_i', 'input_tp', 'input_lra', 'input_thresh', 'target_offset']) {
    if (!Number.isFinite(values[key])) throw new Error(`Unmeasurable ${key} in ${path}`);
  }
  return values;
}

// Kept separate so child output, including successful stderr, is never printed verbatim.
function measureProcess(path) {
  const result = spawnSync('ffmpeg', ['-nostdin', '-hide_banner', '-nostats', '-i', path,
    '-af', 'loudnorm=I=-18:TP=-2:LRA=50:print_format=json', '-f', 'null', '-'], {
    encoding: 'utf8', maxBuffer: 2_000_000,
  });
  if (result.error || result.status !== 0) throw new Error(`Audio measurement failed: ${path}`);
  return result;
}
function duration(path) {
  const value = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1', path], { encoding: 'utf8' }));
  if (!Number.isFinite(value)) throw new Error(`Missing duration for ${path}`);
  return value;
}
const sha = path => createHash('sha256').update(readFileSync(path)).digest('hex');
function assertLevel(name, measured) {
  if (Math.abs(measured.input_i - target.integratedLufs) > 0.5 || measured.input_tp > target.maximumTruePeakDbtp) {
    throw new Error(`${name}: ${measured.input_i} LUFS / ${measured.input_tp} dBTP misses the publication target`);
  }
}

const report = { version: 1, target, recordings: {} };
for (const name of files) {
  const path = join(audioDir, name);
  const before = measure(path);
  if (analyzeOnly || verifyOnly) {
    if (verifyOnly) assertLevel(name, before);
    console.log(`${name}: ${before.input_i.toFixed(2)} LUFS, ${before.input_tp.toFixed(2)} dBTP`);
    continue;
  }
  const originalSha256 = sha(path), originalDuration = duration(path);
  const temp = mkdtempSync(join(tmpdir(), 'poetry-level-'));
  try {
    const output = join(temp, name);
    const filter = `loudnorm=I=-18:TP=-2:LRA=50:measured_I=${before.input_i}:measured_TP=${before.input_tp}`
      + `:measured_LRA=${before.input_lra}:measured_thresh=${before.input_thresh}`
      + `:offset=${before.target_offset}:linear=false`;
    ffmpeg(['-y', '-i', path, '-map', '0:a:0', '-vn', '-af', filter,
      '-ar', '48000', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', output]);
    const after = measure(output);
    assertLevel(name, after);
    if (Math.abs(duration(output) - originalDuration) > 0.1) throw new Error(`${name}: duration changed; sentence timings may be invalid`);
    report.recordings[name.slice(0, -4)] = {
      originalSha256, publishedSha256: sha(output),
      originalIntegratedLufs: before.input_i, originalTruePeakDbtp: before.input_tp,
      integratedLufs: after.input_i, truePeakDbtp: after.input_tp,
    };
    renameSync(output, path);
    console.log(`${name}: ${before.input_i.toFixed(2)} → ${after.input_i.toFixed(2)} LUFS, peak ${after.input_tp.toFixed(2)} dBTP`);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
if (!analyzeOnly && !verifyOnly) {
  writeFileSync(join(audioDir, 'loudness.json'), JSON.stringify(report, null, 2) + '\n');
}
