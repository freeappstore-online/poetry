/**
 * Mono spoken-word level preparation. BS.1770 K-weighting and gated integrated
 * loudness; gain and a bounded lookahead limiter preserve the performance.
 * See docs/reading-loudness.md for the product target, meter limits and sources.
 */
export const READING_TARGET_LUFS = -18;
export const READING_PEAK_CEILING_DB = -2;
export const READING_MAX_BOOST_DB = 12;
export const READING_MAX_LIMITER_REDUCTION_DB = 6;

export interface LoudnessReport {
	status: "ready" | "limited" | "silent" | "too-short";
	inputLufs: number | null;
	outputLufs: number | null;
	targetLufs: number;
	gainDb: number;
	/** Oversampled estimate, not a certified broadcast meter. */
	truePeakDb: number | null;
	inputTruePeakDb: number | null;
	peakLimited: boolean;
	gainLimited: boolean;
	clippedInput: boolean;
	limiterApplied: boolean;
	limiterReductionDb: number;
}

export interface NormalizedReading {
	samples: Float32Array;
	report: LoudnessReport;
}

interface Biquad {
	b0: number;
	b1: number;
	b2: number;
	a1: number;
	a2: number;
}

const powerDb = (power: number) => -0.691 + 10 * Math.log10(power);
const amplitudeDb = (amplitude: number) =>
	amplitude > 0 ? 20 * Math.log10(amplitude) : null;

/** Bilinear-transform coefficients preserve the BS.1770 response at other rates. */
function weighting(sampleRate: number): [Biquad, Biquad] {
	const k = Math.tan((Math.PI * 1681.974450955533) / sampleRate);
	const q = 0.7071752369554196;
	const vh = 10 ** (3.999843853973347 / 20);
	const vb = vh ** 0.4996667741545416;
	const a0 = 1 + k / q + k * k;
	const shelf = {
		b0: (vh + (vb * k) / q + k * k) / a0,
		b1: (2 * (k * k - vh)) / a0,
		b2: (vh - (vb * k) / q + k * k) / a0,
		a1: (2 * (k * k - 1)) / a0,
		a2: (1 - k / q + k * k) / a0,
	};
	const h = Math.tan((Math.PI * 38.13547087602444) / sampleRate);
	const hq = 0.5003270373238773;
	const h0 = 1 + h / hq + h * h;
	return [
		shelf,
		{
			b0: 1,
			b1: -2,
			b2: 1,
			a1: (2 * (h * h - 1)) / h0,
			a2: (1 - h / hq + h * h) / h0,
		},
	];
}

function validate(samples: Float32Array, sampleRate: number) {
	if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 96000)
		throw new Error("Use audio sampled between 8 and 96 kHz.");
	if (samples.length > sampleRate * 30 * 60)
		throw new Error("Recordings must be no longer than 30 minutes.");
}

/** Mono BS.1770 integrated loudness: 400ms blocks, 75% overlap, two-stage gate. */
export function integratedLoudness(
	samples: Float32Array,
	sampleRate: number,
): number | null {
	validate(samples, sampleRate);
	const block = Math.round(sampleRate * 0.4),
		hop = Math.round(sampleRate * 0.1);
	if (samples.length < block) return null;
	const [s, h] = weighting(sampleRate);
	const ring = new Float64Array(block),
		energies: number[] = [];
	let s1 = 0,
		s2 = 0,
		h1 = 0,
		h2 = 0,
		energy = 0;
	for (let i = 0; i < samples.length; i++) {
		const x = samples[i];
		if (!Number.isFinite(x))
			throw new Error("The audio contains invalid samples.");
		const y = s.b0 * x + s1;
		s1 = s.b1 * x - s.a1 * y + s2;
		s2 = s.b2 * x - s.a2 * y;
		const z = h.b0 * y + h1;
		h1 = h.b1 * y - h.a1 * z + h2;
		h2 = h.b2 * y - h.a2 * z;
		const squared = z * z,
			at = i % block;
		energy += squared - ring[at];
		ring[at] = squared;
		if (i + 1 >= block && (i + 1 - block) % hop === 0)
			energies.push(Math.max(0, energy / block));
	}
	const absolute = energies.filter(
		(value) => value > 0 && powerDb(value) > -70,
	);
	if (!absolute.length) return null;
	const mean =
		absolute.reduce((sum, value) => sum + value, 0) / absolute.length;
	const relativeGate = powerDb(mean) - 10;
	const gated = absolute.filter((value) => powerDb(value) > relativeGate);
	if (!gated.length) return null;
	return powerDb(gated.reduce((sum, value) => sum + value, 0) / gated.length);
}

// BS.1770 Annex 2's four polyphase FIRs. The estimate also retains actual sample
// peaks. A -2dB estimated ceiling leaves headroom for interpolation error.
const PEAK_FILTERS = [
	[
		0.001708984375, 0.010986328125, -0.0196533203125, 0.033203125,
		-0.0594482421875, 0.1373291015625, 0.97216796875, -0.102294921875,
		0.047607421875, -0.026611328125, 0.014892578125, -0.00830078125,
	],
	[
		-0.0291748046875, 0.029296875, -0.0517578125, 0.089111328125,
		-0.16650390625, 0.465087890625, 0.77978515625, -0.2003173828125, 0.1015625,
		-0.0582275390625, 0.0330810546875, -0.0189208984375,
	],
	[
		-0.0189208984375, 0.0330810546875, -0.0582275390625, 0.1015625,
		-0.2003173828125, 0.77978515625, 0.465087890625, -0.16650390625,
		0.089111328125, -0.0517578125, 0.029296875, -0.0291748046875,
	],
	[
		-0.00830078125, 0.014892578125, -0.026611328125, 0.047607421875,
		-0.102294921875, 0.97216796875, 0.1373291015625, -0.0594482421875,
		0.033203125, -0.0196533203125, 0.010986328125, 0.001708984375,
	],
];
const PEAK_FILTER_BOUND = Math.max(
	...PEAK_FILTERS.map((taps) =>
		taps.reduce((sum, value) => sum + Math.abs(value), 0),
	),
);

// Resamplers may reflect file boundaries rather than zero-pad them. That can
// expose larger peaks in a cut ending near Nyquist. Check those short edges
// with a longer, eight-phase windowed-sinc interpolator and reflected padding.
const EDGE_RADIUS = 32;
const EDGE_FILTERS = Array.from({ length: 8 }, (_, phase) => {
	const taps = Array.from({ length: EDGE_RADIUS * 2 }, (_, i) => {
		const distance = phase / 8 - (i - EDGE_RADIUS + 1);
		const sinc =
			distance === 0 ? 1 : Math.sin(Math.PI * distance) / (Math.PI * distance);
		return Math.abs(distance) < EDGE_RADIUS
			? sinc * (0.5 + 0.5 * Math.cos((Math.PI * distance) / EDGE_RADIUS))
			: 0;
	});
	const sum = taps.reduce((total, value) => total + value, 0);
	return taps.map((value) => value / sum);
});
function boundaryPeak(samples: Float32Array) {
	let peak = 0;
	const length = samples.length;
	for (const start of [0, Math.max(0, length - EDGE_RADIUS)]) {
		for (let i = start; i < Math.min(length, start + EDGE_RADIUS); i++) {
			for (const taps of EDGE_FILTERS) {
				let value = 0;
				for (let tap = 0; tap < taps.length; tap++) {
					const at = i + tap - EDGE_RADIUS + 1;
					const modulo = ((at % (length * 2)) + length * 2) % (length * 2);
					const reflected = modulo < length ? modulo : 2 * length - 1 - modulo;
					value += samples[reflected] * taps[tap];
				}
				peak = Math.max(peak, Math.abs(value));
			}
		}
	}
	return peak;
}

/** Fourfold oversampled peak estimate, including zero-padded file boundaries. */
export function truePeakAmplitude(
	samples: Float32Array,
	onProgress?: (progress: number) => void,
): number {
	let peak = 0;
	for (const sample of samples) {
		if (!Number.isFinite(sample))
			throw new Error("The audio contains invalid samples.");
		peak = Math.max(peak, Math.abs(sample));
	}
	if (!peak) return 0;
	peak = Math.max(peak, boundaryPeak(samples));
	const length = samples.length + 11;
	for (let start = 0; start < length; start += 256) {
		const end = Math.min(length, start + 256);
		let bound = 0;
		for (
			let i = Math.max(0, start - 11);
			i < Math.min(samples.length, end);
			i++
		)
			bound = Math.max(bound, Math.abs(samples[i]));
		// Triangle inequality: entire quiet blocks cannot exceed the known peak.
		if (bound * PEAK_FILTER_BOUND > peak) {
			for (let i = start; i < end; i++) {
				for (const taps of PEAK_FILTERS) {
					let value = 0;
					for (let tap = 0; tap < 12; tap++) {
						const at = i - tap;
						if (at >= 0 && at < samples.length)
							value += samples[at] * taps[tap];
					}
					peak = Math.max(peak, Math.abs(value));
				}
			}
		}
		if (start % 16384 === 0) onProgress?.(start / length);
	}
	onProgress?.(1);
	return peak;
}

/** Five-ms lookahead, fast attack and gentle 80ms recovery; no hard clipping. */
function limitPeaks(samples: Float32Array, sampleRate: number, gainDb: number) {
	const gain = 10 ** (gainDb / 20),
		ceiling = 10 ** (READING_PEAK_CEILING_DB / 20);
	const lookahead = Math.max(1, Math.round(sampleRate * 0.005));
	const indices = new Uint32Array(lookahead + 2);
	const output = new Float32Array(samples.length);
	const attack = Math.exp(-1 / (sampleRate * 0.0005)),
		release = Math.exp(-1 / (sampleRate * 0.08));
	let head = 0,
		tail = 0,
		next = 0,
		envelope = 1,
		minimum = 1;
	for (let i = 0; i < samples.length; i++) {
		while (head < tail && indices[head % indices.length] < i) head++;
		while (next < samples.length && next <= i + lookahead) {
			const value = Math.abs(samples[next]);
			while (
				tail > head &&
				Math.abs(samples[indices[(tail - 1) % indices.length]]) <= value
			)
				tail--;
			indices[tail++ % indices.length] = next++;
		}
		const peak = Math.abs(samples[indices[head % indices.length]]) * gain;
		const desired = peak > ceiling ? ceiling / peak : 1;
		const coefficient = desired < envelope ? attack : release;
		envelope = desired + coefficient * (envelope - desired);
		minimum = Math.min(minimum, envelope);
		output[i] = samples[i] * gain * envelope;
	}
	return {
		samples: output,
		reductionDb: minimum < 1 ? -20 * Math.log10(minimum) : 0,
	};
}

/**
 * Returns a new buffer, leaving the source untouched. Normal speech receives
 * constant gain with mild transient peak protection; excessive treatment is
 * explicitly reported instead of applying heavy compression. Run off-thread.
 */
export function normalizeReading(
	samples: Float32Array,
	sampleRate: number,
	onProgress?: (progress: number) => void,
): NormalizedReading {
	validate(samples, sampleRate);
	const inputLufs = integratedLoudness(samples, sampleRate);
	const inputPeak = truePeakAmplitude(samples, (progress) =>
		onProgress?.(0.15 + progress * 0.7),
	);
	const inputTruePeakDb = amplitudeDb(inputPeak);
	const clippedInput = samples.some((sample) => Math.abs(sample) >= 0.99997);
	const report: LoudnessReport = {
		status:
			samples.length < sampleRate
				? "too-short"
				: inputLufs === null || inputLufs < -60
					? "silent"
					: "ready",
		inputLufs,
		outputLufs: inputLufs,
		targetLufs: READING_TARGET_LUFS,
		gainDb: 0,
		truePeakDb: inputTruePeakDb,
		inputTruePeakDb,
		peakLimited: false,
		gainLimited: false,
		clippedInput,
		limiterApplied: false,
		limiterReductionDb: 0,
	};
	if (report.status === "silent" || report.status === "too-short")
		return { samples: samples.slice(), report };
	let gainDb = Math.min(READING_TARGET_LUFS - inputLufs!, READING_MAX_BOOST_DB);
	let output = new Float32Array(0);
	for (let pass = 0; pass < 3; pass++) {
		const requiredReduction = Math.max(
			0,
			inputTruePeakDb! + gainDb - READING_PEAK_CEILING_DB,
		);
		if (requiredReduction > READING_MAX_LIMITER_REDUCTION_DB) {
			// A highly impulsive/badly distorted input needs a new take or deliberate
			// mastering. Keep it safe; never silently squash it into the target.
			gainDb = Math.min(gainDb, READING_PEAK_CEILING_DB - inputTruePeakDb!);
			output = Float32Array.from(
				samples,
				(sample) => sample * 10 ** (gainDb / 20),
			);
			report.outputLufs = integratedLoudness(output, sampleRate);
			report.truePeakDb = inputTruePeakDb! + gainDb;
			report.peakLimited = true;
			break;
		}
		const limited = limitPeaks(samples, sampleRate, gainDb);
		output = limited.samples;
		let peak = truePeakAmplitude(output);
		const safety = Math.min(1, 10 ** (READING_PEAK_CEILING_DB / 20) / peak);
		if (safety < 1) for (let i = 0; i < output.length; i++) output[i] *= safety;
		peak *= safety;
		report.outputLufs = integratedLoudness(output, sampleRate);
		report.truePeakDb = amplitudeDb(peak);
		report.limiterReductionDb = limited.reductionDb - 20 * Math.log10(safety);
		report.limiterApplied = report.limiterReductionDb > 0.01;
		if (report.limiterReductionDb > READING_MAX_LIMITER_REDUCTION_DB + 0.01) {
			gainDb = Math.min(gainDb, READING_PEAK_CEILING_DB - inputTruePeakDb!);
			output = Float32Array.from(
				samples,
				(sample) => sample * 10 ** (gainDb / 20),
			);
			report.outputLufs = integratedLoudness(output, sampleRate);
			report.truePeakDb = inputTruePeakDb! + gainDb;
			report.limiterApplied = false;
			report.limiterReductionDb = 0;
			report.peakLimited = true;
			break;
		}
		const remaining = READING_TARGET_LUFS - report.outputLufs!;
		if (remaining <= 0.2 || gainDb >= READING_MAX_BOOST_DB - 0.01) break;
		const nextGain = Math.min(READING_MAX_BOOST_DB, gainDb + remaining);
		if (
			inputTruePeakDb! + nextGain - READING_PEAK_CEILING_DB >
			READING_MAX_LIMITER_REDUCTION_DB
		) {
			report.peakLimited = true;
			break;
		}
		if (pass === 2) break;
		gainDb = nextGain;
	}
	report.gainDb = gainDb;
	report.gainLimited =
		report.outputLufs! < READING_TARGET_LUFS - 0.5 &&
		gainDb >= READING_MAX_BOOST_DB - 0.01;
	report.status =
		Math.abs(report.outputLufs! - READING_TARGET_LUFS) > 0.5
			? "limited"
			: "ready";
	onProgress?.(1);
	return { samples: output, report };
}
