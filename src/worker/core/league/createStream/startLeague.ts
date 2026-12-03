import { PHASE } from "../../../../common/constants.ts";
import type { Team } from "../../../../common/types/team.ts";
import { idb } from "../../../db/idb.ts";
import logEvent from "../../../util/logEvent.ts";
import updatePhase from "../../../util/updatePhase.ts";
import updateStatus from "../../../util/updateStatus.ts";
import g from "../../../util/g.ts";
import { getAutoTicketPriceByTid } from "../../game/attendance.ts";
import setRepeatSeason from "../setRepeatSeason.ts";
import type { ExtraFromStream } from "./types.ts";
import newSchedulePlayoffsDay from "../../season/newSchedulePlayoffsDay.ts";
import rosterAutoSort from "../../team/rosterAutoSort.ts";

// Handle repeatSeason after creating league, so we know what random players were created
export const applyRepeatSeason = async (
	repeatSeason: Parameters<typeof setRepeatSeason>[0],
) => {
	const currentRepeatSeasonType = g.get("repeatSeason")?.type ?? "disabled";
	if (repeatSeason !== currentRepeatSeasonType) {
		await setRepeatSeason(repeatSeason);
	}
};

// If league file has players with roster order set, don't auto sort even if skipNewPhase is false
const autoSortRosters = async (
	teams: Team[],
	teamHasRosterOrder: ExtraFromStream["teamHasRosterOrder"],
) => {
	for (const t of teams) {
		if (t.disabled) {
			continue;
		}

		if (!teamHasRosterOrder.has(t.tid) || !g.get("userTids").includes(t.tid)) {
			await rosterAutoSort(t.tid);
		}
	}
};

/** A league file that has a phase keeps it, and any other new league starts its phase and sorts its rosters. */
export const startPhase = async ({
	extraFromStream,
	skipNewPhase,
	teams,
}: {
	extraFromStream: ExtraFromStream;
	skipNewPhase: boolean;
	teams: Team[];
}) => {
	if (!skipNewPhase) {
		updatePhase();
		await updateStatus();
		await autoSortRosters(teams, extraFromStream.teamHasRosterOrder);
	}

	if (g.get("phase") === PHASE.PLAYOFFS) {
		await newSchedulePlayoffsDay();
	}
};

export const welcomeEvent = async (hasEvents: boolean) => {
	if (hasEvents) {
		return;
	}

	await logEvent({
		text: "Welcome to your new league!",
		type: "newLeague",
		tids: [g.get("userTid")],
		showNotification: false,
		score: 20,
	});
};

export const setAutoTicketPrices = async () => {
	for (const t of await idb.cache.teams.getAll()) {
		if (!t.disabled && t.autoTicketPrice !== false) {
			t.budget.ticketPrice = await getAutoTicketPriceByTid(t.tid);
		}
	}
};
