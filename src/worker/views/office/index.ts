import type { UpdateEvents } from "../../../common/types/updateEvents.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { defineView } from "../../util/defineView.ts";
import { getFootballWatchList } from "../footballWatch.ts";
import { officeNotes } from "./notes.ts";
import { officeMatters } from "./matters.ts";
import { userTasks } from "./tasks.ts";
import getPayrolls from "../../core/team/getPayrolls.ts";

const THOUSANDS_PER_MILLION = 1000;

const spacesOf = async () => {
	const cap = g.get("salaryCap");
	return Object.entries(await getPayrolls()).map(([team, payroll]) => ({
		tid: Number(team),
		space: cap - payroll,
	}));
};

// The user's cap space in millions with its rank among the teams and the league average, so the office can say where the team stands. Undefined without a cap
const capFigure = async (tid: number) => {
	if (g.get("salaryCapType") === "none") {
		return undefined;
	}
	const spaces = await spacesOf();
	const mine = spaces.find((entry) => entry.tid === tid)?.space;
	if (mine === undefined) {
		return undefined;
	}
	const total = spaces.reduce((sum, entry) => sum + entry.space, 0);
	return {
		space: mine / THOUSANDS_PER_MILLION,
		rank: 1 + spaces.filter((entry) => entry.space > mine).length,
		teams: spaces.length,
		average: total / spaces.length / THOUSANDS_PER_MILLION,
	};
};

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
	cap: await capFigure(tid),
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
