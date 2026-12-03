import {
	isGm,
	jobRecord,
	loadJobSeasons,
	yearsInRole,
} from "../core/executive/index.ts";
import { clearLeagueEvidenceMemo } from "../core/executive/gm/index.ts";
import {
	loadMemoryLabels,
	loadTransactions,
	hiddenBlock,
	toMemoryRows,
	toPublicGm,
	toPublicQuotes,
	meetingsWith,
} from "../core/executive/view/index.ts";
import type { GmExecutive } from "../../common/executiveTypes.ts";
import { idb } from "../db/idb.ts";
import { defineView } from "../util/defineView.ts";
import g from "../util/g.ts";

const QUOTES_SHOWN = 10;
const TRANSACTIONS_SHOWN = 50;

const processInputs = (params: { eid?: string }) => ({
	eid: Number.parseInt(params.eid ?? "", 10),
});

const teamOf = (gm: GmExecutive) => {
	const open = gm.tenures.find((t) => t.end === undefined);
	const team = open && g.get("teamInfoCache")[open.tid];
	return open && team
		? {
				tid: open.tid,
				region: team.region,
				name: team.name,
				abbrev: team.abbrev,
			}
		: undefined;
};

const rosterOf = async (tid: number) =>
	(await idb.cache.players.indexGetAll("playersByTid", tid))
		.map((p) => ({
			pid: p.pid,
			name: `${p.firstName} ${p.lastName}`,
			pos: p.ratings.at(-1)!.pos,
			value: p.value,
		}))
		.sort((a, b) => b.value - a.value)
		.map(({ value, ...rest }) => rest);

// Another team's GM can be met, the user's own seat cannot, so only a rival gets meeting options
const meetingsOf = async (gm: GmExecutive) => {
	const open = gm.tenures.find((t) => t.end === undefined);
	const meetings = await meetingsWith(gm.eid);
	if (!open || !meetings) {
		return undefined;
	}
	return { ...meetings, roster: await rosterOf(open.tid) };
};

const profile = async (gm: GmExecutive) => {
	const season = g.get("season");
	const seasons = await loadJobSeasons(gm.tenures);
	return {
		gm: toPublicGm(gm),
		team: teamOf(gm),
		overview: {
			job: jobRecord(gm.tenures, seasons, season),
			yearsInJob: yearsInRole(gm.tenures, season),
			quotes: toPublicQuotes(gm, QUOTES_SHOWN),
		},
		relationship: { rows: toMemoryRows(gm, await loadMemoryLabels(gm)) },
		meetings: await meetingsOf(gm),
		transactions: await loadTransactions(gm, TRANSACTIONS_SHOWN),
	};
};

export default defineView({
	id: "gm",
	processInputs,
	load: async ({ inputs, updateEvents, prevInputs }) => {
		if (
			prevInputs?.eid === inputs.eid &&
			!updateEvents.has("firstRun") &&
			!updateEvents.has("newPhase") &&
			!updateEvents.has("playerMovement") &&
			!updateEvents.has("gameAttributes") &&
			!updateEvents.has("gameSim") &&
			!updateEvents.has("team")
		) {
			return;
		}
		const gm = Number.isNaN(inputs.eid)
			? undefined
			: await idb.cache.executives.get(inputs.eid);
		if (gm === undefined || !isGm(gm)) {
			// https://stackoverflow.com/a/59923262/786644
			const returnValue = { errorMessage: "General manager not found" };
			return returnValue;
		}
		if (updateEvents.has("gameAttributes")) {
			clearLeagueEvidenceMemo();
		}
		const godMode = g.get("godMode");
		return {
			godMode,
			...(await profile(gm)),
			...(godMode ? { hidden: hiddenBlock(gm) } : {}),
		};
	},
});
