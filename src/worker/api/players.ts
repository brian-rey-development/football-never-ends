import type {
	Contract,
	FlatContractInfo,
} from "../../common/types/contract.ts";
import type { Player } from "../../common/types/player.ts";
import { PHASE, PLAYER } from "../../common/constants.ts";
import { RATINGS, type PlayerRatings } from "@fne/football";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import local from "../util/local.ts";
import { toUI } from "../util/toUI.ts";
import { last } from "@fne/kernel";
import { maxBy } from "../../common/utils.ts";
import {
	finalizePlayersRelativesList,
	formatPlayerRelativesList,
} from "../views/customizePlayer.ts";
import { advancedPlayerSearch } from "./advancedPlayerSearch.ts";
import { statTypes } from "../views/playerGraphs.ts";
import { getStats } from "../../common/advancedPlayerSearch.ts";
import {
	addContract,
	createContract,
	type ContractInput,
	fillContractDefaults,
} from "../core/contract/index.ts";
import { choice } from "../../common/random.ts";
import { ovr as playerOvr } from "@fne/football";
import augmentPartialPlayer from "../core/player/augmentPartialPlayer.ts";
import { format } from "../core/player/format/index.ts";
import genJerseyNumber from "../core/player/genJerseyNumber.ts";
import remove from "../core/player/remove.ts";
import setJerseyNumber from "../core/player/setJerseyNumber.ts";
import updateValues from "../core/player/updateValues.ts";

const getPlayerGraphStat = ({
	prev,
}: {
	prev?: { statType?: string; stat?: string };
}) => {
	const statType = prev?.statType ?? choice(statTypes);
	const stats = getStats(statType);
	const stat =
		prev?.stat !== undefined && stats.includes(prev.stat)
			? prev.stat
			: choice(stats);
	return {
		statType,
		stat,
	};
};

// Contracts from the league a player was exported from, shifted by seasonOffset, and only for seasons before the current season. Teams in the other league aren't the same as teams here, so they're unknown.
const getImportedContractHistory = (
	p: ImportedPlayer,
	seasonOffset: number,
	currentSeason: number,
): Contract[] => {
	let contracts: Contract[];
	if (p.contracts) {
		contracts = p.contracts.map((contract: ContractInput) =>
			fillContractDefaults(helpers.deepCopy(contract)),
		);
		for (const contract of contracts) {
			contract.start += seasonOffset;
			if (contract.endedEarly) {
				contract.endedEarly.season += seasonOffset;
			}
			for (const payment of contract.payments) {
				payment.season += seasonOffset;
			}
		}
	} else {
		contracts = [];
	}

	const output: Contract[] = [];
	for (const contract of contracts) {
		const numPastSeasons = currentSeason - contract.start;
		if (numPastSeasons <= 0) {
			continue;
		}
		contract.amounts = contract.amounts.slice(0, numPastSeasons);
		contract.payments = contract.payments
			.filter((payment) => payment.season < currentSeason)
			.map((payment) => ({
				...payment,
				tid: PLAYER.DOES_NOT_EXIST,
			}));
		// Event is in a different league
		delete contract.eid;
		// Not owed by any team in this league
		delete contract.endedEarly?.tid;
		output.push(contract);
	}

	return output;
};

// A player from another league's file, which may say the season it was exported in
type ImportedPlayer = Player & {
	exportedSeason?: number;
};

const importPlayers = async ({
	includeStats,
	players,
}: {
	includeStats: boolean;
	players: {
		p: ImportedPlayer;
		contractAmount: string;
		contractExp: string;
		draftYear: string;
		season: number;
		seasonOffset: number;
		tid: number;
	}[];
}) => {
	const currentSeason = g.get("season");
	const currentPhase = g.get("phase");

	for (const {
		p,
		contractAmount,
		contractExp,
		draftYear,
		season,
		seasonOffset,
		tid,
	} of players) {
		// An exported file can leave the stats out
		const stats = (includeStats ? p.stats : undefined) ?? [];
		for (const row of stats) {
			// Not worth trying to match up tids - even with srID it's not the same league so those aren't actually the same teams
			row.tid = PLAYER.DOES_NOT_EXIST;
		}

		const newContract: FlatContractInfo = {
			amount: helpers.roundContract(
				helpers.localeParseFloat(contractAmount) * 1000,
			),
			exp: Number.parseInt(contractExp),
		};

		// Filtering by season can leave none, which the checks below catch
		const ratings: PlayerRatings[] = p.ratings;
		const p2 = {
			born: p.born,
			college: p.college,
			contractDemand: newContract,
			contracts: [] as Contract[],
			draft: {
				...p.draft,
				round: 0,
				pick: 0,
				tid: -1,
				originalTid: -1,
			},
			face: p.face,
			firstName: p.firstName,
			hgt: p.hgt,
			imgURL: p.imgURL,
			injuries: p.injuries ?? [],
			lastName: p.lastName,
			ratings,
			srID: p.srID,
			stats,
			tid,
			transactions: [
				{
					season: currentSeason,
					phase: currentPhase,
					tid,
					type: "import",
				},
			],
			weight: p.weight,

			// Particularly important because stats are ignored, so jersey number is lost without this
			jerseyNumber: p.stats?.at(-1)?.jerseyNumber ?? p.jerseyNumber,
		};

		if (p.customMoodItems) {
			Object.assign(p2, { customMoodItems: p.customMoodItems });
		}
		if (p.noteBool) {
			Object.assign(p2, { note: p.note, noteBool: p.noteBool });
		}
		if (p.real) {
			Object.assign(p2, { real: p.real });
		}

		// Only add injury if the season wasn't changed by the user. These variables copied from ImportPlayers init
		const exportedSeason: number | undefined =
			typeof p.exportedSeason === "number" ? p.exportedSeason : undefined;
		const season2 = (exportedSeason ?? p.ratings.at(-1)!.season) + seasonOffset;
		if (season === season2) {
			Object.assign(p2, { injury: p.injury });
		}

		const adjustAndFilter = (
			key: "injuries" | "ratings" | "stats",
			seasonOffset: number,
			draftProspect: boolean,
		) => {
			for (const row of p2[key]) {
				row.season += seasonOffset;
			}

			let offset = 0;
			if (!draftProspect) {
				if (key === "injuries" && currentPhase < PHASE.REGULAR_SEASON) {
					// No injuries from current season, if current season has not started yet
					offset = -1;
				} else if (key === "stats" && currentPhase <= PHASE.PLAYOFFS) {
					// Don't include current season stats if the season has not started yet. Might be good to separate playoff stats and non-playoff stats and use different phase cutoffs, but whatever.
					offset = -1;
				}
			}

			const isThrough = (row: { season: number }) =>
				row.season <= currentSeason + offset;
			if (key === "injuries") {
				p2.injuries = p2.injuries.filter(isThrough);
			} else if (key === "ratings") {
				p2.ratings = p2.ratings.filter(isThrough);
			} else {
				p2.stats = p2.stats.filter(isThrough);
			}
		};

		if (tid === PLAYER.UNDRAFTED) {
			const draftYearInt = Number.parseInt(draftYear);
			if (
				Number.isNaN(draftYearInt) ||
				draftYearInt < currentSeason ||
				(currentPhase > PHASE.DRAFT && draftYearInt === currentSeason)
			) {
				throw new Error("Invalid draft year");
			}

			const ratingsSeason = season - seasonOffset;
			const ageAtDraft = ratingsSeason - p2.born.year;

			p2.draft.year = draftYearInt;
			p2.born.year = draftYearInt - ageAtDraft;

			const ratings = p2.ratings.find((row) => row.season === ratingsSeason);
			if (!ratings) {
				throw new Error(
					`Ratings not found for player ${p.pid} in season ${ratingsSeason}`,
				);
			}

			p2.injuries = [];
			p2.ratings = [ratings];
			adjustAndFilter("stats", currentSeason - ratingsSeason, true);
			ratings.season = p2.draft.year;
		} else {
			// How many seasons to adjust player to bring him aligned with current season, as an active player at the selected age
			const seasonOffset2 = currentSeason - (season - seasonOffset);

			p2.born.year += seasonOffset2;
			p2.draft.year += seasonOffset2;

			adjustAndFilter("injuries", seasonOffset2, false);
			adjustAndFilter("ratings", seasonOffset2, false);
			adjustAndFilter("stats", seasonOffset2, false);

			p2.contracts = getImportedContractHistory(
				p,
				seasonOffset2,
				currentSeason,
			);
		}

		// Players on a team sign the contract entered when importing
		if (tid >= 0) {
			addContract(
				p2,
				createContract({
					contract: newContract,
					type: "unknown",
				}),
			);
		}

		const p3 = await augmentPartialPlayer(p2);
		if (p3.jerseyNumber !== undefined && g.get("phase") <= PHASE.PLAYOFFS) {
			// Make sure there is no conflict with the team we're importing to
			setJerseyNumber(p3, await genJerseyNumber(p3));
		}
		await updateValues(p3);

		await idb.cache.players.put(p3);
	}

	await toUI("realtimeUpdate", [["playerMovement"]]);
};

const loadRetiredPlayers = async () => {
	const playerNames = await idb.merged.players.getAll(undefined, {
		map: formatPlayerRelativesList,
	});

	return finalizePlayersRelativesList(playerNames);
};

const ovr = ({ ratings, pos }: { ratings: PlayerRatings; pos: string }) => {
	return playerOvr(ratings, pos);
};

const ratingsStatsPopoverInfo = async ({
	pid,
	season,
}: {
	pid: number;
	season?: number;
}) => {
	const blankObj = {
		abbrev: undefined,
		age: undefined,
		jerseyNumber: undefined,
		name: undefined,
		note: undefined,
		ratings: undefined,
		stats: undefined,
		tid: undefined,
		type: undefined,
	};

	if (Number.isNaN(pid) || typeof pid !== "number") {
		return blankObj;
	}

	let p;
	if (local.exhibitionGamePlayers) {
		p = local.exhibitionGamePlayers[pid];
	} else if (local.liveSimRatingsStatsPopoverPlayers) {
		p = local.liveSimRatingsStatsPopoverPlayers[pid];
	}

	if (!p) {
		p = await idb.merged.players.get(pid);
	}

	if (!p) {
		return blankObj;
	}

	const currentSeason = g.get("season");

	let actualSeason: number | undefined;
	let draftProspect = false;
	if (local.exhibitionGamePlayers && p.stats.length > 0) {
		actualSeason = p.stats.at(-1)!.season;
	} else {
		if (season !== undefined) {
			// For draft prospects, show their draft season, otherwise they will be skipped due to not having ratings in g.get("season")
			actualSeason = p.draft.year > season ? p.draft.year : season;
		} else {
			actualSeason =
				p.draft.year > currentSeason ? p.draft.year : currentSeason;
		}

		// If player has no stats that season and is not a draft prospect, show career stats
		if (
			p.draft.year < actualSeason &&
			!p.ratings.some((row) => row.season === actualSeason)
		) {
			actualSeason = undefined;
		}

		if (p.draft.year === actualSeason) {
			draftProspect = true;
			actualSeason = undefined;
		}
	}

	const stats = ["keyStats"] as const;

	const includeAbbrev = !local.exhibitionGamePlayers;
	const attrs = [
		"name",
		"jerseyNumber",
		"tid",
		"age",
		"note",
		...(includeAbbrev ? (["abbrev"] as const) : []),
	] as const;
	const ratings = [
		"pos",
		"ovr",
		"pot",
		"season",
		"tid",
		...RATINGS,
		...(includeAbbrev ? (["abbrev"] as const) : []),
	] as const;

	const formatOptions = {
		attrs,
		ratings,
		stats: ["tid", "season", "playoffs", ...stats],
		showNoStats: true,
		showRetired: true,
		oldStats: true,
		fuzz: true,
	} as const;

	let info;
	if (actualSeason === undefined) {
		// Career stats
		const p2 = await format(p, formatOptions);
		if (!p2) {
			return blankObj;
		}

		const { careerStats, ratings: allRatings, stats: allStats, ...rest } = p2;

		// Draft prospect ratings, or peak ratings
		const ratingsRow = draftProspect
			? allRatings[0]
			: (maxBy(allRatings, (row) => row.ovr) ?? last(allRatings));

		info = {
			...rest,
			age: ratingsRow.season - p.born.year,
			ratingsRow,
			statsRow: careerStats,
		};
	} else {
		const p2 = await format(p, {
			...formatOptions,
			season: actualSeason,
		});
		if (!p2) {
			return blankObj;
		}

		const { ratings: ratingsRow, stats: statsRow, ...rest } = p2;
		info = {
			...rest,
			ratingsRow,
			statsRow,
		};
	}

	// abbrev and tid in ratings/stats are only used to determine the team for past seasons, so remove them from the output
	const {
		abbrev: ratingsAbbrev,
		tid: ratingsTid,
		...ratingsOutput
	} = info.ratingsRow;
	const {
		playoffs: statsPlayoffs,
		season: statsSeason,
		tid: statsTid,
		...statsOutput
	} = info.statsRow;
	const {
		ratingsRow,
		statsRow,
		abbrev: currentAbbrev,
		tid: currentTid,
		...rest
	} = info;

	let abbrev: string | undefined = currentAbbrev;
	let tid: number | undefined = currentTid;
	if (actualSeason === undefined || actualSeason < currentSeason) {
		abbrev = ratingsAbbrev;
		tid = ratingsTid;
	}

	let type: "career" | "current" | "draft" | number;
	if (draftProspect) {
		type = "draft";
	} else if (actualSeason === undefined) {
		type = "career";
	} else if (actualSeason >= currentSeason) {
		type = "current";
	} else {
		type = actualSeason;
	}
	return {
		...rest,
		abbrev,
		tid,
		ratings: ratingsOutput,
		stats: statsOutput,
		type,
	};
};

const removePlayers = async (pids: number[]) => {
	await remove(pids);
	await toUI("realtimeUpdate", [["playerMovement"]]);
};

export const playersApi = {
	ovr,
	ratingsStatsPopoverInfo,
	getPlayerGraphStat,
	advancedPlayerSearch,
	loadRetiredPlayers,
	importPlayers,
	removePlayers,
};

type PlayersApi = typeof playersApi;

declare module "@fne/contract" {
	interface WorkerMainApi extends PlayersApi {}
}
