import { ratingsAtDraft } from "../core/player/ratingsAtDraft.ts";
import { PHASE, PLAYER } from "../../common/constants.ts";
import type { Player } from "../../common/types/player.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import local from "../util/local.ts";
import { minBy } from "../../common/utils.ts";
import { defineView } from "../util/defineView.ts";
import { getFootballDraft } from "./footballDraft.ts";
import { loadDraftBoard } from "./draftBoard.ts";
import genOrder from "../core/draft/genOrder.ts";
import getOrder from "../core/draft/getOrder.ts";
import { loadUserValueInputs } from "../core/player/userValue.ts";
import { getUserValue } from "../core/player/userValue.ts";

const processInputs = () => {
	if (
		g.get("phase") !== PHASE.DRAFT &&
		g.get("phase") !== PHASE.FANTASY_DRAFT &&
		g.get("phase") !== PHASE.EXPANSION_DRAFT
	) {
		return {
			redirectUrl: helpers.leagueUrl([
				g.get("phase") === PHASE.AFTER_DRAFT
					? "draft_history"
					: "draft_scouting",
			]),
		};
	}

	if (
		g.get("phase") === PHASE.EXPANSION_DRAFT &&
		g.get("expansionDraft").phase === "protection"
	) {
		return {
			redirectUrl: helpers.leagueUrl(["protect_players"]),
		};
	}
};

const getUserNextPickYear = async () => {
	const userTids = g.get("userTids");

	const draftPicks = (await idb.cache.draftPicks.getAll()).filter(
		(dp) => userTids.includes(dp.tid) && typeof dp.season === "number",
	);

	// This could be the current season, but that's fine because the UI handles that case
	let nextPickYear = minBy(draftPicks, "season")?.season as number | undefined;

	// No picks at all in future drafts, so find what the next one to be generated is
	nextPickYear ??= g.get("season") + g.get("numSeasonsFutureDraftPicks");

	return nextPickYear;
};

export default defineView({
	id: "draft",
	processInputs,
	load: async ({ updateEvents }) => {
		if (
			updateEvents.has("firstRun") ||
			updateEvents.has("playerMovement") ||
			updateEvents.has("draftBoard") ||
			updateEvents.has("notes") ||
			updateEvents.has("watchList") ||
			updateEvents.has("newPhase")
		) {
			const fantasyDraft = g.get("phase") === PHASE.FANTASY_DRAFT;
			const expansionDraft = g.get("expansionDraft");
			let expansionDraftFilteredTeams:
				| { abbrevs: string[]; limit: number }
				| undefined;

			let draftPicks = await getOrder();

			// DIRTY QUICK FIX FOR sometimes there are twice as many draft picks as needed, and one set has all pick 0
			if (
				!fantasyDraft &&
				g.get("phase") !== PHASE.EXPANSION_DRAFT &&
				draftPicks.length > 2 * g.get("numActiveTeams")
			) {
				const draftPicks2 = draftPicks.filter((dp) => dp.pick > 0);

				if (draftPicks2.length === 2 * g.get("numActiveTeams")) {
					const toDelete = draftPicks.filter((dp) => dp.pick === 0);

					for (const dp of toDelete) {
						await idb.cache.draftPicks.delete(dp.dpid);
					}

					draftPicks = draftPicks2;
				}
			}

			// DIRTY QUICK FIX
			// Not sure why this is needed! Maybe related to lottery running before the phase change?
			if (
				draftPicks.some((dp) => dp.pick === 0) &&
				g.get("draftType") !== "freeAgents"
			) {
				await genOrder(false);
				draftPicks = await getOrder();
			}

			const isFantasyOrExpansionDraft =
				fantasyDraft ||
				(g.get("phase") === PHASE.EXPANSION_DRAFT &&
					expansionDraft.phase === "draft");

			let draftedRaw: Player[];

			if (isFantasyOrExpansionDraft) {
				draftedRaw = local.fantasyDraftResults;
			} else {
				draftedRaw = (
					await idb.cache.players.indexGetAll("playersByTid", [0, Infinity])
				).filter((p) => p.draft.year === g.get("season"));
				draftedRaw.sort(
					(a, b) =>
						100 * a.draft.round +
						a.draft.pick -
						(100 * b.draft.round + b.draft.pick),
				);
			}

			let undraftedRaw: Player[];

			if (fantasyDraft) {
				// After fantasy draft, tids are reset, so actually the remaining undrafted players are free agents
				const undraftedTID =
					draftPicks.length > 0 ? PLAYER.UNDRAFTED : PLAYER.FREE_AGENT;

				undraftedRaw = await idb.cache.players.indexGetAll(
					"playersByTid",
					undraftedTID,
				);
			} else if (
				g.get("phase") === PHASE.EXPANSION_DRAFT &&
				expansionDraft.phase === "draft"
			) {
				undraftedRaw = (
					await idb.cache.players.indexGetAll("playersByTid", [0, Infinity])
				).filter((p) => expansionDraft.availablePids.includes(p.pid));

				if (expansionDraft.numPerTeam !== undefined) {
					// Keep logic in sync with runPicks.ts
					const tidsOverLimit: number[] = [];
					for (const [tidString, numPerTeam] of Object.entries(
						expansionDraft.numPerTeamDrafted,
					)) {
						if (numPerTeam >= expansionDraft.numPerTeam) {
							const tid = Number.parseInt(tidString);
							tidsOverLimit.push(tid);
						}
					}

					if (tidsOverLimit.length > 0) {
						const numPlayersBefore = undraftedRaw.length;
						undraftedRaw = undraftedRaw.filter(
							(p) => !tidsOverLimit.includes(p.tid),
						);
						if (undraftedRaw.length !== numPlayersBefore) {
							const abbrevs = tidsOverLimit
								.map((tid) => helpers.getAbbrev(tid))
								.sort();
							expansionDraftFilteredTeams = {
								abbrevs,
								limit: expansionDraft.numPerTeam,
							};
						}
					}
				}
			} else {
				undraftedRaw = (
					await idb.cache.players.indexGetAll("playersByDraftYearRetiredYear", [
						[g.get("season")],
						[g.get("season"), Infinity],
					])
				).filter((p) => p.tid === PLAYER.UNDRAFTED);

				// DIRTY QUICK FIX FOR v10 db upgrade bug - eventually remove
				// This isn't just for v10 db upgrade! The same fix is needed when a draft class is not generated with the correct seasons
				for (const p of undraftedRaw) {
					// A prospect from college has a row for each college season, and only the one of his draft is checked
					const row = ratingsAtDraft(p);
					const season = row.season;

					if (season !== g.get("season") && g.get("phase") === PHASE.DRAFT) {
						console.log("FIXING MESSED UP DRAFT CLASS");
						console.log(season);
						row.season = g.get("season");
						await idb.cache.players.put(p);
					}
				}
			}

			await loadUserValueInputs();
			const userValues = new Map(
				undraftedRaw.map((p) => [p.pid, getUserValue(p)]),
			);
			undraftedRaw.sort(
				(a, b) => userValues.get(b.pid)! - userValues.get(a.pid)!,
			);
			const userNextPickYear = await getUserNextPickYear();

			const footballDraft = await getFootballDraft({
				prospects: undraftedRaw,
				drafted: draftedRaw,
				picks: draftPicks,
			});

			return {
				// A fantasy or expansion draft picks from players already in the league, so only the real draft has a board
				board:
					g.get("phase") === PHASE.DRAFT ? await loadDraftBoard() : undefined,
				challengeNoDraftPicks: g.get("challengeNoDraftPicks"),
				expansionDraftFilteredTeams,
				footballDraft,
				userNextPickYear,
			};
		}
	},
});
