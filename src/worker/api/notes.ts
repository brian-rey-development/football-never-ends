import { idb } from "../db/idb.ts";
import { getField } from "../../common/utils.ts";
import local from "../util/local.ts";
import { toUI } from "../util/toUI.ts";
import type { UpdateEvents } from "../../common/types/updateEvents.ts";
import type { NoteInfo } from "../../common/noteInfo.ts";
import {
	clearCollegeNotes,
	noteCollegePlayer,
	restoreCollegeNotes,
} from "./collegeEdits.ts";

const noteUpdateEvents: Record<NoteInfo["type"], UpdateEvents> = {
	draftPick: ["notes", "playerMovement"],
	game: ["notes"],
	player: ["notes", "playerMovement"],
	teamSeason: ["notes", "team"],
};

// Every store with notes puts its own rows, which the method syntax lets one signature stand for
type NotesStore = {
	put(row: { note?: string; noteBool?: 1 }): Promise<unknown>;
};

const clearNotes = async (type: NoteInfo["type"]) => {
	const storeName = `${type}s` as const;
	const rows = await idb.merged[storeName].getAll({
		note: true,
	});

	const primaryKeyField = (
		{
			draftPicks: "dpid",
			games: "gid",
			players: "pid",
			teamSeasons: "rid",
		} as const
	)[storeName];
	const toUndo = new Map<number, string>();
	const cacheStore: NotesStore = idb.cache[storeName];

	for (const row of rows) {
		toUndo.set(getField(row, primaryKeyField) as number, row.note!);

		delete row.note;
		delete row.noteBool;
		await cacheStore.put(row);
	}
	const collegeNotes = type === "player" ? await clearCollegeNotes() : {};

	await toUI("realtimeUpdate", [noteUpdateEvents[type]]);

	return local.undoLog.add(async () => {
		await restoreCollegeNotes(collegeNotes);
		for (const [key, note] of toUndo) {
			let row;
			if (storeName === "draftPicks") {
				row = await idb.cache[storeName].get(key);
			} else if (storeName === "games") {
				row = await idb.merged.games.get(key);
			} else if (storeName === "players") {
				row = await idb.merged.players.get(key);
			} else {
				row = await idb.merged.teamSeasons.get(key);
			}
			if (row) {
				row.note = note;
				row.noteBool = 1;
				await cacheStore.put(row);
			}
		}

		void toUI("realtimeUpdate", [noteUpdateEvents[type]]);

		return true;
	}, ["leagueChange"]);
};

const setNote = async (info: NoteInfo & { editedNote: string }) => {
	let cacheStore: NotesStore;
	let object;
	if (info.type === "draftPick") {
		cacheStore = idb.cache.draftPicks;
		object = await idb.cache.draftPicks.get(info.dpid);
	} else if (info.type === "game") {
		cacheStore = idb.cache.games;
		object = await idb.merged.games.get(info.gid);
	} else if (info.type === "player") {
		cacheStore = idb.cache.players;
		object = await idb.merged.players.get(info.pid);
	} else {
		cacheStore = idb.cache.teamSeasons;
		object = await idb.merged.teamSeasons.getByTidSeason(info.tid, info.season);
	}

	if (object) {
		if (info.editedNote === "") {
			delete object.note;
			delete object.noteBool;
		} else {
			object.note = info.editedNote;
			object.noteBool = 1;
		}
		await cacheStore.put(object);
	} else if (
		info.type !== "player" ||
		!(await noteCollegePlayer(info.pid, info.editedNote))
	) {
		throw new Error("Invalid object");
	}

	await toUI("realtimeUpdate", [noteUpdateEvents[info.type]]);
};

export const notesApi = {
	clearNotes,
	setNote,
};

type NotesApi = typeof notesApi;

declare module "@fne/contract" {
	interface WorkerMainApi extends NotesApi {}
}
