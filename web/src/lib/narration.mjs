/** Spoken lines, matching web/src/lib/poems.ts `spokenLines` + `narrationText`. */
export function narrationText(poem) {
  const lines = [];
  for (const stanza of poem.stanzas ?? []) {
    for (const raw of stanza) {
      const text = String(raw).replace(/\s+/g, ' ').trim();
      if (text) lines.push(text);
    }
  }
  return lines.join('\n');
}

const MAX_TEXT = 100_000;

/**
 * One community job per English poem. Russian is omitted: Kokoro v1.0 has no Russian voice,
 * and the browser runner speaks English only.
 */
export function englishJobs(poems) {
  const jobs = [];
  const skipped = [];
  for (const poem of poems) {
    if (poem.language !== 'en') continue;
    const text = narrationText(poem);
    if (!text) continue;
    if (text.length > MAX_TEXT) {
      skipped.push(poem.id);
      continue;
    }
    jobs.push({ key: poem.id, input: { text } });
  }
  return { jobs, skipped };
}
