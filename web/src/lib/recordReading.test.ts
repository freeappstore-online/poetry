import { expect, it } from "vitest";
import { pcmWav } from "./recordReading";

it("encodes microphone chunks as playable mono PCM and clamps overdriven samples", async () => {
	const file = pcmWav(
		[new Float32Array([-2, -1, 0]), new Float32Array([1, 2])],
		16000,
	);
	const bytes = new Uint8Array(await file.arrayBuffer()),
		view = new DataView(bytes.buffer);
	expect(file.type).toBe("audio/wav");
	expect(new TextDecoder().decode(bytes.subarray(0, 4))).toBe("RIFF");
	expect(view.getUint32(24, true)).toBe(16000);
	expect(view.getUint16(22, true)).toBe(1);
	expect(view.getUint32(40, true)).toBe(10);
	expect([44, 46, 48, 50, 52].map((at) => view.getInt16(at, true))).toEqual([
		-32768, -32768, 0, 32767, 32767,
	]);
});
