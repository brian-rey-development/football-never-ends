import college from "../core/college/index.ts";
import g from "../util/g.ts";

type WatchByPid = Record<number, number>;

const NOT_WATCHED = 0;

// A color the league does not have clears the flag, as it does on a pro player
const validWatch = (watch: number) =>
	watch < 1 || watch > g.get("numWatchColors") ? NOT_WATCHED : watch;

// Sets the flag on every pid that is a college player, and returns what each of them is now
export const watchCollegePlayers = async (
	pids: readonly number[],
	watch: number,
) => {
	const now: WatchByPid = {};
	for (const pid of pids) {
		if (await college.userPlayers.edit(pid, { watch: validWatch(watch) })) {
			now[pid] = validWatch(watch);
		}
	}
	return now;
};

// Clears the flags of one color, or of all, and returns what they were for the undo
export const clearCollegeWatch = async (type: "all" | number) => {
	const before: WatchByPid = {};
	for (const p of await college.userPlayers.flagged()) {
		if (p.watch !== undefined && (type === "all" || p.watch === type)) {
			before[p.pid] = p.watch;
		}
	}
	await watchCollegePlayers(Object.keys(before).map(Number), NOT_WATCHED);
	return before;
};

export const restoreCollegeWatch = async (before: WatchByPid) => {
	for (const [pid, watch] of Object.entries(before)) {
		await college.userPlayers.edit(Number(pid), { watch });
	}
	return before;
};

export const noteCollegePlayer = (pid: number, note: string) =>
	college.userPlayers.edit(pid, { note });

type NoteByPid = Record<number, string>;

export const clearCollegeNotes = async () => {
	const before: NoteByPid = {};
	for (const p of await college.userPlayers.flagged()) {
		if (p.note !== undefined) {
			before[p.pid] = p.note;
			await noteCollegePlayer(p.pid, "");
		}
	}
	return before;
};

export const restoreCollegeNotes = async (before: NoteByPid) => {
	for (const [pid, note] of Object.entries(before)) {
		await noteCollegePlayer(Number(pid), note);
	}
};
