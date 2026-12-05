import { normalizeReading } from "./readingAudio";

interface PrepareMessage {
	samples: Float32Array;
	sampleRate: number;
}
self.onmessage = (event: MessageEvent<PrepareMessage>) => {
	try {
		const result = normalizeReading(
			event.data.samples,
			event.data.sampleRate,
			(progress) => self.postMessage({ progress }),
		);
		self.postMessage({ result }, { transfer: [result.samples.buffer] });
	} catch (error) {
		self.postMessage({
			error:
				error instanceof Error
					? error.message
					: "The recording could not be prepared.",
		});
	}
};
