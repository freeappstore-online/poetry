// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Poem } from "../catalog/types";

const fixture = vi.hoisted(() => ({
	reading: {
		id: "own-copy-fixture",
		key: "test-poem",
		reader: "My reader credit",
		status: "pending",
		createdAt: 0,
		durationMs: 8000,
		url: "/audio",
		contentType: "audio/wav",
		license: "CC-BY-4.0",
	},
	load: vi.fn(),
	save: vi.fn(),
	submit: vi.fn(),
	decide: vi.fn(),
	withdraw: vi.fn(),
	editor: vi.fn(),
}));
vi.mock("../fas", () => ({
	fas: {
		auth: {
			user: { id: "copy-user", login: "Reader" },
			onChange: () => () => {},
		},
	},
}));
vi.mock("../catalog", () => ({ poemById: () => ({ title: "Test poem" }) }));
vi.mock("../fas-capabilities/pwa", () => ({
	pwa: { addBusyGuard: () => () => {} },
}));
vi.mock("../lib/speech", () => ({ player: { pause: vi.fn() } }));
vi.mock("../lib/humanReadings", () => ({
	MAX_READING_BYTES: 25_000_000,
	myReadings: async () => [fixture.reading],
	reviewReadings: async () => [fixture.reading],
	readingDraft: async () => undefined,
	privateReadingAudio: fixture.load,
	saveReadingDraft: fixture.save,
	submitReading: fixture.submit,
	decideReading: fixture.decide,
	withdrawReading: fixture.withdraw,
}));
vi.mock("./ReadingEditor", () => ({
	ReadingEditor: (props: { sourceBlob: Blob }) => {
		fixture.editor(props.sourceBlob);
		return createElement(
			"h3",
			{ id: "reading-editor-title", tabIndex: -1 },
			"Editor loaded",
		);
	},
}));
import { ReadingContribution, ReadingReview } from "./HumanReadings";

const poem: Poem = {
	id: "test-poem",
	title: "Test poem",
	poet: "Poet",
	year: 1900,
	language: "en",
	tags: [],
	stanzas: [["Test line"]],
};
let root: Root, container: HTMLDivElement;
beforeEach(() => {
	vi.clearAllMocks();
	fixture.save.mockResolvedValue(undefined);
	container = document.createElement("div");
	document.body.append(container);
	root = createRoot(container);
	(
		globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
	).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(async () => {
	await act(async () => root.unmount());
	container.remove();
});

it("edits a contributor's submission as a new local draft without mutating the existing submission", async () => {
	const original = new Blob(["original recording"], { type: "audio/wav" });
	fixture.load.mockResolvedValue(original);
	await act(async () => {
		root.render(createElement(ReadingContribution, { poem }));
	});
	const edit = [...container.querySelectorAll("button")].find(
		(button) => button.textContent === "Edit a copy",
	);
	expect(edit).toBeDefined();
	await act(async () => {
		edit!.click();
	});
	expect(fixture.load).toHaveBeenCalledWith("own-copy-fixture");
	expect(fixture.editor).toHaveBeenCalledWith(original);
	expect(fixture.save).toHaveBeenCalledWith("test-poem", {
		source: original,
		audio: original,
		reader: "My reader credit",
	});
	expect(
		(container.querySelector("#reading-reader") as HTMLInputElement).value,
	).toBe("My reader credit");
	expect(container.textContent).toContain(
		"Your existing submission stays unchanged",
	);
	expect(container.textContent).toContain("Awaiting owner review");
	expect(fixture.submit).not.toHaveBeenCalled();
	expect(fixture.decide).not.toHaveBeenCalled();
	expect(fixture.withdraw).not.toHaveBeenCalled();
});

it("does not offer copy editing for the owner's review queue", async () => {
	await act(async () => {
		root.render(createElement(ReadingReview));
	});
	expect(container.textContent).toContain("Review community readings");
	expect(
		[...container.querySelectorAll("button")].some(
			(button) => button.textContent === "Edit a copy",
		),
	).toBe(false);
});
