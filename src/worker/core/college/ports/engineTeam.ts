import {
	POSITIONS,
	type Position,
	ovr,
	playerStats,
	teamStats,
	compositeRating,
} from "@fne/football";
import {
	type PlayerGameSim,
	type TeamGameSim,
	type TeamStatLine,
	type CompositeRating,
	emptyTeamComposites,
	playerComposites,
	SEASON_STAT_KEYS,
	zeroStats,
} from "@fne/football/sim";
import playThroughInjuriesFactor from "../../../../common/playThroughInjuriesFactor.ts";
import type { PlayerRatings } from "@fne/football";
import type { CollegeTeam } from "@fne/college";
import type { Player } from "../../../../common/types/player.ts";
import { last } from "@fne/kernel";
import {
	type EngineView,
	IDENTITY_VIEW,
	type RatingMeans,
	viewRatings,
	isPlanPosition,
	PLAN_POSITIONS,
	type PlanPosition,
	type Depth,
} from "@fne/college";
// The pro loader (processTeam in game/loadTeams.ts) is asynchronous and serves four sports. This file computes the same football team shape synchronously, and engineTeam.test.ts requires the two to be equal under the identity view.

export type EngineTeamInput = {
	team: CollegeTeam;
	players: Player[];
	depth: Depth;
	season: number;
	view: EngineView;
	means: Record<PlanPosition, RatingMeans>;
};

type EnginePlayer = PlayerGameSim & { pid: number; jerseyNumber?: string };

const SKIPPED_PLAYER_STATS = new Set(["minAvailable"]);
const RETURN_POSITIONS: PlanPosition[] = ["RB", "WR", "CB", "S"];
const RETURNERS = 2;
const FULL_ENERGY = 1;

const notOpponent = (key: string) => !key.startsWith("opp");

const playerStatKeys = playerStats.raw.filter(
	(key) => !SKIPPED_PLAYER_STATS.has(key) && notOpponent(key),
);

const freshPlayerStat = () => zeroStats(playerStatKeys);

const freshTeamStat = (): TeamStatLine =>
	Object.assign(zeroStats(teamStats.raw.filter(notOpponent)), {
		pts: 0,
		ptsQtrs: [0],
	});

const freshSeasonStats = () => zeroStats(SEASON_STAT_KEYS);

const positionOvrs = (ratings: PlayerRatings) =>
	Object.fromEntries(
		POSITIONS.map((pos) => [pos, ovr(ratings, pos)]),
	) as Record<Position, number>;

const composites = (ratings: PlayerRatings, injuryFactor: number) =>
	playerComposites(
		(info) =>
			compositeRating(ratings, info.ratings, info.weights) * injuryFactor,
	);

const jerseyOf = (p: Player) =>
	p.stats.length > 0 ? p.stats.at(-1)!.jerseyNumber : p.jerseyNumber;

const seenRatings = (p: Player, { view, means }: EngineTeamInput) => {
	const ratings = last(p.ratings);
	const pos = ratings.pos;
	return view === IDENTITY_VIEW || !isPlanPosition(pos)
		? ratings
		: viewRatings(ratings, view, means[pos]);
};

const enginePlayer = (p: Player, input: EngineTeamInput): EnginePlayer => {
	const ratings = last(p.ratings);
	const seen = seenRatings(p, input);
	const injuryFactor = playThroughInjuriesFactor(p.injury.gamesRemaining);
	return {
		id: p.pid,
		pid: p.pid,
		name: `${p.firstName} ${p.lastName}`,
		age: input.season - p.born.year,
		pos: ratings.pos,
		valueNoPot: p.valueNoPot * injuryFactor,
		stat: freshPlayerStat(),
		compositeRating: composites(seen, injuryFactor),
		skills: ratings.skills,
		injury: { ...p.injury, playingThrough: false },
		injured: p.injury.gamesRemaining > 0,
		jerseyNumber: jerseyOf(p),
		ptModifier: 1,
		ovrs: seen === ratings ? ratings.ovrs : positionOvrs(seen),
		energy: FULL_ENERGY,
		seasonStats: freshSeasonStats(),
	} as EnginePlayer;
};

const bestReturners = (players: EnginePlayer[], pos: "KR" | "PR") =>
	players
		.filter((p) => !p.injured && RETURN_POSITIONS.some((at) => at === p.pos))
		.sort((a, b) => b.ovrs[pos] - a.ovrs[pos] || a.id - b.id)
		.slice(0, RETURNERS);

// The engine walks a position's list until it has enough healthy players, as the pro depth chart lets it, so every list ends with the rest of the team in the order they play that position
const withRest = (
	listed: EnginePlayer[],
	players: EnginePlayer[],
	pos: Position,
) => {
	const taken = new Set(listed);
	const rest = players
		.filter((p) => !taken.has(p))
		.sort((a, b) => b.ovrs[pos] - a.ovrs[pos] || a.id - b.id);
	return [...listed, ...rest];
};

const engineDepth = (depth: Depth, players: EnginePlayer[]) => {
	const byPid = new Map(players.map((p) => [p.id, p]));
	const listed: [Position, EnginePlayer[]][] = [
		...PLAN_POSITIONS.map((pos): [Position, EnginePlayer[]] => [
			pos,
			depth[pos].map((pid) => byPid.get(pid)!),
		]),
		["KR", bestReturners(players, "KR")],
		["PR", bestReturners(players, "PR")],
	];
	const lists: Partial<TeamGameSim["depth"]> = {};
	for (const [pos, list] of listed) {
		lists[pos] = withRest(list, players, pos);
	}
	return lists as TeamGameSim["depth"];
};

type Built = {
	compositeRating: Record<CompositeRating, number>;
	injured: boolean;
};

// A game scales composites in place for home advantage and marks who was hurt, so what a player was built with is kept aside
const built = new WeakMap<PlayerGameSim, Built>();

const remember = (p: EnginePlayer) => {
	built.set(p, {
		compositeRating: { ...p.compositeRating },
		injured: p.injured,
	});
	return p;
};

export const buildEngineTeam = (input: EngineTeamInput): TeamGameSim => {
	const players = input.players.map((p) => remember(enginePlayer(p, input)));
	return {
		id: input.team.ctid,
		pace: 0,
		stat: freshTeamStat(),
		player: players,
		compositeRating: emptyTeamComposites(),
		depth: engineDepth(input.depth, players),
	};
};

// A new week's lineup on players that are already built, which is what a change of injuries needs. Building a team again costs about a millisecond, and most programs change every week.
export const fieldEngineTeam = (
	t: TeamGameSim,
	players: PlayerGameSim[],
	depth: Depth,
) => {
	t.player = players;
	t.depth = engineDepth(depth, players as EnginePlayer[]);
};

type Played = Partial<Pick<PlayerGameSim, "newInjury" | "injuryRate">>;

const resetPlayer = (p: PlayerGameSim) => {
	const original = built.get(p);
	if (!original) {
		throw new Error(`Player ${p.id} was not built by buildEngineTeam`);
	}
	p.stat = freshPlayerStat();
	p.energy = FULL_ENERGY;
	p.seasonStats = freshSeasonStats();
	p.compositeRating = { ...original.compositeRating };
	p.injured = original.injured;
	delete (p as Played).newInjury;
	delete (p as Played).injuryRate;
};

// Between games of a season. Ratings and the depth chart stay, and everything a game wrote is cleared.
export const resetEngineTeam = (t: TeamGameSim) => {
	t.stat = freshTeamStat();
	t.compositeRating = emptyTeamComposites();
	t.player.forEach(resetPlayer);
};
