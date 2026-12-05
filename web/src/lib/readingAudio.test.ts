import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
	integratedLoudness,
	normalizeReading,
	truePeakAmplitude,
} from "./readingAudio";

function tone(rate: number, seconds: number, amplitude = 0.1, frequency = 997) {
	return Float32Array.from(
		{ length: rate * seconds },
		(_, i) => amplitude * Math.sin((2 * Math.PI * frequency * i) / rate),
	);
}

function voiced(rate: number, seconds = 4, amplitude = 0.1) {
	return Float32Array.from({ length: rate * seconds }, (_, i) => {
		const t = i / rate;
		const envelope = Math.sin(2 * Math.PI * 2.7 * t) ** 2;
		return (
			amplitude *
			envelope *
			(Math.sin(2 * Math.PI * 117 * t) +
				0.4 * Math.sin(2 * Math.PI * 351 * t) +
				0.2 * Math.sin(2 * Math.PI * 2100 * t))
		);
	});
}

it("measures the BS.1770 reference tone and gates pauses without peak normalization", () => {
	expect(integratedLoudness(tone(48000, 3), 48000)).toBeCloseTo(-23.01, 1);
	const speech = voiced(16000);
	const withSilence = new Float32Array(speech.length + 16000 * 4);
	withSilence.set(speech, 16000 * 2);
	expect(
		Math.abs(
			integratedLoudness(withSilence, 16000)! -
				integratedLoudness(speech, 16000)!,
		),
	).toBeLessThan(0.5);
	const samePeak = tone(16000, 4, Math.max(...speech));
	expect(
		Math.abs(
			integratedLoudness(speech, 16000)! - integratedLoudness(samePeak, 16000)!,
		),
	).toBeGreaterThan(2);
});

it("matches quieter and louder voices to the target, retaining source samples", () => {
	const quieter = voiced(16000, 4, 0.1),
		louder = voiced(16000, 4, 0.3);
	const before = quieter.slice();
	const a = normalizeReading(quieter, 16000),
		b = normalizeReading(louder, 16000);
	expect(a.report.status).toBe("ready");
	expect(b.report.status).toBe("ready");
	expect(a.report.outputLufs).toBeCloseTo(-18, 1);
	expect(b.report.outputLufs).toBeCloseTo(-18, 1);
	expect(a.samples).not.toBe(quieter);
	expect(quieter).toEqual(before);
	expect(a.report.truePeakDb!).toBeLessThanOrEqual(-1.99);
});

it("protects brief loud peaks with a bounded limiter and remeasures the result", () => {
	const samples = tone(16000, 4, 0.09);
	samples[16000] = 0.6;
	const result = normalizeReading(samples, 16000);
	expect(result.report.status).toBe("ready");
	expect(result.report.limiterApplied).toBe(true);
	expect(result.report.limiterReductionDb).toBeGreaterThan(0);
	expect(result.report.limiterReductionDb).toBeLessThanOrEqual(6.1);
	expect(result.report.outputLufs).toBeCloseTo(
		integratedLoudness(result.samples, 16000)!,
		5,
	);
	expect(result.report.truePeakDb!).toBeLessThanOrEqual(-1.99);
});

it("reports silence, too-short, clipped and excessively quiet inputs honestly", () => {
	expect(normalizeReading(new Float32Array(16000), 16000).report.status).toBe(
		"silent",
	);
	expect(normalizeReading(tone(16000, 0.5), 16000).report.status).toBe(
		"too-short",
	);
	const quiet = normalizeReading(tone(16000, 2, 0.005), 16000);
	expect(quiet.report.status).toBe("limited");
	expect(quiet.report.gainLimited).toBe(true);
	const impulsive = tone(16000, 2, 0.01);
	impulsive[8000] = 1.1;
	const result = normalizeReading(impulsive, 16000);
	expect(result.report.clippedInput).toBe(true);
	expect(result.report.peakLimited).toBe(true);
	expect(result.report.status).toBe("limited");
	expect(result.report.limiterApplied).toBe(false);
	expect(() => normalizeReading(new Float32Array([NaN, 1]), 16000)).toThrow(
		/invalid samples/,
	);
});

it("detects inter-sample peaks and boundaries rather than only the sampled maximum", () => {
	const high = tone(48000, 1, 0.8, 12000);
	for (let i = 0; i < high.length; i++)
		high[i] = 0.8 * Math.sin((2 * Math.PI * 12000 * i) / 48000 + Math.PI / 4);
	expect(truePeakAmplitude(high)).toBeGreaterThan(Math.max(...high) * 1.2);
	expect(truePeakAmplitude(new Float32Array([1]))).toBeGreaterThanOrEqual(1);
});

const hasReference =
	spawnSync("ffmpeg", ["-version"], { stdio: "ignore" }).status === 0;
it("has the independent FFmpeg reference meter on CI", () => {
	if (process.env.CI)
		expect(hasReference, "Install FFmpeg in the Actions validation setup").toBe(
			true,
		);
});

function reference(samples: Float32Array, rate: number) {
	const process = spawnSync(
		"ffmpeg",
		[
			"-hide_banner",
			"-f",
			"f32le",
			"-ar",
			String(rate),
			"-ac",
			"1",
			"-i",
			"pipe:0",
			"-af",
			"loudnorm=I=-18:TP=-1:LRA=11:print_format=json",
			"-f",
			"null",
			"-",
		],
		{
			input: Buffer.from(
				samples.buffer,
				samples.byteOffset,
				samples.byteLength,
			),
			encoding: "utf8",
			maxBuffer: 4 * 1024 * 1024,
		},
	);
	expect(process.status, process.stderr).toBe(0);
	const json = /\{\s*"input_i"[\s\S]*?\}/.exec(process.stderr)?.[0];
	if (!json) throw new Error("FFmpeg did not produce loudness statistics");
	const report = JSON.parse(json) as { input_i: string; input_tp: string };
	return { lufs: Number(report.input_i), truePeak: Number(report.input_tp) };
}

describe.skipIf(!hasReference)("independent FFmpeg measurements", () => {
	it("agrees with the gated reference for different rates, pauses and real speech", () => {
		for (const rate of [16000, 24000, 44100, 48000]) {
			const samples = voiced(rate);
			expect(
				Math.abs(
					integratedLoudness(samples, rate)! - reference(samples, rate).lufs,
				),
			).toBeLessThan(0.2);
		}
		const file = fileURLToPath(
			new URL("../../public/audio/en-sonnet-18.m4a", import.meta.url),
		);
		const decoded = spawnSync(
			"ffmpeg",
			[
				"-v",
				"error",
				"-i",
				file,
				"-t",
				"5",
				"-ar",
				"16000",
				"-ac",
				"1",
				"-f",
				"f32le",
				"-",
			],
			{ maxBuffer: 2 * 1024 * 1024 },
		);
		expect(decoded.status).toBe(0);
		const raw = decoded.stdout;
		const samples = new Float32Array(
			raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
		);
		expect(
			Math.abs(
				integratedLoudness(samples, 16000)! - reference(samples, 16000).lufs,
			),
		).toBeLessThan(0.2);
	});
	it("exports target-level audio with safe real inter-sample peaks", () => {
		for (const rate of [16000, 48000]) {
			const samples = voiced(rate, 4, 0.1);
			samples[rate] = 0.3;
			const prepared = normalizeReading(samples, rate);
			const measured = reference(prepared.samples, rate);
			expect(prepared.report.status).toBe("ready");
			expect(Math.abs(measured.lufs + 18)).toBeLessThan(0.3);
			expect(measured.truePeak).toBeLessThanOrEqual(-1);
		}
	});
	it("keeps inter-sample estimates within the conservative safety margin", () => {
		for (const rate of [16000, 48000])
			for (const frequency of [rate / 4, rate * 0.475]) {
				const samples = Float32Array.from(
					{ length: rate },
					(_, i) =>
						0.8 * Math.sin((2 * Math.PI * frequency * i) / rate + Math.PI / 4),
				);
				const estimated = 20 * Math.log10(truePeakAmplitude(samples));
				expect(reference(samples, rate).truePeak - estimated).toBeLessThan(0.8);
			}
	});
});
