import type { UpdateEvents } from "../../../common/types/updateEvents.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import type { ViewArgs } from "../../util/defineView.ts";
import { flaggedCollegeRows } from "../collegeFlagged.ts";
import { countNotes } from "./notes.ts";
import { officeMatters } from "./matters.ts";
import { userTasks } from "./tasks.ts";

const SHOWN = 3;

const RELOAD_ON: UpdateEvents = [
	"firstRun",
	"tasks",
	"notes",
	"watchList",
	"playerMovement",
	"gameSim",
	"newPhase",
];

const countWatching = async () =>
	(await idb.merged.players.getAll({ watch: true })).length +
	(await flaggedCollegeRows("watch")).length;

const loadDesk = async (tid: number) => {
	const open = (await userTasks(tid)).filter((task) => !task.done);
	return {
		matters: (await officeMatters(tid)).slice(0, SHOWN),
		tasks: open.slice(0, SHOWN),
		openTasks: open.length,
		watching: await countWatching(),
		notes: await countNotes(),
	};
};

// The overview's glimpse of the office, so the GM sees what needs doing before opening it
export const updateOfficeDesk = async ({ updateEvents }: ViewArgs) =>
	RELOAD_ON.some((event) => updateEvents.has(event))
		? { officeDesk: await loadDesk(g.get("userTid")) }
		: undefined;
