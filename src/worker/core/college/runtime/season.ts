import { CollegeStream, deriveSeed } from "@fne/kernel";
import type { CollegeTeam } from "@fne/college";
import type { Player } from "../../../../common/types/player.ts";
import type { PlayerGameSim, TeamGameSim } from "@fne/football/sim";
import { forEachCollegePlayer, readAllRecords, readRecord } from "../io/db.ts";
import {
	type RosterPlayer,
	toRosterPlayer,
	COLLEGE_VIEW,
	positionMeans,
	type RatingMeans,
	BASE_PASS_LEAN,
	FAMILIES,
	type GameResult,
	advanceInjuries,
	availableThisWeek,
	drawInjury,
	type SeasonInjury,
	weekDepth,
	postseasonGames,
	SEASON_WEEKS,
	withSeededStream,
	buildSchedule,
	REGULAR_WEEKS,
	type ScheduledGame,
	type SeasonProgress,
	type SeasonSim,
	type WeekResult,
	foldWeek,
	playedGames,
	type PlanPosition,
	type SeasonInput as CollegeSeasonInput,
} from "@fne/college";
import { buildEngineTeam, fieldEngineTeam } from "../ports/engineTeam.ts";
import { defaultInjuries } from "../../../util/defaultInjuries.ts";
import { playGame } from "../ports/game.ts";
import { exclusiveRun } from "./runs.ts";
import { leagueCollegeSeed } from "../io/seed.ts";
export type SeasonInput = CollegeSeasonInput<Player>;

export type SeasonOptions = {
	order?: "forward" | "reverse";
	// The last week to play, which is the national championship unless a caller wants the regular season only
	through?: number;
};

type SeasonProgram = {
	team: CollegeTeam;
	rows: Map<number, Player>;
	roster: RosterPlayer[];
	// The injured players the engine team was built without
	builtWithout?: string;
	// The freshmen in their redshirt year, who play only when the program runs short of healthy players
	held: ReadonlySet<number>;
	engine?: TeamGameSim;
	// Every player of the program as the engine sees him, built once
	squad?: PlayerGameSim[];
};

export type SeasonState = SeasonProgress & {
	input: SeasonInput;
	means: Record<PlanPosition, RatingMeans>;
	programs: Map<number, SeasonProgram>;
};

type State = SeasonState;

const isRedshirting = (p: Player, season: number) =>
	p.collegeCareer!.redshirted && p.collegeCareer!.intakeSeason === season;

const allRows = async () => {
	const rows: Player[] = [];
	await forEachCollegePlayer((batch) => {
		rows.push(...batch);
	});
	return rows;
};

const byCtid = (a: CollegeTeam, b: CollegeTeam) => a.ctid - b.ctid;

// One consistent read, behind any offseason that is still running
// For a caller that already holds the run
export const readSeasonInput = async (season: number): Promise<SeasonInput> => {
	if (!(await readRecord("collegeRosters", season))) {
		throw new Error(`Season ${season} has no roster record yet`);
	}
	const teams = (await readAllRecords("collegeTeams")).sort(byCtid);
	const players = await allRows();
	return { season, leagueSeed: leagueCollegeSeed(), teams, players };
};

export const loadSeasonInput = (season: number): Promise<SeasonInput> =>
	exclusiveRun(() => readSeasonInput(season));

const programOf = (team: CollegeTeam, input: SeasonInput): SeasonProgram => {
	const mine = input.players.filter((p) => p.collegeCareer!.ctid === team.ctid);
	const redshirts = mine.filter((p) => isRedshirting(p, input.season));
	return {
		team,
		rows: new Map(mine.map((p) => [p.pid, p])),
		roster: mine.map(toRosterPlayer),
		held: new Set(redshirts.map((p) => p.pid)),
	};
};

const scheduleOf = ({ leagueSeed, season, teams }: SeasonInput) =>
	withSeededStream(
		deriveSeed(leagueSeed, season, CollegeStream.schedule),
		(rng) => buildSchedule(rng, teams),
	);

export const openSeason = (input: SeasonInput): SeasonState => ({
	input,
	means: positionMeans(input.players),
	programs: new Map(
		input.teams.map((team) => [team.ctid, programOf(team, input)]),
	),
	active: [],
	nextWeek: 1,
	sim: {
		season: input.season,
		schedule: scheduleOf(input),
		weeks: [],
		records: new Map(input.teams.map((t) => [t.ctid, { won: 0, lost: 0 }])),
		totals: new Map(),
		injuries: [],
	},
});

const schemeOf = (team: CollegeTeam) => {
	const { passLean, fourthDown } = FAMILIES[team.regime.family];
	return { passLean: BASE_PASS_LEAN + passLean, fourthDown };
};

const build = (state: State, program: SeasonProgram) => {
	const roster = program.roster;
	const engine = buildEngineTeam({
		team: program.team,
		players: [...program.rows.values()],
		depth: weekDepth(roster, [], program.held),
		season: state.input.season,
		view: COLLEGE_VIEW,
		means: state.means,
	});
	program.squad = engine.player;
	return { ...engine, scheme: schemeOf(program.team) };
};

const field = (program: SeasonProgram, out: SeasonInjury[]) => {
	const { roster, held } = program;
	const playing = new Set(
		availableThisWeek(roster, out, held).map((p) => p.pid),
	);
	const healthy = program.squad!.filter((p) => playing.has(p.id));
	fieldEngineTeam(program.engine!, healthy, weekDepth(roster, out, held));
};

// Players are built once for the season, and the lineup changes only when the program's injured players did
const engineFor = (state: State, ctid: number) => {
	const program = state.programs.get(ctid)!;
	const out = state.active.filter((injury) => program.rows.has(injury.pid));
	const key = out
		.map((injury) => injury.pid)
		.sort()
		.join();
	program.engine ??= build(state, program);
	if (key !== program.builtWithout) {
		field(program, out);
		program.builtWithout = key;
	}
	return program.engine;
};

const playOne = (state: State, game: ScheduledGame, index: number) => {
	const { leagueSeed, season } = state.input;
	return playGame(
		engineFor(state, game.home),
		engineFor(state, game.away),
		season,
		deriveSeed(leagueSeed, season, game.week, index),
		{ neutralSite: game.neutral },
	);
};

// The regular season comes from the schedule, and a postseason week from the results before it
const gamesOf = (state: State, week: number) =>
	week <= REGULAR_WEEKS
		? state.sim.schedule.filter((game) => game.week === week)
		: postseasonGames(week, state.input.teams, playedGames(state.sim.weeks));

const playGames = (state: State, games: ScheduledGame[], reverse: boolean) => {
	const order = games.map((_, index) => index);
	const results: GameResult[] = [];
	for (const index of reverse ? order.reverse() : order) {
		results[index] = playOne(state, games[index]!, index);
	}
	return results;
};

// Each injury has a seed of its own, so it does not depend on which game of the week was played first
const injuriesOf = ({ input }: State, week: number, games: GameResult[]) =>
	games
		.flatMap((game) => game.injured)
		.map((pid) =>
			withSeededStream(
				deriveSeed(
					input.leagueSeed,
					input.season,
					week,
					pid,
					CollegeStream.injury,
				),
				(rng) => drawInjury(rng, pid, defaultInjuries),
			),
		)
		.filter((injury) => injury.gamesRemaining > 0);

const weekResult = (
	state: State,
	scheduled: ScheduledGame[],
	games: GameResult[],
): WeekResult => {
	const week = state.nextWeek;
	const hurt = injuriesOf(state, week, games);
	return {
		week,
		scheduled,
		games,
		injuries: hurt.map((injury) => ({ ...injury, week })),
		active: [...advanceInjuries(state.active), ...hurt],
	};
};

// Plays the next week of the season and returns it. Synchronous and in memory.
export const playNextWeek = (
	state: SeasonState,
	options: SeasonOptions = {},
): WeekResult => {
	const scheduled = gamesOf(state, state.nextWeek);
	const games = playGames(state, scheduled, options.order === "reverse");
	const result = weekResult(state, scheduled, games);
	foldWeek(state, result);
	return result;
};

// A season that continues after weeks that were already played, for example after a reload. No week is played again.
export const resumeSeason = (
	input: SeasonInput,
	played: WeekResult[],
): SeasonState => {
	const state = openSeason(input);
	played.forEach((result) => foldWeek(state, result));
	return state;
};

// Nothing is staged, and the rows of the input are not changed
export const simulateSeason = (
	input: SeasonInput,
	options: SeasonOptions = {},
): SeasonSim => {
	const state = openSeason(input);
	while (state.nextWeek <= (options.through ?? SEASON_WEEKS)) {
		playNextWeek(state, options);
	}
	return state.sim;
};
