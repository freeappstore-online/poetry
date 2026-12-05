import { useEffect, useMemo, useRef, useState } from "react";
import {
	decodeReadingSource,
	deleteReadingSelection,
	editFrames,
	originalEdit,
	renderReadingEdit,
	sliceReadingEdit,
	validReadingEdit,
	editedWaveformPath,
	waveformPath,
	type ReadingEdit,
	type ReadingSource,
} from "../lib/editorAudio";
import { prepareReadingAudio } from "../lib/prepareReadingAudio";
import type { LoudnessReport } from "../lib/readingAudio";
import { pcmWav } from "../lib/recordReading";
import { player } from "../lib/speech";
import "./reading-editor.css";

export interface PreparedReading {
	audio: Blob | null;
	edit: ReadingEdit;
	report: LoudnessReport | null;
}

interface History {
	past: ReadingEdit[];
	present: ReadingEdit;
	future: ReadingEdit[];
}
const secondsText = (frames: number, sampleRate: number) =>
	(frames / sampleRate).toFixed(2);
export const readingDurationText = (seconds: number) =>
	`${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, "0")}`;
const dbText = (value: number | null, unit: string) =>
	value === null ? "Not measurable" : `${value.toFixed(1)} ${unit}`;

function useAudioUrl(blob: Blob | null) {
	const [url, setUrl] = useState<string | null>(null);
	useEffect(() => {
		if (!blob) {
			setUrl(null);
			return;
		}
		const next = URL.createObjectURL(blob);
		setUrl(next);
		return () => URL.revokeObjectURL(next);
	}, [blob]);
	return url;
}

export function ReadingEditor({
	sourceBlob,
	initialEdit,
	disabled = false,
	onChange,
	onBusy,
}: {
	sourceBlob: Blob;
	initialEdit?: ReadingEdit;
	disabled?: boolean;
	onChange: (reading: PreparedReading) => void;
	onBusy: (busy: boolean) => void;
}) {
	const callbacks = useRef({ onChange, onBusy });
	callbacks.current = { onChange, onBusy };
	const [source, setSource] = useState<ReadingSource | null>(null);
	const [history, setHistory] = useState<History | null>(null);
	const [selection, setSelection] = useState<[number, number]>([0, 0]);
	const [startText, setStartText] = useState("0.00"),
		[endText, setEndText] = useState("0.00");
	const [error, setError] = useState(""),
		[notice, setNotice] = useState("");
	const [processing, setProcessing] = useState(true),
		[report, setReport] = useState<LoudnessReport | null>(null);
	const [matched, setMatched] = useState<Blob | null>(null),
		[before, setBefore] = useState<Blob | null>(null);
	const [listenBefore, setListenBefore] = useState(false),
		[playhead, setPlayhead] = useState(0);
	const [wave, setWave] = useState("");
	const audio = useRef<HTMLAudioElement>(null),
		selectionPlaying = useRef(false),
		anchor = useRef<number | null>(null);
	const url = useAudioUrl(listenBefore ? before : matched);
	const currentEdit = history?.present;
	const totalFrames = currentEdit ? editFrames(currentEdit) : 0;
	const sampleRate = source?.sampleRate ?? 16000;
	const duration = totalFrames / sampleRate;

	function chooseSelection(start: number, end: number) {
		setSelection([start, end]);
		setStartText(secondsText(start, sampleRate));
		setEndText(secondsText(end, sampleRate));
	}

	useEffect(() => {
		let current = true;
		callbacks.current.onBusy(true);
		setSource(null);
		setHistory(null);
		setError("");
		setNotice("");
		void decodeReadingSource(sourceBlob)
			.then((decoded) => {
				if (!current) return;
				const restored =
					initialEdit && validReadingEdit(initialEdit, decoded)
						? initialEdit
						: originalEdit(decoded);
				if (initialEdit && !validReadingEdit(initialEdit, decoded))
					setNotice(
						"The saved edits could not be restored. Your original recording is still available.",
					);
				setSource(decoded);
				setHistory({ past: [], present: restored, future: [] });
				setSelection([0, editFrames(restored)]);
				setStartText("0.00");
				setEndText(secondsText(editFrames(restored), decoded.sampleRate));
			})
			.catch((reason) => {
				if (!current) return;
				setError(
					reason instanceof Error
						? reason.message
						: "The recording could not be opened.",
				);
				setProcessing(false);
				callbacks.current.onBusy(false);
			});
		return () => {
			current = false;
			audio.current?.pause();
		};
	}, [sourceBlob]);

	useEffect(() => {
		if (!source || !currentEdit) return;
		const controller = new AbortController();
		setProcessing(true);
		setReport(null);
		setMatched(null);
		setBefore(null);
		setListenBefore(false);
		setError("");
		audio.current?.pause();
		selectionPlaying.current = false;
		setPlayhead(0);
		callbacks.current.onBusy(true);
		callbacks.current.onChange({
			audio: null,
			edit: currentEdit,
			report: null,
		});
		void (async () => {
			const count = editFrames(currentEdit);
			setWave(editedWaveformPath(source, currentEdit));
			if (count < source.sampleRate)
				throw new Error(
					"Keep at least one second of the reading before submitting.",
				);
			if (44 + count * 2 > 25_000_000)
				throw new Error(
					"This edit is too large to submit as a WAV. Trim it to under 13 minutes before matching the volume.",
				);
			const rendered = renderReadingEdit(source, currentEdit);
			setBefore(pcmWav([rendered], source.sampleRate));
			const result = await prepareReadingAudio(rendered, source.sampleRate, {
				signal: controller.signal,
			});
			if (controller.signal.aborted) return;
			setWave(waveformPath(result.samples));
			setReport(result.report);
			if (result.report.status === "silent")
				throw new Error(
					"This selection is silent or too quiet to measure. Choose speech from the recording or record it again.",
				);
			if (result.report.status === "too-short")
				throw new Error(
					"This selection is too short to match its volume reliably. Keep more of the reading.",
				);
			const prepared = pcmWav([result.samples], source.sampleRate);
			setMatched(prepared);
			callbacks.current.onChange({
				audio: prepared,
				edit: currentEdit,
				report: result.report,
			});
		})()
			.catch((reason) => {
				if (controller.signal.aborted) return;
				setError(
					reason instanceof Error
						? reason.message
						: "This edit could not be prepared. Try again or reset to the original.",
				);
			})
			.finally(() => {
				if (!controller.signal.aborted) {
					setProcessing(false);
					callbacks.current.onBusy(false);
				}
			});
		return () => controller.abort();
	}, [source, currentEdit]);

	useEffect(() => {
		const element = audio.current;
		return () => element?.pause();
	}, [url]);
	useEffect(() => {
		if (disabled) audio.current?.pause();
	}, [disabled]);

	function updateEdit(next: ReadingEdit, message: string) {
		if (!history) return;
		audio.current?.pause();
		callbacks.current.onChange({ audio: null, edit: next, report: null });
		callbacks.current.onBusy(true);
		setHistory({
			past: [...history.past, history.present].slice(-20),
			present: next,
			future: [],
		});
		chooseSelection(0, editFrames(next));
		setNotice(message);
	}
	function readSelection(): [number, number] | null {
		const start = Math.round(Number(startText) * sampleRate),
			rawEnd = Number(endText),
			end = Math.min(totalFrames, Math.round(rawEnd * sampleRate));
		if (
			!startText.trim() ||
			!endText.trim() ||
			!Number.isFinite(start) ||
			!Number.isFinite(end) ||
			start < 0 ||
			rawEnd > duration + 0.0051 ||
			end <= start
		) {
			setError("Selection start must be before the end, inside the recording.");
			return null;
		}
		setError("");
		chooseSelection(start, end);
		return [start, end];
	}
	function applyCut(kind: "trim" | "delete") {
		if (!currentEdit) return;
		const range = readSelection();
		if (!range) return;
		const remaining =
			kind === "trim" ? range[1] - range[0] : totalFrames - range[1] + range[0];
		if (remaining < sampleRate) {
			setError("Keep at least one second of the reading.");
			return;
		}
		try {
			updateEdit(
				kind === "trim"
					? sliceReadingEdit(currentEdit, ...range)
					: deleteReadingSelection(currentEdit, ...range),
				kind === "trim"
					? "Kept the selection. The original is unchanged."
					: "Removed the selection. The original is unchanged.",
			);
		} catch (reason) {
			setError(
				reason instanceof Error
					? reason.message
					: "The cut could not be applied.",
			);
		}
	}
	function stepHistory(direction: "undo" | "redo") {
		if (!history) return;
		audio.current?.pause();
		const list = direction === "undo" ? history.past : history.future;
		const next = list[list.length - 1];
		if (!next) return;
		callbacks.current.onChange({ audio: null, edit: next, report: null });
		callbacks.current.onBusy(true);
		setHistory(
			direction === "undo"
				? {
						past: history.past.slice(0, -1),
						present: next,
						future: [...history.future, history.present],
					}
				: {
						past: [...history.past, history.present],
						present: next,
						future: history.future.slice(0, -1),
					},
		);
		chooseSelection(0, editFrames(next));
		setNotice(direction === "undo" ? "Last edit undone." : "Edit restored.");
	}
	function pointerFrame(event: React.PointerEvent<SVGSVGElement>) {
		const rect = event.currentTarget.getBoundingClientRect();
		return Math.max(
			0,
			Math.min(
				totalFrames,
				Math.round(((event.clientX - rect.left) / rect.width) * totalFrames),
			),
		);
	}
	const fullSelection = selection[0] === 0 && selection[1] === totalFrames;
	const modified =
		currentEdit &&
		source &&
		(currentEdit.segments.length !== 1 ||
			currentEdit.segments[0][0] !== 0 ||
			currentEdit.segments[0][1] !== source.samples.length);
	const selectedDuration = (selection[1] - selection[0]) / sampleRate;
	const selectionGeometry = useMemo(
		() => ({
			x: totalFrames ? (selection[0] / totalFrames) * 800 : 0,
			width: totalFrames
				? ((selection[1] - selection[0]) / totalFrames) * 800
				: 0,
		}),
		[selection, totalFrames],
	);
	return (
		<section
			className="reading-editor"
			aria-labelledby="reading-editor-title"
			aria-busy={processing}
		>
			<h3 id="reading-editor-title" tabIndex={-1}>
				Edit your reading
			</h3>
			<p className="quiet">
				Drag over the waveform or enter a start and end time. Trim the ends or
				remove a mistake. Your original recording stays on this device.
			</p>
			{source && currentEdit && (
				<>
					<p className="editor-duration">
						Edited: {readingDurationText(duration)}{" "}
						<span className="quiet">
							· Original:{" "}
							{readingDurationText(source.samples.length / sampleRate)}
						</span>
					</p>
					<svg
						className="reading-waveform"
						viewBox="0 0 800 120"
						preserveAspectRatio="none"
						role="img"
						aria-label={`Recording waveform, ${duration.toFixed(2)} seconds. Selection ${secondsText(selection[0], sampleRate)} to ${secondsText(selection[1], sampleRate)} seconds. Use the selection controls below for keyboard editing.`}
						onPointerDown={(event) => {
							if (disabled) return;
							anchor.current = pointerFrame(event);
							event.currentTarget.setPointerCapture(event.pointerId);
						}}
						onPointerMove={(event) => {
							if (anchor.current === null || disabled) return;
							const end = pointerFrame(event);
							chooseSelection(
								Math.min(anchor.current, end),
								Math.max(Math.min(totalFrames, anchor.current + 1), end),
							);
						}}
						onPointerUp={(event) => {
							if (anchor.current !== null) {
								const end = pointerFrame(event);
								chooseSelection(
									Math.min(anchor.current, end),
									Math.max(Math.min(totalFrames, anchor.current + 1), end),
								);
							}
							anchor.current = null;
						}}
						onPointerCancel={() => {
							anchor.current = null;
						}}
					>
						<rect
							className="waveform-selection"
							x={selectionGeometry.x}
							y="0"
							width={selectionGeometry.width}
							height="120"
						/>
						<path className="waveform-audio" d={wave} />
						<line
							className="waveform-boundary"
							x1={selectionGeometry.x}
							x2={selectionGeometry.x}
							y1="0"
							y2="120"
						/>
						<line
							className="waveform-boundary"
							x1={selectionGeometry.x + selectionGeometry.width}
							x2={selectionGeometry.x + selectionGeometry.width}
							y1="0"
							y2="120"
						/>
						{duration > 0 && (
							<line
								className="waveform-playhead"
								x1={(playhead / duration) * 800}
								x2={(playhead / duration) * 800}
								y1="0"
								y2="120"
							/>
						)}
					</svg>
					<fieldset className="reading-selection" disabled={disabled}>
						<legend>Selection · {readingDurationText(selectedDuration)}</legend>
						<div>
							<label htmlFor="reading-selection-start">Start (seconds)</label>
							<input
								id="reading-selection-start"
								type="number"
								inputMode="decimal"
								min="0"
								max={duration.toFixed(2)}
								step="0.01"
								value={startText}
								onChange={(event) => setStartText(event.target.value)}
								onBlur={readSelection}
								onKeyDown={(event) => {
									if (event.key === "Enter") {
										event.preventDefault();
										readSelection();
									}
								}}
							/>
							<label
								className="sr-only"
								htmlFor="reading-selection-start-range"
							>
								Selection start
							</label>
							<input
								id="reading-selection-start-range"
								type="range"
								min="0"
								max={duration}
								step="0.01"
								value={selection[0] / sampleRate}
								onChange={(event) =>
									chooseSelection(
										Math.min(
											selection[1] - 1,
											Math.round(Number(event.target.value) * sampleRate),
										),
										selection[1],
									)
								}
							/>
						</div>
						<div>
							<label htmlFor="reading-selection-end">End (seconds)</label>
							<input
								id="reading-selection-end"
								type="number"
								inputMode="decimal"
								min="0"
								max={duration.toFixed(2)}
								step="0.01"
								value={endText}
								onChange={(event) => setEndText(event.target.value)}
								onBlur={readSelection}
								onKeyDown={(event) => {
									if (event.key === "Enter") {
										event.preventDefault();
										readSelection();
									}
								}}
							/>
							<label className="sr-only" htmlFor="reading-selection-end-range">
								Selection end
							</label>
							<input
								id="reading-selection-end-range"
								type="range"
								min="0"
								max={duration}
								step="0.01"
								value={selection[1] / sampleRate}
								onChange={(event) =>
									chooseSelection(
										selection[0],
										Math.max(
											selection[0] + 1,
											Math.round(Number(event.target.value) * sampleRate),
										),
									)
								}
							/>
						</div>
					</fieldset>
					<div className="button-row editor-actions">
						<button
							type="button"
							className="text-button"
							disabled={disabled || fullSelection}
							onClick={() => applyCut("trim")}
						>
							Trim to selection
						</button>
						<button
							type="button"
							className="text-button"
							disabled={disabled || fullSelection}
							onClick={() => applyCut("delete")}
						>
							Delete selection
						</button>
						<button
							type="button"
							className="text-button"
							disabled={disabled || !history.past.length}
							onClick={() => stepHistory("undo")}
						>
							Undo
						</button>
						<button
							type="button"
							className="text-button"
							disabled={disabled || !history.future.length}
							onClick={() => stepHistory("redo")}
						>
							Redo
						</button>
						<button
							type="button"
							className="text-button"
							disabled={disabled || !modified}
							onClick={() => {
								if (source)
									updateEdit(
										originalEdit(source),
										"Original recording restored.",
									);
							}}
						>
							Reset to original
						</button>
					</div>
				</>
			)}
			{processing && (
				<p role="status">
					{source
						? "Matching the edited reading’s volume…"
						: "Opening the recording on this device…"}
				</p>
			)}
			{report && (
				<div className="reading-volume">
					<h4>
						{report.status === "ready"
							? "Volume matched"
							: report.status === "limited"
								? "Volume adjusted safely"
								: "Volume could not be matched"}
					</h4>
					<p className="quiet">
						Target: {report.targetLufs.toFixed(0)} LUFS. The same
						volume-adjusted audio is used for the preview and submission.
					</p>
					<dl>
						<div>
							<dt>Before</dt>
							<dd>{dbText(report.inputLufs, "LUFS")}</dd>
						</div>
						<div>
							<dt>After</dt>
							<dd>{dbText(report.outputLufs, "LUFS")}</dd>
						</div>
						<div>
							<dt>Adjustment</dt>
							<dd>
								{report.gainDb > 0 ? "+" : ""}
								{report.gainDb.toFixed(1)} dB
							</dd>
						</div>
					</dl>
					{report.status === "limited" && (
						<p>
							The full target could not be reached safely. This reading stays
							quieter to protect its natural dynamics and avoid clipping.
						</p>
					)}
					{report.clippedInput && (
						<p>
							The original may already be clipped. Matching its volume cannot
							repair that distortion; listen before submitting.
						</p>
					)}
					{report.limiterApplied && (
						<p>
							Peak protection reduced brief loud peaks by{" "}
							{report.limiterReductionDb.toFixed(1)} dB.
						</p>
					)}
				</div>
			)}
			{matched && url && (
				<div className="reading-editor-preview">
					<div className="button-row">
						<button
							type="button"
							className="text-button"
							aria-pressed={!listenBefore}
							disabled={disabled}
							onClick={() => {
								audio.current?.pause();
								setListenBefore(false);
							}}
						>
							Matched volume
						</button>
						<button
							type="button"
							className="text-button"
							aria-pressed={listenBefore}
							disabled={disabled}
							onClick={() => {
								audio.current?.pause();
								setListenBefore(true);
							}}
						>
							Before volume match
						</button>
					</div>
					<p className="quiet">
						{listenBefore
							? "Previewing the edit at its original volume. Submission uses matched volume."
							: "Previewing the audio that will be submitted."}
					</p>
					<audio
						ref={audio}
						src={url}
						controls
						preload="metadata"
						aria-label={
							listenBefore
								? "Preview before volume matching"
								: "Preview edited reading"
						}
						onPlay={() => player.pause()}
						onTimeUpdate={(event) => {
							const element = event.currentTarget;
							setPlayhead(element.currentTime);
							if (
								selectionPlaying.current &&
								element.currentTime >= selection[1] / sampleRate
							) {
								element.pause();
								selectionPlaying.current = false;
							}
						}}
						onEnded={() => {
							selectionPlaying.current = false;
						}}
					/>
					<button
						type="button"
						className="text-button"
						disabled={disabled || processing}
						onClick={() => {
							const element = audio.current;
							if (!element) return;
							player.pause();
							element.currentTime = selection[0] / sampleRate;
							selectionPlaying.current = true;
							void element
								.play()
								.catch(() =>
									setError(
										"The preview did not start. Use the audio controls to try again.",
									),
								);
						}}
					>
						Preview selection
					</button>
				</div>
			)}
			{notice && <p role="status">{notice}</p>}
			{error && <p role="alert">{error}</p>}
		</section>
	);
}
