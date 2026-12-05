import { expect, it } from "vitest";
import {
	deleteReadingSelection,
	editFrames,
	originalEdit,
	renderReadingEdit,
	sliceReadingEdit,
	validReadingEdit,
	waveformPath,
} from "./editorAudio";

const source = {
	samples: Float32Array.from({ length: 100 }, (_, i) => i / 100),
	sampleRate: 10,
};

it("maps repeated trimming and deletion to original frames without changing the source", () => {
	const original = originalEdit(source);
	const trimmed = sliceReadingEdit(original, 10, 90);
	const cut = deleteReadingSelection(trimmed, 20, 40);
	expect(cut.segments).toEqual([
		[10, 30],
		[50, 90],
	]);
	expect(editFrames(cut)).toBe(60);
	const again = sliceReadingEdit(cut, 15, 40);
	expect(again.segments).toEqual([
		[25, 30],
		[50, 70],
	]);
	expect(Array.from(renderReadingEdit(source, again))).toEqual(
		Array.from(source.samples.slice(25, 30)).concat(
			Array.from(source.samples.slice(50, 70)),
		),
	);
	expect(original.segments).toEqual([[0, 100]]);
	expect(source.samples[25]).toBeCloseTo(0.25);
});

it("rejects invalid saved ranges and deletion of the complete recording", () => {
	expect(
		validReadingEdit({ ...originalEdit(source), sourceFrames: 200 }, source),
	).toBe(false);
	expect(
		validReadingEdit(
			{
				...originalEdit(source),
				segments: [
					[20, 40],
					[30, 60],
				],
			},
			source,
		),
	).toBe(false);
	expect(() => deleteReadingSelection(originalEdit(source), 0, 100)).toThrow(
		/one second/,
	);
	expect(() => sliceReadingEdit(originalEdit(source), 50, 40)).toThrow(
		/selection/,
	);
});

it("waveform uses both sides of each bin and stays finite for quiet recordings", () => {
	expect(waveformPath(new Float32Array([-1, 1, -0.5, 0.5]), 2, 100)).toBe(
		"M0.50 0.00V100.00M1.50 25.00V75.00",
	);
	expect(waveformPath(new Float32Array(20), 2, 100)).not.toMatch(
		/NaN|Infinity/,
	);
});

it("smooths edit joins without changing duration or mutating original PCM", () => {
	const recording = {
		samples: new Float32Array(400).fill(0.5),
		sampleRate: 1000,
	};
	const edited = deleteReadingSelection(originalEdit(recording), 100, 200);
	const rendered = renderReadingEdit(recording, edited);
	expect(rendered.length).toBe(300);
	expect(rendered[0]).toBe(0);
	expect(rendered[99]).toBe(0);
	expect(rendered[100]).toBe(0);
	expect(rendered[299]).toBe(0);
	expect(rendered[50]).toBe(0.5);
	expect(recording.samples[100]).toBe(0.5);
});
