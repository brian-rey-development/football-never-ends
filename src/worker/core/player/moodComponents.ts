import { clamp } from "@fne/kernel";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import { facilitiesEffectMood } from "../../../common/budgetLevels.ts";
import type {
	MoodComponents,
	MoodTrait,
	Player,
} from "../../../common/types/player.ts";
import type { Team, TeamSeason } from "../../../common/types/team.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import { getNegotiationPids } from "../contractNegotiation/negotiationPids.ts";
import { getNumPlayersTradedAwayNormalized } from "./getNumPlayersTradedAwayNormalized.ts";
import { defaultGameAttributes } from "../../../common/defaultGameAttributes.ts";
import { getContractExp } from "../../../common/contracts.ts";
import { getContractSummaryOrThrow } from "../contract/index.ts";
import getLevelLastThree from "../finances/getLevelLastThree.ts";

// A player whose rookie contract just expired, while his team can re-sign him. That's during the re-signing phase, or before then for a player still on his team, which includes when AI teams re-sign players in newPhaseResignPlayers before the phase is updated.
const isResigningAfterRookieContract = (p: Player) => {
	const season = g.get("season");
	const phase = g.get("phase");
	if (
		phase <= PHASE.PLAYOFFS ||
		phase > PHASE.RESIGN_PLAYERS ||
		(phase !== PHASE.RESIGN_PLAYERS && p.tid < 0) ||
		p.draft.year >= season
	) {
		return false;
	}

	const lastContract = p.contracts.at(-1);
	return (
		lastContract?.type === "rookie" &&
		!lastContract.endedEarly &&
		getContractExp(lastContract) === season
	);
};

const RECORD_KEYS = ["won", "lost", "tied", "otl"] as const;

type ProjectedRecord = Pick<TeamSeason, (typeof RECORD_KEYS)[number]>;

const addCustomMoodItems = (
	components: MoodComponents,
	p: Player,
	tid: number,
) => {
	const items = (p.customMoodItems ?? [])
		.filter((row) => row.tid === undefined || row.tid === tid)
		.map(({ amount, text }) => ({ amount, text }));
	if (items.length > 0) {
		components.custom = items;
	}
};

// MARKET SIZE: -2 to 2, based on population rank
const marketSizeComponent = (numTeams: number, popRank: number) => {
	const marketSize0to1 = (numTeams - popRank) / (numTeams - 1);
	return -2 + marketSize0to1 * 4;
};

const totalGames = (record: ProjectedRecord) =>
	record.won + record.lost + record.tied + record.otl;

const fractionOf = (count: number, total: number) =>
	total > 0 ? count / total : 0;

const getPreviousRecord = (
	previousSeason: TeamSeason | undefined,
): ProjectedRecord => ({
	won: previousSeason ? previousSeason.won : 0,
	lost: previousSeason ? previousSeason.lost : 0,
	tied: previousSeason ? previousSeason.tied : 1,
	otl: previousSeason ? previousSeason.otl : 0,
});

// If season ongoing, project record based on last year
const projectRecordFromLastYear = (
	projectedRecord: ProjectedRecord,
	previousSeason: TeamSeason | undefined,
) => {
	const previousRecord = getPreviousRecord(previousSeason);
	const currentGames = totalGames(projectedRecord);
	const previousGames = totalGames(previousRecord);
	const fractionComplete = currentGames / g.get("numGames");
	const remainingGames = clamp(g.get("numGames") - currentGames, 0, Infinity);

	for (const key of RECORD_KEYS) {
		const current = fractionOf(projectedRecord[key], currentGames);
		const previous = fractionOf(previousRecord[key], previousGames);
		projectedRecord[key] +=
			(current * fractionComplete + previous * (1 - fractionComplete)) *
			remainingGames;
	}
};

type TeamContext = {
	teamSeasons: TeamSeason[];
	season: number;
	phase: number;
};

type SeasonContext = TeamContext & { currentTeamSeason: TeamSeason };

// If season ongoing, project record and playoff success based on last year
const projectRecordAndTitle = (
	projectedRecord: ProjectedRecord,
	ctx: SeasonContext,
) => {
	if (ctx.phase >= PHASE.PLAYOFFS) {
		return (
			ctx.currentTeamSeason.playoffRoundsWon >=
			g.get("numGamesPlayoffSeries", "current").length
		);
	}

	const lastSeason = ctx.season - 1;
	const previousSeason = ctx.teamSeasons.find((ts) => ts.season === lastSeason);
	projectRecordFromLastYear(projectedRecord, previousSeason);
	return (
		previousSeason !== undefined &&
		previousSeason.playoffRoundsWon >=
			g.get("numGamesPlayoffSeries", lastSeason).length
	);
};

// If a custom league file starts after the regular season, don't assume all teams have 0 winning percentage
const startsAfterSeason = (record: ProjectedRecord) =>
	g.get("phase") >= PHASE.PLAYOFFS &&
	RECORD_KEYS.every((key) => record[key] === 0);

// TEAM PERFORMANCE: -2 means no playoffs and 25% winning percentage. +2 means championship and 60% winning percentage, or 75% winning percentage
const teamPerformanceComponent = (ctx: SeasonContext) => {
	const { won, lost, tied, otl } = ctx.currentTeamSeason;
	const projectedRecord = { won, lost, tied, otl };
	if (startsAfterSeason(projectedRecord)) {
		return undefined;
	}

	const wonTitle = projectRecordAndTitle(projectedRecord, ctx);
	let winp = helpers.calcWinp(projectedRecord);
	if (wonTitle) {
		// If won title, equivalent to extra 15%, so 60% winp and title maxes it out
		winp += 0.15;
	}

	// 25% to 75% -> -2 to 2
	const teamPerformance = -2 + ((winp - 0.25) * 4) / 0.5;

	// Set upper bound, in case went over due to playoff bonus
	return clamp(teamPerformance, -Infinity, 2);
};

const loyaltyComponent = async (p: Player, tid: number, phase: number) => {
	const numSeasonsWithTeam = p.stats.filter((row) => row.tid === tid).length;
	let loyalty = numSeasonsWithTeam / 8;

	let wantsToReSign = p.tid === tid;
	if (
		!wantsToReSign &&
		p.tid === PLAYER.FREE_AGENT &&
		phase === PHASE.RESIGN_PLAYERS
	) {
		// Is this a free agent that a user team can re-sign? If so, apply bonus only for that team.
		const negotiationPids = await getNegotiationPids(tid);
		wantsToReSign = negotiationPids.has(p.pid);
	}

	if (wantsToReSign) {
		loyalty += 5;
	}
	return loyalty;
};

const tradesComponent = (
	p: Player,
	tid: number,
	teamSeasons: TeamSeason[],
	season: number,
) => {
	let numPlayersTradedAwayNormalized;
	if (p.tid === PLAYER.FREE_AGENT) {
		numPlayersTradedAwayNormalized = p.numPlayersTradedAwayNormalized?.[tid];
	}
	if (numPlayersTradedAwayNormalized === undefined) {
		numPlayersTradedAwayNormalized = getNumPlayersTradedAwayNormalized(
			teamSeasons,
			season,
		);
	}

	return clamp(-(numPlayersTradedAwayNormalized - 5) / 4, -Infinity, 0);
};

const relativesComponent = async (p: Player, tid: number) => {
	if (p.relatives.length === 0) {
		return undefined;
	}
	const relativePids = new Set(p.relatives.map((relative) => relative.pid));
	const players = await idb.cache.players.indexGetAll("playersByTid", tid);
	const teamPids = new Set(players.map((p) => p.pid));
	const relativesOnTeam = teamPids.intersection(relativePids);
	return 2 * relativesOnTeam.size;
};

// Higher difficulty should result in lower mood, but we don't want to swap signs because that'd make for weird output (like complaining about team success when you won the title... but it's okay to just have it at 0 and say nothing)
const scaleComponentsDown = (components: MoodComponents, amount: number) => {
	const factor = amount > 0 ? 1 + amount : 1 - amount;
	for (const key of helpers.keys(components)) {
		if (key === "custom") {
			continue;
		}

		if (amount > 0 === components[key] > 0) {
			components[key] /= factor;
		} else {
			components[key] *= factor;
		}
	}
};

const applyDifficulty = (components: MoodComponents, tid: number) => {
	const difficulty = g.get("spectator")
		? defaultGameAttributes.difficulty
		: g.get("difficulty");
	if (g.get("userTids").includes(tid) && !g.get("spectator")) {
		if (difficulty !== 0) {
			scaleComponentsDown(components, difficulty);
		}
	} else {
		// At default difficulty, make players more likely to refuse. Decrease this, and players will be more likely to enter free agency
		const amount = 0.5 - clamp(difficulty / 2, -0.25, 0.25);
		scaleComponentsDown(components, amount);
	}
};

// Bound all components - they don't all have the same bounds!
const boundComponents = (components: MoodComponents) => {
	components.marketSize = clamp(components.marketSize, -2, 2);
	components.facilities = clamp(components.facilities, -2, 2);
	components.teamPerformance = clamp(components.teamPerformance, -Infinity, 2);
	components.hype = clamp(components.hype, -2, 2);
	components.loyalty = clamp(components.loyalty, 0, Infinity);
	components.trades = clamp(components.trades, -Infinity, 0);
	components.playingTime = clamp(components.playingTime, -Infinity, 2);
	components.rookieContract = clamp(components.rookieContract, 0, Infinity);
};

type ScaledComponent = Exclude<keyof MoodComponents, "custom">;

const TRAIT_MULTIPLIERS: {
	trait: MoodTrait;
	multipliers: [ScaledComponent, number][];
}[] = [
	{
		trait: "F",
		multipliers: [
			["marketSize", 2.5],
			["hype", 2.5],
			["playingTime", 2.5],
		],
	},
	{
		trait: "L",
		multipliers: [
			["marketSize", 0.5],
			["loyalty", 2.5],
			["trades", 2.5],
		],
	},
	{
		trait: "$",
		multipliers: [
			["facilities", 1.5],
			["marketSize", 0.5],
			["teamPerformance", 0.5],
		],
	},
	{
		trait: "W",
		multipliers: [
			["marketSize", 0.5],
			["playingTime", 0.5],
			["teamPerformance", 2.5],
		],
	},
];

const applyTraits = (components: MoodComponents, p: Player) => {
	if (!g.get("playerMoodTraits")) {
		return;
	}
	for (const { trait, multipliers } of TRAIT_MULTIPLIERS) {
		if (p.moodTraits.includes(trait)) {
			for (const [key, multiplier] of multipliers) {
				components[key] *= multiplier;
			}
		}
	}
};

const applyTeamSeasonComponents = (
	components: MoodComponents,
	ctx: SeasonContext,
) => {
	const teamPerformance = teamPerformanceComponent(ctx);
	if (teamPerformance !== undefined) {
		components.teamPerformance = teamPerformance;
	}

	components.hype = -2 + 4 * ctx.currentTeamSeason.hype;
};

const finishComponents = (
	components: MoodComponents,
	p: Player,
	tid: number,
) => {
	applyDifficulty(components, tid);
	boundComponents(components);
	applyTraits(components, p);
	return components;
};

const loadTeamContext = async (tid: number) => {
	const season = g.get("season");
	const phase = g.get("phase");
	const teamSeasons = await idb.cache.teamSeasons.indexGetAll(
		"teamSeasonsByTidSeason",
		[
			[tid, season - 2],
			[tid, season],
		],
	);
	const currentTeamSeason = teamSeasons.findLast((ts) => ts.season === season);

	const teams = helpers.addPopRank(await idb.cache.teams.getAll());
	const t = teams.find((t) => t.tid === tid);
	if (!t) {
		throw new Error(`tid ${tid} not found`);
	}

	return { teamSeasons, currentTeamSeason, teams, t, season, phase };
};

type LoadedTeamContext = Awaited<ReturnType<typeof loadTeamContext>>;

const emptyMoodComponents = (): MoodComponents => ({
	marketSize: 0,
	facilities: 0,
	teamPerformance: 0,
	hype: 0,
	loyalty: 0,
	trades: 0,
	playingTime: 0,
	rookieContract: 0,
	difficulty: 0,
	relatives: 0,
});

const hasRookieContractMood = (p: Player) =>
	isResigningAfterRookieContract(p) ||
	getContractSummaryOrThrow(p).rookie ||
	p.tid === PLAYER.UNDRAFTED;

// FACILITIES: -2 to 2, based on facilities level
const facilitiesComponent = async (t: Team, teamSeasons: TeamSeason[]) =>
	facilitiesEffectMood(
		await getLevelLastThree("facilities", { t, teamSeasons }),
	);

const applyPlayerComponents = async (
	components: MoodComponents,
	p: Player,
	tid: number,
	ctx: TeamContext,
) => {
	components.loyalty = await loyaltyComponent(p, tid, ctx.phase);
	components.trades = tradesComponent(p, tid, ctx.teamSeasons, ctx.season);

	if (hasRookieContractMood(p)) {
		components.rookieContract = 8;
	}

	const relatives = await relativesComponent(p, tid);
	if (relatives !== undefined) {
		components.relatives = relatives;
	}
};

const applyTeamComponents = async (
	components: MoodComponents,
	ctx: LoadedTeamContext,
) => {
	const { teams, t, teamSeasons, currentTeamSeason } = ctx;
	components.marketSize = marketSizeComponent(teams.length, t.popRank);
	components.facilities = await facilitiesComponent(t, teamSeasons);
	if (currentTeamSeason) {
		applyTeamSeasonComponents(components, { ...ctx, currentTeamSeason });
	}
};

// Make components -2 to 2, then scale with traits to -5 to 5
const moodComponents = async (
	p: Player,
	tid: number,
): Promise<MoodComponents> => {
	const ctx = await loadTeamContext(tid);
	const components = emptyMoodComponents();
	addCustomMoodItems(components, p, tid);
	await applyTeamComponents(components, ctx);
	await applyPlayerComponents(components, p, tid, ctx);

	return finishComponents(components, p, tid);
};

export default moodComponents;
