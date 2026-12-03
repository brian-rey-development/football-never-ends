import {
	BOARD_TAGS,
	TIER_NAME_MAX,
	TIERS_MAX,
	type BoardEntry,
	type BoardTier,
	type DraftBoardEdit,
} from "../../common/draftBoard.ts";
import { boardDraftYear } from "../core/draft/boardClass.ts";
import { runMockDraft as mockFor } from "../core/draft/mockDraft.ts";
import { idb } from "../db/idb.ts";
import { toUI } from "../util/toUI.ts";
import { getBoard } from "../views/draftBoard.ts";

const cleanTiers = (tiers: BoardTier[]) => {
	if (tiers.length === 0 || tiers.length > TIERS_MAX) {
		throw new Error("Invalid tiers");
	}
	const ids = new Set(tiers.map((t) => t.id));
	if (ids.size !== tiers.length || ![...ids].every(Number.isInteger)) {
		throw new Error("Invalid tier ids");
	}
	return tiers.map((t) => ({
		id: t.id,
		name: String(t.name).trim().slice(0, TIER_NAME_MAX),
	}));
};

const isTag = (tag: unknown): tag is BoardEntry["tag"] =>
	tag === undefined || BOARD_TAGS.includes(tag as never);

const cleanEntries = (entries: BoardEntry[], tierIds: Set<number>) => {
	const pids = new Set(entries.map((e) => e.pid));
	if (pids.size !== entries.length) {
		throw new Error("A player is on the board twice");
	}
	return entries.map(({ pid, tier, tag }) => {
		if (!Number.isInteger(pid) || !tierIds.has(tier) || !isTag(tag)) {
			throw new Error("Invalid board entry");
		}
		return tag ? { pid, tier, tag } : { pid, tier };
	});
};

// Only the board of the coming draft can change. Older boards are history
const assertCurrent = (draftYear: number) => {
	if (draftYear !== boardDraftYear()) {
		throw new Error("Only the coming draft's board can change");
	}
};

const changed = () => toUI("realtimeUpdate", [["draftBoard"]]);

export const saveDraftBoard = async (edit: DraftBoardEdit) => {
	assertCurrent(edit.draftYear);
	const tiers = cleanTiers(edit.tiers);
	const entries = cleanEntries(edit.entries, new Set(tiers.map((t) => t.id)));
	const board = await getBoard(edit.draftYear);
	await idb.cache.draftBoards.put({ ...board, tiers, entries });
	await changed();
};

export const runMockDraft = async (draftYear: number) => {
	assertCurrent(draftYear);
	const board = await getBoard(draftYear);
	const mock = await mockFor(draftYear, board.entries);
	await idb.cache.draftBoards.put({ ...board, mock });
	await changed();
};

export const clearMockDraft = async (draftYear: number) => {
	assertCurrent(draftYear);
	const { mock: _gone, ...board } = await getBoard(draftYear);
	await idb.cache.draftBoards.put(board);
	await changed();
};
