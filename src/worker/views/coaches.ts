import type { CoachExecutive } from "../../common/executiveTypes.ts";
import { availableCoaches } from "../core/executive/coach/index.ts";
import { loadCoachBoard, toPublicCoach } from "../core/executive/view/index.ts";
import {
	openTenureOf,
	jobRecord,
	loadJobSeasons,
} from "../core/executive/index.ts";
import { defineView } from "../util/defineView.ts";
import g from "../util/g.ts";

type Board = Awaited<ReturnType<typeof loadCoachBoard>>;

const headRow = async (
	tid: number,
	coach: CoachExecutive | undefined,
	board: Board,
) => {
	const tenure = coach && openTenureOf(coach);
	const tenures = tenure ? [tenure] : [];
	const info = g.get("teamInfoCache")[tid];
	return {
		tid,
		region: info?.region ?? "",
		name: info?.name ?? "",
		coach: coach && {
			...toPublicCoach(coach),
			since: tenure?.start.season,
			grades: board.gradesOf(coach),
			gradedAmong: board.gradedAmong(coach),
			job: jobRecord(tenures, await loadJobSeasons(tenures), g.get("season")),
		},
	};
};

const activeTids = () =>
	g
		.get("teamInfoCache")
		.flatMap((info, tid) => (info && !info.disabled ? [tid] : []));

const loadHeads = (board: Board) => {
	const byTid = new Map(
		board.coaches.flatMap((coach) => {
			const tid = openTenureOf(coach)?.tid;
			return tid === undefined ? [] : [[tid, coach] as const];
		}),
	);
	return Promise.all(
		activeTids().map((tid) => headRow(tid, byTid.get(tid), board)),
	);
};

const userHasCoach = (board: Board, tid: number) =>
	board.coaches.some((coach) => openTenureOf(coach)?.tid === tid);
export default defineView({
	id: "coaches",
	load: async ({ updateEvents }) => {
		if (
			!updateEvents.has("firstRun") &&
			!updateEvents.has("newPhase") &&
			!updateEvents.has("playerMovement") &&
			!updateEvents.has("gameAttributes") &&
			!updateEvents.has("gameSim") &&
			!updateEvents.has("team")
		) {
			return;
		}
		const board = await loadCoachBoard();
		const userTid = g.get("spectator") ? undefined : g.get("userTid");
		return {
			season: g.get("season"),
			userTid,
			canHire: userTid !== undefined && !userHasCoach(board, userTid),
			heads: await loadHeads(board),
			available: await availableCoaches(),
		};
	},
});
