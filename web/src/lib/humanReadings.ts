import { useSyncExternalStore } from "react";
import { fas } from "../fas";
import type { ReadingEdit } from "./editorAudio";

const API = "https://api.freeappstore.online";
const BASE = `${API}/v1/apps/poetry/readings`;
export const MAX_READING_BYTES = 25_000_000;
export interface HumanReading {
	id: string;
	key: string;
	reader: string;
	license: string;
	status: "pending" | "approved" | "rejected" | "withdrawn";
	url: string;
	contentType: string;
	durationMs: number;
	createdAt: number;
	note?: string | null;
}
let recordings: HumanReading[] = [];
const listeners = new Set<() => void>();
export const humanReadingFor = (key: string) =>
	recordings.find((r) => r.key === key) ?? null;
export function forgetHumanReading(key: string) {
	recordings = recordings.filter((r) => r.key !== key);
	for (const fn of listeners) fn();
}
export function useHumanReadings() {
	return useSyncExternalStore(
		(fn) => {
			listeners.add(fn);
			return () => listeners.delete(fn);
		},
		() => recordings,
	);
}
export async function refreshHumanReadings() {
	const response = await fetch(`${BASE}/manifest`, { cache: "no-store" });
	if (!response.ok) throw new Error("Community readings could not be loaded.");
	recordings = ((await response.json()) as { recordings: HumanReading[] })
		.recordings;
	for (const fn of listeners) fn();
}
async function request(path: string, init: RequestInit = {}) {
	const token = fas.auth.token;
	if (!token) throw new Error("Sign in to submit or review a reading.");
	let response: Response;
	try {
		response = await fetch(`${BASE}${path}`, {
			...init,
			headers: { ...init.headers, Authorization: `Bearer ${token}` },
			cache: "no-store",
		});
	} catch {
		throw new Error(
			path.endsWith("/submissions")
				? "The upload connection was interrupted. Your draft is still here. Use Refresh status under Your submissions before retrying; the upload may already have arrived."
				: "Connection interrupted. Refresh the latest status before retrying; the request may already have reached the server.",
		);
	}
	if (response.status === 401) {
		fas.auth.handleUnauthorized(token);
		throw new Error("Your session expired. Sign in again to continue.");
	}
	if (!response.ok) {
		const body = (await response.json().catch(() => ({}))) as {
			error?: string;
		};
		throw Object.assign(
			new Error(body.error ?? `Request failed (${response.status}).`),
			{ status: response.status },
		);
	}
	return response;
}
export async function myReadings() {
	return (
		(await (await request("/mine")).json()) as { recordings: HumanReading[] }
	).recordings;
}
export async function reviewReadings() {
	return (
		(await (await request("/review")).json()) as { recordings: HumanReading[] }
	).recordings;
}
export async function privateReadingAudio(id: string) {
	return (await request(`/${encodeURIComponent(id)}/audio`)).blob();
}
export async function submitReading(
	key: string,
	audio: Blob,
	reader: string,
	text: string,
) {
	if (audio.size > MAX_READING_BYTES)
		throw new Error("Use a recording smaller than 25 MB.");
	const form = new FormData();
	form.set("reader", reader.trim());
	form.set("consent", "CC-BY-4.0");
	form.set("audio", audio, "reading.wav");
	const digest = new Uint8Array(
		await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
	);
	form.set(
		"textHash",
		[...digest].map((b) => b.toString(16).padStart(2, "0")).join(""),
	);
	await request(`/${encodeURIComponent(key)}/submissions`, {
		method: "POST",
		body: form,
	});
}
export async function decideReading(
	id: string,
	status: "approved" | "rejected",
	note: string,
) {
	await request(`/${encodeURIComponent(id)}/review`, {
		method: "PUT",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify({ status, note }),
	});
	await refreshHumanReadings();
}
export async function withdrawReading(id: string) {
	await request(`/${encodeURIComponent(id)}`, { method: "DELETE" });
	await refreshHumanReadings();
}
export const readingUrl = (reading: HumanReading) =>
	new URL(reading.url, API).href;

// Draft audio stays on this device and survives a reload. Nothing is uploaded until Submit.
export interface ReadingDraft {
	audio: Blob;
	reader: string;
	/** Original file plus source-frame cuts. Legacy drafts only have audio. */
	source?: Blob;
	edit?: ReadingEdit;
}
function draftDb(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const req = indexedDB.open("poetry-reading-drafts", 1);
		req.onupgradeneeded = () => req.result.createObjectStore("drafts");
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}
export async function readingDraft(
	key: string,
): Promise<ReadingDraft | undefined> {
	const db = await draftDb();
	return new Promise((resolve, reject) => {
		const tx = db.transaction("drafts", "readonly"),
			req = tx.objectStore("drafts").get(key);
		req.onsuccess = () => resolve(req.result as ReadingDraft | undefined);
		req.onerror = () => reject(req.error);
		tx.oncomplete = () => db.close();
		tx.onabort = () => {
			db.close();
			reject(tx.error);
		};
	});
}
export async function saveReadingDraft(
	key: string,
	draft: ReadingDraft | null,
) {
	const db = await draftDb();
	return new Promise<void>((resolve, reject) => {
		const tx = db.transaction("drafts", "readwrite"),
			store = tx.objectStore("drafts");
		if (draft) store.put(draft, key);
		else store.delete(key);
		tx.oncomplete = () => {
			db.close();
			resolve();
		};
		tx.onabort = tx.onerror = () => {
			db.close();
			reject(tx.error);
		};
	});
}
