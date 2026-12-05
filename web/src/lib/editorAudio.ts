/** Non-destructive cuts use frames in the original decoded recording. */
export interface ReadingEdit {
	version: 1;
	sampleRate: number;
	sourceFrames: number;
	segments: Array<[number, number]>;
}

export interface ReadingSource {
	samples: Float32Array;
	sampleRate: number;
}

export const READING_SAMPLE_RATE = 16000;
export const MAX_SOURCE_SECONDS = 30 * 60;
export const MAX_EDIT_PARTS = 256;

export function originalEdit(source: ReadingSource): ReadingEdit {
	return {
		version: 1,
		sampleRate: source.sampleRate,
		sourceFrames: source.samples.length,
		segments: [[0, source.samples.length]],
	};
}

export function editFrames(edit: ReadingEdit): number {
	return edit.segments.reduce((total, [start, end]) => total + end - start, 0);
}

export function validReadingEdit(
	value: unknown,
	source: ReadingSource,
): value is ReadingEdit {
	if (!value || typeof value !== "object") return false;
	const edit = value as ReadingEdit;
	if (
		edit.version !== 1 ||
		edit.sampleRate !== source.sampleRate ||
		edit.sourceFrames !== source.samples.length ||
		!Array.isArray(edit.segments) ||
		!edit.segments.length ||
		edit.segments.length > MAX_EDIT_PARTS
	)
		return false;
	let previous = 0;
	for (const range of edit.segments) {
		if (!Array.isArray(range) || range.length !== 2) return false;
		const [start, end] = range;
		if (
			!Number.isInteger(start) ||
			!Number.isInteger(end) ||
			start < previous ||
			end <= start ||
			end > source.samples.length
		)
			return false;
		previous = end;
	}
	return true;
}

/** A range in the current timeline, mapped back to the immutable source. */
export function sliceReadingEdit(
	edit: ReadingEdit,
	start: number,
	end: number,
): ReadingEdit {
	const total = editFrames(edit);
	if (
		!Number.isInteger(start) ||
		!Number.isInteger(end) ||
		start < 0 ||
		end > total ||
		end <= start
	)
		throw new Error("Choose a selection inside the recording.");
	const segments: Array<[number, number]> = [];
	let cursor = 0;
	for (const [from, to] of edit.segments) {
		const length = to - from;
		const left = Math.max(start, cursor),
			right = Math.min(end, cursor + length);
		if (right > left)
			segments.push([from + left - cursor, from + right - cursor]);
		cursor += length;
	}
	return { ...edit, segments };
}

export function deleteReadingSelection(
	edit: ReadingEdit,
	start: number,
	end: number,
): ReadingEdit {
	const total = editFrames(edit);
	if (
		start < 0 ||
		end > total ||
		start >= end ||
		!Number.isInteger(start) ||
		!Number.isInteger(end)
	)
		throw new Error("Choose a selection inside the recording.");
	if (start === 0 && end === total)
		throw new Error("Keep at least one second of the reading.");
	const segments = [
		...(start > 0 ? sliceReadingEdit(edit, 0, start).segments : []),
		...(end < total ? sliceReadingEdit(edit, end, total).segments : []),
	];
	if (segments.length > MAX_EDIT_PARTS)
		throw new Error(
			"This draft has many cuts. Keep the current edit or reset to the original.",
		);
	return { ...edit, segments };
}

export function renderReadingEdit(
	source: ReadingSource,
	edit: ReadingEdit,
): Float32Array {
	if (!validReadingEdit(edit, source))
		throw new Error("The saved edits do not match this recording.");
	const result = new Float32Array(editFrames(edit));
	let offset = 0;
	for (const [start, end] of edit.segments) {
		result.set(source.samples.subarray(start, end), offset);
		offset += end - start;
	}
	// Tiny edge ramps avoid clicks at a crop or a removed mistake. No silence is added.
	const ramp = Math.min(
		Math.round(source.sampleRate * 0.004),
		Math.floor(result.length / 2),
	);
	const joins: number[] = [0];
	let cursor = 0;
	for (const [start, end] of edit.segments) {
		cursor += end - start;
		joins.push(cursor);
	}
	for (const join of joins) {
		for (let i = 0; i < ramp; i++) {
			const gain = i / ramp;
			if (join + i < result.length) result[join + i] *= gain;
			if (join - i - 1 >= 0) result[join - i - 1] *= gain;
		}
	}
	return result;
}

export function waveformPath(
	samples: Float32Array,
	width = 800,
	height = 120,
): string {
	if (!samples.length) return "";
	const bins = Math.min(width, samples.length),
		stride = samples.length / bins;
	const lines: string[] = [];
	for (let bin = 0; bin < bins; bin++) {
		let minimum = 0,
			maximum = 0;
		for (
			let frame = Math.floor(bin * stride);
			frame < Math.floor((bin + 1) * stride);
			frame++
		) {
			minimum = Math.min(minimum, samples[frame]);
			maximum = Math.max(maximum, samples[frame]);
		}
		const x = ((bin + 0.5) / bins) * width;
		lines.push(
			`M${x.toFixed(2)} ${(((1 - Math.min(1, maximum)) * height) / 2).toFixed(2)}V${(((1 - Math.max(-1, minimum)) * height) / 2).toFixed(2)}`,
		);
	}
	return lines.join("");
}

/** Draw a long cut list without allocating another full recording just for the display. */
export function editedWaveformPath(
	source: ReadingSource,
	edit: ReadingEdit,
	width = 800,
	height = 120,
): string {
	const count = editFrames(edit),
		bins = Math.min(width, count);
	if (!count) return "";
	const lines: string[] = [];
	let part = 0,
		cursor = 0;
	for (let bin = 0; bin < bins; bin++) {
		const end = Math.floor(((bin + 1) / bins) * count);
		let minimum = 0,
			maximum = 0;
		for (let frame = Math.floor((bin / bins) * count); frame < end; frame++) {
			while (
				part + 1 < edit.segments.length &&
				frame >= cursor + edit.segments[part][1] - edit.segments[part][0]
			) {
				cursor += edit.segments[part][1] - edit.segments[part][0];
				part++;
			}
			const value = source.samples[edit.segments[part][0] + frame - cursor];
			minimum = Math.min(minimum, value);
			maximum = Math.max(maximum, value);
		}
		const x = ((bin + 0.5) / bins) * width;
		lines.push(
			`M${x.toFixed(2)} ${(((1 - Math.min(1, maximum)) * height) / 2).toFixed(2)}V${(((1 - Math.max(-1, minimum)) * height) / 2).toFixed(2)}`,
		);
	}
	return lines.join("");
}

/** Decode locally at a voice-friendly rate; the source file never leaves this device. */
export async function decodeReadingSource(file: Blob): Promise<ReadingSource> {
	const context = new OfflineAudioContext(1, 1, READING_SAMPLE_RATE);
	let audio: AudioBuffer;
	try {
		audio = await context.decodeAudioData(await file.arrayBuffer());
	} catch {
		throw new Error(
			"This browser could not open that recording. Choose a playable WAV, M4A/MP4 or Ogg file.",
		);
	}
	if (!audio.length || audio.duration > MAX_SOURCE_SECONDS)
		throw new Error("Choose a recording no longer than 30 minutes.");
	if (audio.numberOfChannels === 1)
		return { samples: audio.getChannelData(0), sampleRate: audio.sampleRate };
	const samples = new Float32Array(audio.length);
	for (let channel = 0; channel < audio.numberOfChannels; channel++) {
		const data = audio.getChannelData(channel);
		for (let frame = 0; frame < data.length; frame++)
			samples[frame] += data[frame] / audio.numberOfChannels;
	}
	return { samples, sampleRate: audio.sampleRate };
}
