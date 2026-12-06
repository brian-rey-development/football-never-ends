import { describe, expect, test } from "vitest";
import { keyboardShortcuts } from "../../util/keyboardShortcuts.ts";
import { pruneDefaults, rowsByCategory, withShortcut } from "./model.ts";

const rowOf = (
	edits: Parameters<typeof rowsByCategory>[0],
	category: "playMenu" | "boxScore",
	action: string,
) =>
	rowsByCategory(edits)
		.find((group) => group.category === category)
		?.rows.find((row) => row.action === action);

describe("rowsByCategory", () => {
	test("marks no row edited or conflicting without overrides", () => {
		const rows = rowsByCategory({}).flatMap((group) => group.rows);
		expect(rows.length).toBeGreaterThan(0);
		expect(rows.some((row) => row.edited || row.conflict)).toBe(false);
	});

	test("marks both rows that share a combination as conflicts", () => {
		const next = keyboardShortcuts.boxScore.next.shortcut;
		const edits = withShortcut({}, "boxScore", "previous", next);
		expect(rowOf(edits, "boxScore", "previous")).toMatchObject({
			edited: true,
			conflict: true,
		});
		expect(rowOf(edits, "boxScore", "next")?.conflict).toBe(true);
	});
});

describe("pruneDefaults", () => {
	test("drops an override equal to the default and keeps the others", () => {
		const edits = withShortcut(
			withShortcut(
				{},
				"boxScore",
				"next",
				keyboardShortcuts.boxScore.next.shortcut,
			),
			"boxScore",
			"previous",
			null,
		);
		expect(pruneDefaults(edits)).toEqual({ boxScore: { previous: null } });
	});
});
