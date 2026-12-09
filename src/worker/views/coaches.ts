import type { StaffRole } from "../../common/staffSkills.ts";
import { availableCoaches } from "../core/executive/coach/index.ts";
import { loadCoachBoard, toPublicCoach } from "../core/executive/view/index.ts";
import {
	openTenureOf,
	jobRecord,
	loadJobSeasons,
} from "../core/executive/index.ts";
import { defineView } from "../util/defineView.ts";
import g from "../util/g.ts";

type Board<R extends StaffRole> = Awaited<ReturnType<typeof loadCoachBoard<R>>>;
type Person<R extends StaffRole> = Board<R>["coaches"][number];

const staffRow = async <R extends StaffRole>(
	tid: number,
	coach: Person<R> | undefined,
	board: Board<R>,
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

const loadRows = <R extends StaffRole>(board: Board<R>) => {
	const byTid = new Map(
		board.coaches.flatMap((coach) => {
			const tid = openTenureOf(coach)?.tid;
			return tid === undefined ? [] : [[tid, coach] as const];
		}),
	);
	return Promise.all(
		activeTids().map((tid) => staffRow(tid, byTid.get(tid), board)),
	);
};

const userHasCoach = (board: Board<"coach">, tid: number) =>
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
		const board = await loadCoachBoard("coach");
		const userTid = g.get("spectator") ? undefined : g.get("userTid");
		return {
			season: g.get("season"),
			userTid,
			canHire: userTid !== undefined && !userHasCoach(board, userTid),
			heads: await loadRows(board),
			ocs: await loadRows(await loadCoachBoard("oc")),
			dcs: await loadRows(await loadCoachBoard("dc")),
			available: await availableCoaches(),
		};
	},
});
