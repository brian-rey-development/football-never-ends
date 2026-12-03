import { PHASE, PLAYER } from "../../common/constants.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import { defineView } from "../util/defineView.ts";
import { getFootballScouting } from "./footballDraft.ts";

const processInputs = () => {
	if (g.get("phase") === PHASE.FANTASY_DRAFT) {
		return { redirectUrl: helpers.leagueUrl(["draft"]) };
	}
};

export default defineView({
	id: "draftScouting",
	processInputs,
	load: async ({ updateEvents }) => {
		if (
			updateEvents.has("firstRun") ||
			updateEvents.has("playerMovement") ||
			updateEvents.has("scoutingReport") ||
			updateEvents.has("watchList")
		) {
			// Once a new draft class is generated, if the next season hasn't started, need to bump up year numbers
			const seasonOffset = g.get("phase") >= PHASE.RESIGN_PLAYERS ? 1 : 0;

			const firstSeason = g.get("season") + seasonOffset;

			const players = (
				await idb.cache.players.indexGetAll("playersByDraftYearRetiredYear", [
					[firstSeason],
					[Infinity, Infinity],
				])
			).filter((p) => p.tid === PLAYER.UNDRAFTED);

			let maxDraftYear = firstSeason + 2;
			for (const p of players) {
				if (p.draft.year > maxDraftYear) {
					maxDraftYear = p.draft.year;
				}
			}

			const years = Array.from(
				{ length: maxDraftYear - firstSeason + 1 },
				(_, i) => firstSeason + i,
			);

			return {
				footballScouting: await getFootballScouting(players, years),
			};
		}
	},
});
