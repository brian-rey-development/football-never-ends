import { DEFAULT_LEVEL } from "@fne/football";
import { clamp, realGaussWith, type Rng, uniformWith } from "@fne/kernel";
import type {
	CollegePositionGroup,
	CollegeRegime,
	CollegeTeam,
} from "../types.ts";
import type { Position } from "@fne/football";
import { CONFERENCES } from "./data/conferences.ts";
import { drawFamily, FAMILY_KEYS, type Family } from "./families.ts";

export type PositionGroup = CollegePositionGroup;
export type Regime = CollegeRegime;

export const POSITION_GROUPS = [
	"QB",
	"skill",
	"OL",
	"DL",
	"LB",
	"DB",
	"ST",
] as const satisfies readonly PositionGroup[];

const GROUP_OF: Record<Position, PositionGroup> = {
	QB: "QB",
	RB: "skill",
	WR: "skill",
	TE: "skill",
	OL: "OL",
	DL: "DL",
	LB: "LB",
	CB: "DB",
	S: "DB",
	K: "ST",
	P: "ST",
	KR: "ST",
	PR: "ST",
};

export const groupOf = (pos: Position): PositionGroup => GROUP_OF[pos];

export const MIN_LEVEL = 1;
export const MAX_COACHING_LEVEL = 2 * DEFAULT_LEVEL - 1;
const GROUP_LEVEL_DEVIATION = 10;
const MIN_EMPHASIS = 0.85;
const MAX_EMPHASIS = 1.15;

export const boundLevel = (level: number) =>
	clamp(Math.round(level), MIN_LEVEL, MAX_COACHING_LEVEL);

const byGroup = (draw: () => number) =>
	Object.fromEntries(POSITION_GROUPS.map((group) => [group, draw()])) as Record<
		PositionGroup,
		number
	>;

const evenPrior = () =>
	Object.fromEntries(
		FAMILY_KEYS.map((key) => [key, 1 / FAMILY_KEYS.length]),
	) as Record<Family, number>;

const priorOf = (conference: string) =>
	CONFERENCES.find((c) => c.name === conference)?.familyPrior ?? evenPrior();

// `coachName` draws a name, and is called before anything else is drawn so the stream stays as it was
export const createRegime = (
	rng: Rng,
	team: Pick<CollegeTeam, "conference" | "coachingLevel">,
	season: number,
	coachName: () => string,
): Regime => ({
	coach: coachName(),
	startSeason: season,
	family: drawFamily(rng, priorOf(team.conference)),
	devLevels: byGroup(() =>
		boundLevel(realGaussWith(rng, team.coachingLevel, GROUP_LEVEL_DEVIATION)),
	),
	emphasis: byGroup(() => uniformWith(rng, MIN_EMPHASIS, MAX_EMPHASIS)),
});

const MAX_PRESTIGE = 100;
const MID_PRESTIGE = MAX_PRESTIGE / 2;
// The part of the gap between prestige and the level of a season that one season closes
const PRESTIGE_DRIFT = 0.1;
const PRESTIGE_STEP = 0.1;
// A coach leaves in about one season in twenty for reasons that are not results
const BASE_EXIT = 0.05;
// Results are judged over the last seasons of the coach, once he has had time
const JUDGED_SEASONS = 3;
const MIN_TENURE = 2;
const EXPECTED_WINS_PER_PRESTIGE = 0.006;
// Chance of an exit added for each point of win share below what the prestige of the program expects
const PRESSURE = 1.5;
const MAX_EXIT = 0.9;

const lineOf = (team: CollegeTeam, season: number) =>
	team.history.find((line) => line.season === season);

const winShare = (lines: CollegeTeam["history"]) => {
	const won = lines.reduce((sum, line) => sum + line.won, 0);
	const games = lines.reduce((sum, line) => sum + line.won + line.lost, 0);
	return games === 0 ? 0 : won / games;
};

const expectedWinShare = (prestige: number) =>
	0.5 + EXPECTED_WINS_PER_PRESTIGE * (prestige - MID_PRESTIGE);

const exitChance = (team: CollegeTeam, season: number) => {
	const mine = team.history.filter(
		(line) => line.season >= team.regime.startSeason && line.season <= season,
	);
	if (mine.length < MIN_TENURE) {
		return BASE_EXIT;
	}
	const judged = mine.slice(-JUDGED_SEASONS);
	const shortfall = expectedWinShare(team.prestige) - winShare(judged);
	return Math.min(MAX_EXIT, BASE_EXIT + PRESSURE * Math.max(0, shortfall));
};

// A program that did not play the season keeps its coach, unless a pro team hired him away
export const updateRegime = (
	rng: Rng,
	team: CollegeTeam,
	season: number,
	coachName: () => string,
	hiredAway = false,
): CollegeTeam => {
	const leaves = rng() < exitChance(team, season);
	if (!hiredAway && (!lineOf(team, season) || !leaves)) {
		return team;
	}
	return { ...team, regime: createRegime(rng, team, season + 1, coachName) };
};

// Prestige follows results slowly, so one great season does not make a power and a power survives a bad one
export const driftPrestige = (
	team: CollegeTeam,
	season: number,
): CollegeTeam => {
	const line = lineOf(team, season);
	if (!line) {
		return team;
	}
	const moved = team.prestige + PRESTIGE_DRIFT * (line.level - team.prestige);
	const prestige = clamp(
		Math.round(moved / PRESTIGE_STEP) * PRESTIGE_STEP,
		0,
		MAX_PRESTIGE,
	);
	return { ...team, prestige };
};
