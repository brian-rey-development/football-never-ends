import { COLLEGE_PID_BASE } from "../../../../common/constants.ts";
import type {
	Player,
	ScoutingReport,
} from "../../../../common/types/player.ts";
import { idb } from "../../../db/idb.ts";
import {
	getCollegePlayer,
	readCollegePlayers,
	readEveryCollegeRow,
	stagePatch,
} from "./db.ts";
import { collegeOn } from "../ports/enabled.ts";
import type { CollegePatch } from "./pending.ts";

// What the user may change on a college player
export type UserEdit = {
	// 0 clears the flag
	watch?: number;
	// An empty note clears it
	note?: string;
	// Added after the reports he has
	report?: ScoutingReport;
};

const NOTED = 1;

const watchPatch = (watch: number | undefined): CollegePatch => {
	if (watch === undefined) {
		return {};
	}
	return watch > 0 ? { set: { watch } } : { clear: ["watch"] };
};

const notePatch = (note: string | undefined): CollegePatch => {
	if (note === undefined) {
		return {};
	}
	return note === ""
		? { clear: ["note", "noteBool"] }
		: { set: { note, noteBool: NOTED } };
};

const patchOf = ({ watch, note, report }: UserEdit): CollegePatch => {
	const [flag, text] = [watchPatch(watch), notePatch(note)];
	return {
		set: { ...flag.set, ...text.set },
		clear: [...(flag.clear ?? []), ...(text.clear ?? [])],
		appendReport: report,
	};
};

// Staged as a patch, which is applied to the row as it is stored when the league is saved, so an edit and an offseason step that touch the same player both hold. False when the pid is not a college player.
export const editCollegePlayer = async (pid: number, edit: UserEdit) => {
	if (!(await getCollegePlayer(pid))) {
		return false;
	}
	stagePatch(pid, patchOf(edit));
	idb.cache.markDirty();
	return true;
};

const isFlagged = (p: Player) => p.watch !== undefined || p.noteBool === NOTED;

// Every college player with a watch flag or a note, for the lists and for the buttons that clear them. One who left and waits for the pro league keeps his until he is there.
export const flaggedCollegePlayers = async () =>
	(await readEveryCollegeRow()).filter(isFlagged);

const NOBODY: Promise<Player[]> = Promise.resolve([]);

// Whether the pid was ever given to a college player, in a league that has the college league on
export const wasCollegePid = (pid: number) =>
	collegeOn() && pid >= COLLEGE_PID_BASE;

// What the rest of the league worker may do with a college player the user points at. With the setting off there is no such player.
export const userPlayers = {
	get: (pid: number) =>
		collegeOn() ? getCollegePlayer(pid) : Promise.resolve(undefined),
	getAll: (pids: readonly number[]) =>
		collegeOn() ? readCollegePlayers(pids) : NOBODY,
	edit: async (pid: number, edit: UserEdit) =>
		collegeOn() && (await editCollegePlayer(pid, edit)),
	flagged: () => (collegeOn() ? flaggedCollegePlayers() : NOBODY),
};
