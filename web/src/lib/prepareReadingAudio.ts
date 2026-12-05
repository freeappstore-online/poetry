import type { NormalizedReading } from "./readingAudio";

/**
 * Off-thread preparation. Transfers (detaches) the provided *rendered copy*;
 * never pass the immutable editor source. Aborting terminates computation.
 */
export function prepareReadingAudio(
	samples: Float32Array,
	sampleRate: number,
	options: {
		signal?: AbortSignal;
		onProgress?: (progress: number) => void;
	} = {},
): Promise<NormalizedReading> {
	return new Promise((resolve, reject) => {
		if (options.signal?.aborted) {
			reject(new DOMException("Preparation cancelled.", "AbortError"));
			return;
		}
		const worker = new Worker(
			new URL("./readingAudio.worker.ts", import.meta.url),
			{ type: "module" },
		);
		const finish = () => {
			options.signal?.removeEventListener("abort", abort);
			worker.terminate();
		};
		const abort = () => {
			finish();
			reject(new DOMException("Preparation cancelled.", "AbortError"));
		};
		options.signal?.addEventListener("abort", abort, { once: true });
		worker.onmessage = (
			event: MessageEvent<{
				progress?: number;
				result?: NormalizedReading;
				error?: string;
			}>,
		) => {
			if (typeof event.data.progress === "number")
				options.onProgress?.(event.data.progress);
			if (event.data.result) {
				finish();
				resolve(event.data.result);
			} else if (event.data.error) {
				finish();
				reject(new Error(event.data.error));
			}
		};
		worker.onerror = () => {
			finish();
			reject(
				new Error(
					"Audio processing failed. Try a shorter recording or another browser.",
				),
			);
		};
		worker.onmessageerror = () => {
			finish();
			reject(new Error("Audio processing could not return the recording."));
		};
		try {
			worker.postMessage({ samples, sampleRate }, [samples.buffer]);
		} catch (error) {
			finish();
			reject(error);
		}
	});
}
