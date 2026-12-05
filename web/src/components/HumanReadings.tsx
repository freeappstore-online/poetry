import { useEffect, useRef, useState } from "react";
import type { User } from "@freeappstore/sdk";
import { fas } from "../fas";
import { poemById } from "../catalog";
import type { Poem } from "../catalog/types";
import { pwa } from "../fas-capabilities/pwa";
import { player } from "../lib/speech";
import {
	MAX_READING_BYTES,
	decideReading,
	myReadings,
	privateReadingAudio,
	readingDraft,
	reviewReadings,
	saveReadingDraft,
	submitReading,
	withdrawReading,
	type HumanReading,
} from "../lib/humanReadings";
import { recordReading, type ReadingRecorder } from "../lib/recordReading";

function useUser() {
	const [user, setUser] = useState<User | null>(fas.auth.user);
	useEffect(() => fas.auth.onChange(setUser), []);
	return user;
}
const errorText = (error: unknown) =>
	error instanceof Error ? error.message : "Something went wrong. Try again.";
function useBlobUrl(blob: Blob | null) {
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

export function ReadingContribution({ poem }: { poem: Poem }) {
	const user = useUser();
	const [reader, setReader] = useState(""),
		[audio, setAudio] = useState<Blob | null>(null);
	const [ready, setReady] = useState(false),
		[consent, setConsent] = useState(false);
	const [capturing, setCapturing] = useState(false),
		[starting, setStarting] = useState(false),
		[sending, setSending] = useState(false);
	const [message, setMessage] = useState(""),
		[error, setError] = useState("");
	const [mine, setMine] = useState<HumanReading[]>([]),
		[seconds, setSeconds] = useState(0);
	const recorder = useRef<ReadingRecorder | null>(null),
		alive = useRef(true),
		preview = useRef<HTMLAudioElement>(null);
	const draftWrites = useRef(0);
	const busy = useRef(false);
	busy.current = starting || capturing || sending;
	const url = useBlobUrl(audio);
	useEffect(() => {
		const element = preview.current;
		return () => element?.pause();
	}, [url]);
	const refreshMine = async () =>
		setMine((await myReadings()).filter((row) => row.key === poem.id));

	useEffect(() => {
		alive.current = true;
		readingDraft(poem.id)
			.then((draft) => {
				if (!alive.current) return;
				if (draft) {
					setAudio(draft.audio);
					setReader(draft.reader);
					setMessage("Your draft was restored from this device.");
				}
			})
			.catch(() => {
				if (alive.current)
					setError(
						"Draft storage is unavailable. Keep this tab open until you submit.",
					);
			})
			.finally(() => {
				if (alive.current) setReady(true);
			});
		const release = pwa.addBusyGuard(
			() => busy.current || draftWrites.current > 0,
		);
		return () => {
			alive.current = false;
			recorder.current?.cancel();
			recorder.current = null;
			preview.current?.pause();
			release();
		};
	}, [poem.id]);
	useEffect(() => {
		let current = true;
		setMine([]);
		if (user)
			myReadings()
				.then((rows) => {
					if (current) setMine(rows.filter((row) => row.key === poem.id));
				})
				.catch((e) => {
					if (current) setError(errorText(e));
				});
		return () => {
			current = false;
		};
	}, [user, poem.id]);
	useEffect(() => {
		if (!capturing) return;
		const started = Date.now();
		setSeconds(0);
		const timer = window.setInterval(
			() => setSeconds(Math.floor((Date.now() - started) / 1000)),
			1000,
		);
		return () => window.clearInterval(timer);
	}, [capturing]);

	async function persistDraft(draft: { audio: Blob; reader: string } | null) {
		draftWrites.current++;
		try {
			await saveReadingDraft(poem.id, draft);
		} finally {
			draftWrites.current--;
		}
	}

	async function save(blob: Blob, name = reader) {
		setAudio(blob);
		setConsent(false);
		try {
			await persistDraft({ audio: blob, reader: name });
			setMessage("Draft saved on this device. Nothing has been submitted.");
		} catch {
			setError(
				"Could not save the draft on this device. Keep this tab open until you submit.",
			);
		}
	}
	function stop() {
		if (!recorder.current) return;
		const blob = recorder.current.stop();
		recorder.current = null;
		setCapturing(false);
		void save(blob);
	}
	async function start() {
		setError("");
		setMessage("");
		setStarting(true);
		player.pause();
		preview.current?.pause();
		try {
			const next = await recordReading(stop);
			if (!alive.current) {
				next.cancel();
				return;
			}
			recorder.current = next;
			setCapturing(true);
		} catch {
			if (alive.current)
				setError(
					"Microphone access was unavailable. Allow the microphone or choose an audio file.",
				);
		} finally {
			if (alive.current) setStarting(false);
		}
	}
	async function submit(event: React.FormEvent) {
		event.preventDefault();
		setError("");
		setMessage("");
		if (!audio || !reader.trim() || !consent) {
			setError(
				"Add a reading, enter the reader’s name, and confirm publication permission.",
			);
			return;
		}
		if (!user) {
			setError("Sign in before submitting your reading.");
			return;
		}
		setSending(true);
		preview.current?.pause();
		try {
			await submitReading(
				poem.id,
				audio,
				reader,
				poem.stanzas.map((stanza) => stanza.join("\n")).join("\n\n"),
			);
			setAudio(null);
			setConsent(false);
			setMessage(
				"Submitted for owner review. Your reading stays private until it is approved.",
			);
			try {
				await persistDraft(null);
			} catch {
				/* Submission succeeded; don't invite a duplicate retry. */
			}
			await refreshMine();
		} catch (e) {
			setError(errorText(e));
		} finally {
			setSending(false);
		}
	}
	return (
		<section
			className="human-readings"
			aria-labelledby="contribute-reading-title"
		>
			<h2 id="contribute-reading-title">Contribute a reading</h2>
			<p>
				Read this poem in your own voice. The owner listens before publishing
				it, with your chosen credit.
			</p>
			<form onSubmit={(event) => void submit(event)}>
				<label htmlFor="reading-reader">Reader’s name</label>
				<input
					id="reading-reader"
					autoComplete="name"
					maxLength={100}
					value={reader}
					required
					disabled={!ready || sending}
					onChange={(event) => {
						const name = event.target.value;
						setReader(name);
						if (audio)
							void persistDraft({ audio, reader: name }).catch(() =>
								setError("The draft name could not be saved on this device."),
							);
					}}
				/>
				<div className="button-row">
					{capturing ? (
						<button type="button" className="play-button" onClick={stop}>
							Stop recording
						</button>
					) : (
						<button
							type="button"
							className="text-button"
							disabled={!ready || starting || sending}
							onClick={() => void start()}
						>
							{starting ? "Opening microphone…" : "Record my voice"}
						</button>
					)}
					{capturing && (
						<span role="status">
							Recording · {Math.floor(seconds / 60)}:
							{String(seconds % 60).padStart(2, "0")}
						</span>
					)}
				</div>
				<label htmlFor="reading-file">Or choose an audio file</label>
				<input
					id="reading-file"
					type="file"
					accept="audio/wav,audio/x-wav,audio/mp4,audio/ogg,.wav,.m4a,.mp4,.ogg"
					disabled={!ready || capturing || starting || sending}
					onChange={(event) => {
						const file = event.target.files?.[0];
						event.target.value = "";
						if (!file) return;
						setError("");
						if (file.size > MAX_READING_BYTES) {
							setError("Use a recording smaller than 25 MB.");
							return;
						}
						void save(file);
					}}
				/>
				<p className="quiet">
					WAV, M4A/MP4 or Ogg Opus · up to 25 MB and 30 minutes. Stop recording
					before leaving this page. Stopped recordings and chosen files are
					saved only on this device until submitted.
				</p>
				{url && (
					<div className="reading-preview">
						<p>Listen to your draft</p>
						<audio
							id="reading-preview"
							aria-label="Listen to your draft"
							ref={preview}
							src={url}
							controls
							preload="metadata"
							onPlay={() => player.pause()}
						/>
					</div>
				)}
				{audio && (
					<button
						type="button"
						className="text-button"
						disabled={sending || capturing}
						onClick={() => {
							setAudio(null);
							setConsent(false);
							void persistDraft(null).catch((e) => setError(errorText(e)));
							setMessage("Draft removed from this device.");
						}}
					>
						Discard draft
					</button>
				)}
				<label className="check-row">
					<input
						type="checkbox"
						checked={consent}
						disabled={capturing || sending}
						onChange={(event) => setConsent(event.target.checked)}
					/>
					<span>
						This is my own performance. I have permission to submit it, and I
						license this recording under{" "}
						<a
							href="https://creativecommons.org/licenses/by/4.0/"
							target="_blank"
							rel="noreferrer"
						>
							CC BY 4.0
						</a>{" "}
						for public use with my reader credit.
					</span>
				</label>
				{!user && (
					<div className="button-row">
						<p>Sign in to submit. Your draft stays on this device.</p>
						<button
							type="button"
							className="text-button"
							onClick={() => fas.auth.signIn("github")}
						>
							Sign in with GitHub
						</button>
						<button
							type="button"
							className="text-button"
							onClick={() => fas.auth.signIn("google")}
						>
							Sign in with Google
						</button>
					</div>
				)}
				<button
					className="play-button"
					type="submit"
					disabled={
						!user ||
						!audio ||
						!consent ||
						!reader.trim() ||
						capturing ||
						starting ||
						sending
					}
				>
					{sending ? "Submitting…" : "Submit for review"}
				</button>
				<p className="quiet">
					Pending submissions are private and expire after 30 days. You can
					withdraw a reading here; downloaded public copies may remain.
				</p>
			</form>
			{message && <p role="status">{message}</p>}
			{error && <p role="alert">{error}</p>}
			{user && (
				<div className="my-readings">
					<h3>Your submissions for this poem</h3>
					<button
						type="button"
						className="text-button"
						onClick={() =>
							void refreshMine().catch((e) => setError(errorText(e)))
						}
					>
						Refresh status
					</button>
					{mine.length === 0 && <p className="quiet">No submissions yet.</p>}
					{mine.map((reading) => (
						<ReadingItem
							key={reading.id}
							reading={reading}
							onChanged={refreshMine}
						/>
					))}
				</div>
			)}
		</section>
	);
}

function ReadingItem({
	reading,
	review = false,
	onChanged,
}: {
	reading: HumanReading;
	review?: boolean;
	onChanged: () => Promise<void>;
}) {
	const [blob, setBlob] = useState<Blob | null>(null),
		[note, setNote] = useState("");
	const [busy, setBusy] = useState(false),
		[error, setError] = useState(""),
		[listened, setListened] = useState(false);
	const url = useBlobUrl(blob),
		audio = useRef<HTMLAudioElement>(null),
		alive = useRef(true);
	useEffect(() => {
		const element = audio.current;
		return () => element?.pause();
	}, [url]);
	useEffect(() => {
		alive.current = true;
		return () => {
			alive.current = false;
			audio.current?.pause();
		};
	}, []);
	async function act(fn: () => Promise<void>) {
		setError("");
		setBusy(true);
		try {
			await fn();
			if (alive.current) await onChanged();
		} catch (e) {
			if (alive.current) setError(errorText(e));
		} finally {
			if (alive.current) setBusy(false);
		}
	}
	const available =
		reading.status === "pending" || reading.status === "approved";
	return (
		<article className="reading-item">
			<h3>
				{review
					? (poemById(reading.key)?.title ?? reading.key)
					: reading.reader}
			</h3>
			<p>
				{review && `${reading.reader} · `}
				{reading.status === "pending"
					? "Awaiting owner review"
					: reading.status}{" "}
				· {new Date(reading.createdAt).toLocaleDateString()} ·{" "}
				{Math.ceil(reading.durationMs / 1000)} seconds
			</p>
			{reading.note && <p>Owner’s note: {reading.note}</p>}
			{available && !url && (
				<button
					type="button"
					className="text-button"
					disabled={busy}
					onClick={() =>
						void act(async () => {
							const next = await privateReadingAudio(reading.id);
							if (alive.current) setBlob(next);
						})
					}
				>
					Listen to reading
				</button>
			)}
			{url && (
				<audio
					aria-label={`Reading by ${reading.reader}`}
					ref={audio}
					src={url}
					controls
					preload="metadata"
					onPlay={() => player.pause()}
					onEnded={() => setListened(true)}
				/>
			)}
			{review && reading.status === "pending" && (
				<>
					<label htmlFor={`review-note-${reading.id}`}>
						Private review note (optional)
					</label>
					<textarea
						id={`review-note-${reading.id}`}
						value={note}
						maxLength={500}
						onChange={(event) => setNote(event.target.value)}
					/>
					{!listened && (
						<p className="quiet">
							Listen to the complete reading before approving it.
						</p>
					)}
					<div className="button-row">
						<button
							type="button"
							className="play-button"
							disabled={busy || !listened}
							onClick={() =>
								void act(() => decideReading(reading.id, "approved", note))
							}
						>
							Approve and publish
						</button>
						<button
							type="button"
							className="text-button"
							disabled={busy}
							onClick={() =>
								void act(() => decideReading(reading.id, "rejected", note))
							}
						>
							Reject
						</button>
					</div>
				</>
			)}
			{available && (
				<button
					type="button"
					className="text-button"
					disabled={busy}
					onClick={() => void act(() => withdrawReading(reading.id))}
				>
					{reading.status === "approved"
						? "Withdraw published reading"
						: "Withdraw submission"}
				</button>
			)}
			{error && <p role="alert">{error}</p>}
		</article>
	);
}

export function ReadingReview() {
	const user = useUser(),
		[rows, setRows] = useState<HumanReading[] | null>(null),
		[error, setError] = useState("");
	const refresh = async () => setRows(await reviewReadings());
	useEffect(() => {
		let current = true;
		setRows(null);
		setError("");
		if (user)
			reviewReadings()
				.then((next) => {
					if (current) setRows(next);
				})
				.catch((e) => {
					if (current && e.status !== 403) setError(errorText(e));
				});
		return () => {
			current = false;
		};
	}, [user]);
	if (rows === null) return error ? <p role="alert">{error}</p> : null;
	return (
		<section className="human-readings" aria-labelledby="review-readings-title">
			<h2 id="review-readings-title">Review community readings</h2>
			<p>
				Only approved readings are public. Publishing replaces the current human
				reading of that poem.
			</p>
			<button
				type="button"
				className="text-button"
				onClick={() => void refresh().catch((e) => setError(errorText(e)))}
			>
				Refresh review queue
			</button>
			{rows.length === 0 && <p className="quiet">No readings to review yet.</p>}
			{rows.map((reading) => (
				<ReadingItem
					key={reading.id}
					reading={reading}
					review
					onChanged={refresh}
				/>
			))}
			{error && <p role="alert">{error}</p>}
		</section>
	);
}
