export function narrationText(poem: { stanzas?: string[][] }): string;

export function englishJobs(poems: Array<{ id: string; language: string; stanzas?: string[][] }>): {
  jobs: Array<{ key: string; input: { text: string } }>;
  skipped: string[];
};
