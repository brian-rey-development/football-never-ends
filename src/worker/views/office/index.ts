import type { UpdateEvents } from "../../../common/types/updateEvents.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { defineView } from "../../util/defineView.ts";
import { getFootballWatchList } from "../footballWatch.ts";
import { officeNotes } from "./notes.ts";
import { officeMatters } from "./matters.ts";
import { userTasks } from "./tasks.ts";

const RELOAD_ON: UpdateEvents = [
	"firstRun",
	"tasks",
	"notes",
	"watchList",
	"playerMovement",
	"gameSim",
	"newPhase",
	"team",
];

const loadOffice = async (tid: number) => ({
	tid,
	season: g.get("season"),
	phase: g.get("phase"),
	tasks: await userTasks(tid),
	matters: await officeMatters(tid),
	notes: await officeNotes(),
	watched: await getFootballWatchList(
		await idb.merged.players.getAll({ watch: true }),
	),
});

export default defineView({
	id: "office",
	load: ({ updateEvents }) =>
		RELOAD_ON.some((event) => updateEvents.has(event))
			? loadOffice(g.get("userTid"))
			: undefined,
});
