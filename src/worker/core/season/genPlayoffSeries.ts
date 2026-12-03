import g from "../../util/g.ts";
import type { TeamFiltered } from "../../../common/types/team.ts";
import type {
	PlayoffSeries,
	PlayoffSeriesTeam,
	PlayInTournament,
	ByConf,
} from "../../../common/types/playoffs.ts";
import genPlayoffSeeds from "./genPlayoffSeeds.ts";
import { getPlayoffsByConf } from "./getPlayoffsByConf.ts";
import validatePlayoffSettings from "./validatePlayoffSettings.ts";
import { range } from "../../../common/utils.ts";
import { getNumPlayoffByes } from "./getNumPlayoffByes.ts";
import {
	ORDER_TEAMS_SEASON_ATTRS,
	ORDER_TEAMS_STATS,
	orderTeams,
} from "../../util/orderTeams.ts";
import { getFormattedAll } from "../team/getFormatted.ts";

type MyTeam = TeamFiltered<
	["tid"],
	typeof ORDER_TEAMS_SEASON_ATTRS,
	typeof ORDER_TEAMS_STATS,
	number
>;

// The playoff settings don't work for the teams. Settings are validated when they change, but this can still happen, like if teams are removed later, or for hypothetical playoffs (see getFirstRoundSlotProbs). This is not logged here, it's up to the caller to handle it, like by showing the message to the user.
export class InvalidPlayoffSettingsError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "InvalidPlayoffSettingsError";
	}
}

type MinimalTeam = TeamFiltered<["tid"], ["cid", "winp"], undefined, number>;

const genTeam = (t: MinimalTeam, seed: number): PlayoffSeriesTeam => {
	return {
		tid: t.tid,
		cid: t.seasonAttrs.cid,
		seed,
		won: 0,
	};
};

const genRound = (
	teams: MinimalTeam[],
	seeds: ReturnType<typeof genPlayoffSeeds>,
) =>
	seeds.map(([home, away]) => ({
		home: genTeam(teams[home]!, home + 1),
		away: away !== undefined ? genTeam(teams[away]!, away + 1) : undefined,
	}));

const genPlayIn = (
	teams: MinimalTeam[],
	numPlayoffTeams: number,
): PlayInTournament => {
	// Find the 2 last teams in the playoffs, and the 2 first teams out
	const [a, b, c, d] = teams.slice(numPlayoffTeams - 2, numPlayoffTeams + 2);
	if (!a || !b || !c || !d) {
		throw new InvalidPlayoffSettingsError(
			"Not enough teams found for play-in tournament",
		);
	}

	const n = numPlayoffTeams;
	return [
		{ home: genTeam(a, n - 1), away: genTeam(b, n) },
		{ home: genTeam(c, n + 1), away: genTeam(d, n + 2) },
	];
};

// In a byConf playoff, this should be called once for each conference
export const makeMatchups = (
	teams: MinimalTeam[],
	numPlayoffTeams: number,
	numPlayoffByes: number,
) => {
	const seeds = genPlayoffSeeds(numPlayoffTeams, numPlayoffByes);
	const round = genRound(teams, seeds);
	const playIn = g.get("playIn")
		? genPlayIn(teams, numPlayoffTeams)
		: undefined;
	return { round, playIn };
};

const matchupTids = (round: PlayoffRound) =>
	round.flatMap((matchup) =>
		matchup.away !== undefined
			? [matchup.home.tid, matchup.away.tid]
			: [matchup.home.tid],
	);

export const getTidPlayIns = (playIns: PlayInTournament[]) =>
	playIns.flatMap((playIn) => matchupTids(playIn));

const getTidPlayoffs = (series: PlayoffSeries["series"]) =>
	matchupTids(series[0]!);

type ValidateInputs = Pick<
	Parameters<typeof validatePlayoffSettings>[0],
	"numRounds" | "numPlayoffByes" | "byConf"
> & { numTeams: number };

const myValidatePlayoffSettings = ({ numTeams, ...rest }: ValidateInputs) => {
	try {
		validatePlayoffSettings({
			...rest,
			numActiveTeams: numTeams,
			playIn: g.get("playIn"),
		});
	} catch (error) {
		// We need to stop executing because otherwise it will somehow have some other error due to invalid settings
		throw new InvalidPlayoffSettingsError(error.message);
	}
};

type PlayoffRound = PlayoffSeries["series"][number];

type OrderTeamsOptions = {
	divisionRanks: Map<number, number> | undefined;
	season: number;
	skipTiebreakers: boolean | undefined;
};

type ByConfContext = {
	teams: MyTeam[];
	confs: { cid: number }[];
	teamsByCid: Map<number, MyTeam[]>;
	numPlayoffTeams: number;
	numPlayoffByes: number;
	numPlayoffAndPlayInTeams: number;
	byConf: number;
	orderTeamsOptions: OrderTeamsOptions;
};

type BracketAttempt = {
	byConf: ByConf;
	round: PlayoffRound;
	playIns: PlayInTournament[];
};

type BracketInputs = {
	numRounds: number;
	numTeams: number;
	season: number;
	teams: MyTeam[];
	orderTeamsOptions: OrderTeamsOptions;
};

type ByConfInputs = BracketInputs & {
	byConf: number;
	confs: { cid: number }[];
};

const makeConfMatchups = async (ctx: ByConfContext, confTeams: MyTeam[]) =>
	makeMatchups(
		await orderTeams(confTeams, ctx.teams, ctx.orderTeamsOptions),
		ctx.numPlayoffTeams / ctx.byConf,
		ctx.numPlayoffByes / ctx.byConf,
	);

// This sort determines conference champ. Sort inside makeMatchups call will determine home court advantage
const getConfChampion = async (ctx: ByConfContext, teamsConf: MyTeam[]) => {
	const sorted = await orderTeams(teamsConf, ctx.teams, ctx.orderTeamsOptions);
	return sorted[0]!;
};

// Special case - we have just enough teams, meaning every team in the playoffs is a 1 seed from their conference (like 2 conferences with 1 round, or 4 conferences and 2 rounds, or 8 and 3, etc.)
const genConferenceChampionsRound = async (
	ctx: ByConfContext,
): Promise<BracketAttempt> => {
	const round: PlayoffRound = [];
	let teamsMatchup: MyTeam[] = [];
	for (const conf of ctx.confs) {
		const teamsConf = ctx.teamsByCid.get(conf.cid);
		if (!teamsConf || teamsConf.length < 1) {
			// Not enough teams in conference for playoff bracket
			return { byConf: false, round, playIns: [] };
		}

		teamsMatchup.push(await getConfChampion(ctx, teamsConf));
		if (teamsMatchup.length === 2) {
			round.push(...(await makeConfMatchups(ctx, teamsMatchup)).round);
			teamsMatchup = [];
		}
	}
	return { byConf: ctx.byConf, round, playIns: [] };
};

const genConferenceRounds = async (
	ctx: ByConfContext,
): Promise<BracketAttempt> => {
	const round: PlayoffRound = [];
	const playIns: PlayInTournament[] = [];
	const minTeams = ctx.numPlayoffAndPlayInTeams / ctx.byConf;
	for (const conf of ctx.confs) {
		const teamsConf = ctx.teamsByCid.get(conf.cid);
		if (!teamsConf || teamsConf.length < minTeams) {
			// Not enough teams in conference for playoff bracket
			return { byConf: false, round, playIns: [] };
		}

		const confMatchups = await makeConfMatchups(ctx, teamsConf);
		round.push(...confMatchups.round);
		playIns.push(...(confMatchups.playIn ? [confMatchups.playIn] : []));
	}
	return { byConf: ctx.byConf, round, playIns };
};

// We need enough playoff teams to have at least one per conference
const getValidatedByes = (inputs: BracketInputs, byConf: ByConf) => {
	const numPlayoffByes = getNumPlayoffByes({
		numPlayoffByes: g.get("numPlayoffByes", inputs.season),
		byConf,
	});
	const { numRounds, numTeams } = inputs;
	myValidatePlayoffSettings({ numRounds, numPlayoffByes, numTeams, byConf });
	return numPlayoffByes;
};

const makeByConfContext = (inputs: ByConfInputs): ByConfContext => {
	const { byConf, teams } = inputs;
	const numPlayoffByes = getValidatedByes(inputs, byConf);
	const numPlayoffTeams = 2 ** inputs.numRounds - numPlayoffByes;
	return {
		teams,
		confs: inputs.confs,
		teamsByCid: Map.groupBy(teams, (t) => t.seasonAttrs.cid),
		numPlayoffTeams,
		numPlayoffByes,
		numPlayoffAndPlayInTeams: numPlayoffTeams + (g.get("playIn") ? 2 : 0),
		byConf,
		orderTeamsOptions: inputs.orderTeamsOptions,
	};
};

const genByConfRound = (
	inputs: ByConfInputs,
): BracketAttempt | Promise<BracketAttempt> => {
	const context = makeByConfContext(inputs);
	const numRoundsNeeded = Math.log2(inputs.byConf);

	if (inputs.numRounds === numRoundsNeeded) {
		return genConferenceChampionsRound(context);
	}
	if (inputs.numRounds > numRoundsNeeded) {
		return genConferenceRounds(context);
	}
	return { byConf: false, round: [], playIns: [] };
};

const genSingleBracketRound = async (inputs: BracketInputs) => {
	const { teams } = inputs;
	const numPlayoffByes = getValidatedByes(inputs, false);
	const numPlayoffTeams = 2 ** inputs.numRounds - numPlayoffByes;
	const ordered = await orderTeams(teams, teams, inputs.orderTeamsOptions);
	return makeMatchups(ordered, numPlayoffTeams, numPlayoffByes);
};

// Players in a play-in tournament are not in the first round yet
const markPendingPlayIn = (round: PlayoffRound, tidPlayIn: number[]) => {
	for (const matchup of round) {
		for (const type of ["home", "away"] as const) {
			const t = matchup[type];
			if (t && tidPlayIn.includes(t.tid)) {
				t.pendingPlayIn = true;
			}
		}
	}
};

type GenPlayoffSeriesOptions = {
	// Pass this to skip looking it up, for when this is called many times
	byConf?: ByConf;

	// See orderTeams
	divisionRanks?: Map<number, number>;

	// Use the playoff settings from this season. Teams are whatever is in `teams`, so they need to be the teams for this season too.
	season?: number;

	skipTiebreakers?: boolean;
};

type GenPlayoffSeriesResult = {
	byConf: ByConf;
	playIns?: PlayoffSeries["playIns"];
	series: PlayoffSeries["series"];
	tidPlayIn: number[];
	tidPlayoffs: number[];
};

const seriesWithFirstRound = (numRounds: number, round: PlayoffRound) => {
	const series: PlayoffSeries["series"] = range(numRounds).map(() => []);
	series[0]!.push(...round);
	return series;
};

type FirstRoundInputs = BracketInputs & { byConfOverride: ByConf | undefined };

const genByConfBracket = async (
	inputs: FirstRoundInputs,
	playoffsByConf: number,
) => {
	const confs = g.get("confs", inputs.season);
	const attempt = await genByConfRound({
		...inputs,
		byConf: playoffsByConf,
		confs,
	});
	if (attempt.byConf === false) {
		return undefined;
	}
	return {
		playoffsByConf: attempt.byConf,
		series: seriesWithFirstRound(inputs.numRounds, attempt.round),
		playIns: attempt.playIns,
	};
};

const genFirstRound = async (inputs: FirstRoundInputs) => {
	const byConf =
		inputs.byConfOverride ?? (await getPlayoffsByConf(inputs.season));
	const byConfBracket =
		byConf !== false ? await genByConfBracket(inputs, byConf) : undefined;
	if (byConfBracket) {
		return byConfBracket;
	}

	// Not enough teams for a bracket split by conference, so fall back to one bracket
	const { round, playIn } = await genSingleBracketRound(inputs);
	return {
		playoffsByConf: false as const,
		series: seriesWithFirstRound(inputs.numRounds, round),
		playIns: playIn ? [playIn] : [],
	};
};

const toFirstRoundInputs = (
	teams: MyTeam[],
	options: GenPlayoffSeriesOptions,
	season: number,
	numRounds: number,
): FirstRoundInputs => ({
	byConfOverride: options.byConf,
	numRounds,
	numTeams: teams.length,
	season,
	teams,
	orderTeamsOptions: {
		divisionRanks: options.divisionRanks,
		season,
		skipTiebreakers: options.skipTiebreakers,
	},
});

const toPlayoffSeriesResult = ({
	playoffsByConf,
	series,
	playIns,
}: Awaited<ReturnType<typeof genFirstRound>>): GenPlayoffSeriesResult => {
	const tidPlayIn = getTidPlayIns(playIns);
	const tidPlayoffs = getTidPlayoffs(series).filter(
		(tid) => !tidPlayIn.includes(tid),
	);

	markPendingPlayIn(series[0]!, tidPlayIn);

	return {
		byConf: playoffsByConf,
		...(playIns.length > 0 ? { playIns } : {}),
		series,
		tidPlayIn,
		tidPlayoffs,
	};
};

export const genPlayoffSeriesFromTeams = async (
	teams: MyTeam[],
	options: GenPlayoffSeriesOptions = {},
): Promise<GenPlayoffSeriesResult> => {
	const season = options.season ?? g.get("season");
	const numRounds = g.get("numGamesPlayoffSeries", season).length;

	if (numRounds === 0) {
		return { byConf: false, series: [], tidPlayIn: [], tidPlayoffs: [] };
	}

	const inputs = toFirstRoundInputs(teams, options, season, numRounds);
	return toPlayoffSeriesResult(await genFirstRound(inputs));
};

const genPlayoffSeries = async () => {
	const teams = await getFormattedAll({
		attrs: ["tid"],
		seasonAttrs: ORDER_TEAMS_SEASON_ATTRS,
		stats: ORDER_TEAMS_STATS,
		season: g.get("season"),
		showNoStats: true,
	});

	return genPlayoffSeriesFromTeams(teams);
};

export default genPlayoffSeries;
