import type {
	Award,
	AwardInfoIndividual,
	AwardInfoTeam,
	Awards,
} from "../../../common/types/awards.ts";
import type { GameAttributesLeague } from "../../../common/types/gameAttributes.ts";
import { groupByUnique } from "../../../common/utils.ts";
import { idb } from "../../db/idb.ts";
import addFirstNameShort from "../../util/addFirstNameShort.ts";
import g from "../../util/g.ts";
import type { StatOverridesByMatchup } from "./getPlayers.ts";
import { hashPlayoffSeries } from "./hashPlayoffSeries.ts";
import { processAwards } from "./processAwards.ts";
import { awardCandidateStats } from "./awardFilters.ts";

type PersistedAward = Awards["awards"][number];

// Store statOverrides first before ignoring repeated ones, so semifinals MVP statOverrides get saved for both awards
const withSeriesOverrides = (
	statOverridesByMatchup: StatOverridesByMatchup | undefined,
	persistedAward: PersistedAward,
) => {
	const group = persistedAward.group;
	if (
		group?.type !== "playoffSeries" ||
		persistedAward.numTeams !== undefined
	) {
		return statOverridesByMatchup;
	}

	const overrides: StatOverridesByMatchup[string] = {};
	for (const p of persistedAward.winner) {
		if (p.pid !== undefined && p.statOverrides) {
			overrides[p.pid] = { tid: p.tid, ...p.statOverrides };
		}
	}
	return { ...statOverridesByMatchup, [hashPlayoffSeries(group)]: overrides };
};

const toAwardSetting = (persistedAward: PersistedAward) => {
	const group = persistedAward.group;
	const award: GameAttributesLeague["awards"][number] & {
		winner?: PersistedAward["winner"];
	} = {
		...persistedAward,
		group:
			group === undefined || group.type === "playoffSeries"
				? undefined
				: group.type,
	};
	delete award.winner;
	return award;
};

const persistedAwardsToAwardSetting = (persistedAwards: Awards) => {
	let statOverridesByMatchup: StatOverridesByMatchup | undefined;
	const awards: GameAttributesLeague["awards"] = [];
	const seenShortNames = new Set<string>();

	for (const persistedAward of persistedAwards.awards) {
		statOverridesByMatchup = withSeriesOverrides(
			statOverridesByMatchup,
			persistedAward,
		);

		// Skip multiple repeated conf/div awards - this assumes shortName is unique
		if (!seenShortNames.has(persistedAward.shortName)) {
			seenShortNames.add(persistedAward.shortName);
			awards.push(toAwardSetting(persistedAward));
		}
	}

	return { awards, statOverridesByMatchup };
};

const getAwards = async (season: number) => {
	const persistedAwards = await idb.merged.awards.get(season);

	let awards;
	let statOverridesByMatchup;
	if (persistedAwards) {
		const output = persistedAwardsToAwardSetting(persistedAwards);
		awards = output.awards;
		statOverridesByMatchup = output.statOverridesByMatchup;
	} else {
		// Either the current season, or some past season where no awards are in database so might as well show current awards
		awards = g.get("awards");
	}

	return {
		awards,
		statOverridesByMatchup,
	};
};

type CandidatePlayer = Awaited<
	ReturnType<typeof processAwards>
>["players"][number];

type AugmentedWinner =
	| AwardInfoIndividual["winner"]
	| (AwardInfoTeam["winner"][number][number] & {
			opoyOverride?: undefined;
	  })[];

type CandidateStats = {
	score: number | undefined;
} & CandidatePlayer["currentStats"]["regularSeason"];

const toCandidatePlayer = (
	p2: AugmentedWinner[number],
	playersByPid: Record<number, CandidatePlayer>,
	award: Award,
) => {
	if (p2 === undefined || p2.pid === undefined) {
		return;
	}

	const p = playersByPid[p2.pid]!;
	return {
		...p,
		currentStats: {
			...p.currentStats[award.statRange ?? "regularSeason"],
			score: p.scores[award.shortName],
		} as CandidateStats,
		opoyOverride: p2.opoyOverride,
		statOverrides: p2.statOverrides,
	};
};

const augmentPlayers = (
	playersByPid: Record<number, CandidatePlayer>,
	award: Award,
	winner: AugmentedWinner,
) =>
	addFirstNameShort(
		winner
			.map((p2) => toCandidatePlayer(p2, playersByPid, award))
			.filter((p) => p !== undefined),
	);

type Output = (
	| (AwardInfoIndividual & { rank?: undefined })
	| (AwardInfoTeam & { rank: number })
) & {
	players: ReturnType<typeof augmentPlayers>;
	stats: string[];
};

type CandidateContext = {
	playersByPid: Record<number, CandidatePlayer>;
	stats: string[];
};

const toTeamCandidates = (
	award: AwardInfoTeam,
	{ playersByPid, stats }: CandidateContext,
): Output[] =>
	award.winner.map((winner, i): Output => {
		return {
			...award,
			rank: i + 1,
			players: augmentPlayers(playersByPid, award, winner),
			stats,
		};
	});

const toIndividualCandidate = (
	award: AwardInfoIndividual,
	{ playersByPid, stats }: CandidateContext,
): Output => ({
	...award,
	numTeams: undefined,
	rank: undefined,
	players: augmentPlayers(playersByPid, award, award.winner),
	stats,
});

const toCandidates = (
	award: Award,
	playersByPid: Record<number, CandidatePlayer>,
): Output | Output[] => {
	const showStats = awardCandidateStats[award.showStats];
	if (!showStats) {
		throw new Error("Invalid showStats");
	}

	const context = { playersByPid, stats: [...showStats, "score"] };
	if (award.numTeams !== undefined) {
		return toTeamCandidates(award, context);
	}
	return toIndividualCandidate(award, context);
};

const processCandidateAwards = async (
	season: number,
	awardsOverride?: GameAttributesLeague["awards"],
) => {
	const { awards, statOverridesByMatchup } = awardsOverride
		? { awards: awardsOverride, statOverridesByMatchup: undefined }
		: await getAwards(season);

	return processAwards({
		awards,
		extraStatRanges: [],
		extraStats: [],
		numPlayersPerIndividualAward: 10,
		season,
		statOverridesByMatchup,
	});
};

export const getAwardCandidates = async (
	season: number,
	awardsOverride?: GameAttributesLeague["awards"],
) => {
	const { errorMessages, players, realizedAwards } =
		await processCandidateAwards(season, awardsOverride);

	const playersByPid = groupByUnique(players, "pid");

	const awardCandidates: Output[][] = realizedAwards.map((group) =>
		group.flatMap((award) => toCandidates(award, playersByPid)),
	);

	return { awardCandidates, errorMessages };
};
