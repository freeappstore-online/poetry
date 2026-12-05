/** Mono PCM WAV capture. Works in browsers whose MediaRecorder only emits WebM. */
export function pcmWav(samples: Float32Array[], sampleRate: number): Blob {
	const length = samples.reduce((n, chunk) => n + chunk.length, 0);
	const bytes = new ArrayBuffer(44 + length * 2),
		view = new DataView(bytes);
	const text = (at: number, value: string) =>
		[...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
	text(0, "RIFF");
	view.setUint32(4, 36 + length * 2, true);
	text(8, "WAVEfmt ");
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true);
	view.setUint16(22, 1, true);
	view.setUint32(24, sampleRate, true);
	view.setUint32(28, sampleRate * 2, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	text(36, "data");
	view.setUint32(40, length * 2, true);
	let offset = 44;
	for (const chunk of samples)
		for (const value of chunk) {
			view.setInt16(
				offset,
				Math.round(
					Math.max(-1, Math.min(1, value)) * (value < 0 ? 32768 : 32767),
				),
				true,
			);
			offset += 2;
		}
	return new Blob([bytes], { type: "audio/wav" });
}
export interface ReadingRecorder {
	stop(): Blob;
	cancel(): void;
}
export async function recordReading(
	onLimit: () => void,
): Promise<ReadingRecorder> {
	const stream = await navigator.mediaDevices.getUserMedia({
		audio: { channelCount: 1 },
		video: false,
	});
	let context: AudioContext;
	try {
		context = new AudioContext({ sampleRate: 16000 });
		await context.resume();
	} catch (error) {
		stream.getTracks().forEach((track) => track.stop());
		throw error;
	}
	const input = context.createMediaStreamSource(stream),
		node = context.createScriptProcessor(4096, 1, 1);
	const chunks: Float32Array[] = [];
	let total = 0,
		stopped = false;
	// Keep a WAV within 25 MB even if a browser overrides the requested sample rate.
	const maximum = Math.min(
		context.sampleRate * 30 * 60,
		Math.floor((25_000_000 - 44) / 2),
	);
	node.onaudioprocess = (event) => {
		if (stopped) return;
		const chunk = event.inputBuffer.getChannelData(0).slice(0, maximum - total);
		chunks.push(chunk);
		total += chunk.length;
		if (total >= maximum) onLimit();
	};
	input.connect(node);
	node.connect(context.destination);
	const cancel = () => {
		if (stopped) return;
		stopped = true;
		node.onaudioprocess = null;
		input.disconnect();
		node.disconnect();
		stream.getTracks().forEach((track) => track.stop());
		void context.close();
	};
	return {
		stop: () => {
			cancel();
			return pcmWav(chunks, context.sampleRate);
		},
		cancel,
	};
}
