import { COLLEGE_PID_BASE } from "../../../../common/constants.ts";
import type { Player } from "../../../../common/types/player.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import logEvent from "../../../util/logEvent.ts";
import { prospectsOf } from "../io/draftContext.ts";
import { getTeamScouting } from "../../scouting/state.ts";
import { classComesFromCollege, collegeFeedsDraft } from "./fromCollege.ts";
import remove from "../../player/remove.ts";

const isGenerated = (p: Player) => p.pid < COLLEGE_PID_BASE;

const requestedPids = async () => {
	const teams = await Promise.all(
		g.get("userTids").map((tid) => idb.cache.teams.get(tid)),
	);
	return new Set(
		teams.flatMap((t) => getTeamScouting(t).pending.map((req) => req.pid)),
	);
};

// A real player and one with a picture of his own came from a file or from the user's hand, not from the generator
const isHandMade = (p: Player) => Boolean(p.real) || Boolean(p.imgURL);

const isTouched = (p: Player, requested: Set<number>) =>
	isHandMade(p) ||
	Boolean(p.watch) ||
	Boolean(p.note) ||
	Boolean(p.noteBool) ||
	requested.has(p.pid) ||
	(p.scoutingReports ?? []).some((report) =>
		g.get("userTids").includes(report.tid),
	);

const untouchedGenerated = async (year: number, requested: Set<number>) =>
	(await prospectsOf(year)).filter(
		(p) => isGenerated(p) && !isTouched(p, requested),
	);

const yearsHandedToCollege = (years: readonly number[]) =>
	years.filter(classComesFromCollege);

const announce = (removed: number) =>
	logEvent({
		type: "draft",
		text: `The college league now supplies the draft classes, so ${removed} generated prospects were removed. The ones you watched, noted or scouted stay.`,
		tids: g.get("userTids"),
	});

// A league that turns the college league on already holds generated prospects for the classes the college league now supplies. Those the user has not touched make room for the college players. `owed` are the draft years the pro league keeps classes for.
export const leaveClassesToCollege = async (
	owed: readonly number[],
): Promise<number> => {
	if (!collegeFeedsDraft()) {
		return 0;
	}
	const requested = await requestedPids();
	const pids: number[] = [];
	for (const year of yearsHandedToCollege(owed)) {
		const removed = await untouchedGenerated(year, requested);
		pids.push(...removed.map((p) => p.pid));
	}
	if (pids.length === 0) {
		return 0;
	}
	await remove(pids);
	await announce(pids.length);
	return pids.length;
};
