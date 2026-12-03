import type { View } from "@fne/contract";
import { COLLEGE_IDENTITY } from "../../../common/collegeIdentity.ts";
import { matchAccentVars } from "@fne/ui";
import { copy, fill } from "../../copy.ts";

type Ready = Extract<View<"collegeGame">, { status: "ready" }>;
export type Game = Ready["game"];
export type Team = Game["home"];
export type Category = keyof Team["groups"];
export type BoxPlayer = Team["groups"][Category][number];
export type Side = "away" | "home";

const S = copy.college.box.stats;

const colorsOf = (abbrev: string) => {
	const identity = COLLEGE_IDENTITY[abbrev];
	return identity ? [identity.color, ...identity.jersey] : [];
};

// The match center's rule: the home team falls back to another of its colors when both teams wear similar ones, and each color is shifted until it reads on the theme's surface
export const teamColorVars = (game: Game) =>
	matchAccentVars(
		[colorsOf(game.away.abbrev), colorsOf(game.home.abbrev)],
		["cg-away", "cg-home"],
	);

export const n = (stats: Readonly<Record<string, number>>, key: string) =>
	stats[key] ?? 0;

const ratio = (a: number, b: number) => (b > 0 ? a / b : 0);

type Figure = { value: number; text: string };
export type StatRow = {
	key: string;
	label: string;
	away: Figure;
	home: Figure;
};
type Totals = Team["totals"];

type StatDef = {
	key: string;
	label: string;
	value: (t: Totals) => number;
	text?: (t: Totals) => string;
	digits?: number;
	percent?: boolean;
};

const PERCENT = 100;

const figureOf = (def: StatDef, totals: Totals): Figure => {
	const value = def.value(totals);
	const text = def.text
		? def.text(totals)
		: def.percent
			? `${(value * PERCENT).toFixed(1)}%`
			: value.toFixed(def.digits ?? 0);
	return { value, text };
};

const rowsOf = (defs: readonly StatDef[], game: Game): StatRow[] =>
	defs.map((def) => ({
		key: def.key,
		label: def.label,
		away: figureOf(def, game.away.totals),
		home: figureOf(def, game.home.totals),
	}));

const passYards = (t: Totals) => n(t, "pssYds");
const rushYards = (t: Totals) => n(t, "rusYds");
const plays = (t: Totals) => n(t, "pss") + n(t, "rus") + n(t, "pssSk");
const turnovers = (t: Totals) => n(t, "pssInt") + n(t, "fmbLost");

const TOTAL_YARDS: StatDef = {
	key: "yards",
	label: S.totalYards,
	value: (t) => passYards(t) + rushYards(t),
};
const PASS_YARDS: StatDef = {
	key: "pass",
	label: S.passingYards,
	value: passYards,
};
const RUSH_YARDS: StatDef = {
	key: "rush",
	label: S.rushingYards,
	value: rushYards,
};
const PER_PLAY: StatDef = {
	key: "perPlay",
	label: S.yardsPerPlay,
	value: (t) => ratio(passYards(t) + rushYards(t), plays(t)),
	digits: 1,
};
const TURNOVERS: StatDef = {
	key: "turnovers",
	label: S.turnovers,
	value: turnovers,
};
const SACKS_ALLOWED: StatDef = {
	key: "sacks",
	label: S.sacksAllowed,
	value: (t) => n(t, "pssSk"),
};
const PENALTY_YARDS: StatDef = {
	key: "penaltyYards",
	label: S.penaltyYards,
	value: (t) => n(t, "penYds"),
	text: (t) =>
		fill(S.penaltyText, { count: n(t, "pen"), yards: n(t, "penYds") }),
};

export const summaryRows = (game: Game) =>
	rowsOf(
		[
			TOTAL_YARDS,
			PASS_YARDS,
			RUSH_YARDS,
			PER_PLAY,
			TURNOVERS,
			SACKS_ALLOWED,
			PENALTY_YARDS,
		],
		game,
	);

export type StatGroup = "offense" | "discipline";

const GROUPS: Record<StatGroup, StatDef[]> = {
	offense: [
		TOTAL_YARDS,
		{ key: "plays", label: S.plays, value: plays },
		PER_PLAY,
		PASS_YARDS,
		{
			key: "perPass",
			label: S.yardsPerPass,
			value: (t) => ratio(passYards(t), n(t, "pss")),
			digits: 1,
		},
		RUSH_YARDS,
		{
			key: "perCarry",
			label: S.yardsPerCarry,
			value: (t) => ratio(rushYards(t), n(t, "rus")),
			digits: 1,
		},
	],
	discipline: [
		TURNOVERS,
		{ key: "int", label: S.interceptions, value: (t) => n(t, "pssInt") },
		{ key: "fmb", label: S.fumblesLost, value: (t) => n(t, "fmbLost") },
		SACKS_ALLOWED,
		{ key: "pen", label: S.penalties, value: (t) => n(t, "pen") },
		{ key: "penYds", label: S.penaltyYards, value: (t) => n(t, "penYds") },
	],
};

export const groupRows = (game: Game, group: StatGroup) =>
	rowsOf(GROUPS[group], game);

const FG_RANGES = [0, 20, 30, 40, 50];
const fieldGoals = (t: Totals) =>
	FG_RANGES.reduce((sum, range) => sum + n(t, `fg${range}`), 0);

export type BoxTab =
	| "passing"
	| "rushing"
	| "receiving"
	| "defense"
	| "specialTeams";

export const BOX_TABS: BoxTab[] = [
	"passing",
	"rushing",
	"receiving",
	"defense",
	"specialTeams",
];

// The tables each category view shows, special teams being kicking and returns together
export const TAB_GROUPS: Record<BoxTab, Category[]> = {
	passing: ["passing"],
	rushing: ["rushing"],
	receiving: ["receiving"],
	defense: ["defense"],
	specialTeams: ["kicking", "returns"],
};

const CATEGORY_STATS: Record<BoxTab, StatDef[]> = {
	passing: [
		{
			key: "cmp",
			label: S.completionRate,
			value: (t) => ratio(n(t, "pssCmp"), n(t, "pss")),
			percent: true,
		},
		{
			key: "ypa",
			label: S.yardsPerAttempt,
			value: (t) => ratio(passYards(t), n(t, "pss")),
			digits: 1,
		},
		{ key: "td", label: S.passingTD, value: (t) => n(t, "pssTD") },
	],
	rushing: [
		{
			key: "ypc",
			label: S.yardsPerCarry,
			value: (t) => ratio(rushYards(t), n(t, "rus")),
			digits: 1,
		},
		{ key: "td", label: S.rushingTD, value: (t) => n(t, "rusTD") },
		{ key: "lng", label: S.longestRun, value: (t) => n(t, "rusLng") },
	],
	receiving: [
		{ key: "rec", label: S.receptions, value: (t) => n(t, "rec") },
		{
			key: "ypr",
			label: S.yardsPerCatch,
			value: (t) => ratio(n(t, "recYds"), n(t, "rec")),
			digits: 1,
		},
		{ key: "td", label: S.receivingTD, value: (t) => n(t, "recTD") },
	],
	defense: [
		{
			key: "tkl",
			label: S.tackles,
			value: (t) => n(t, "defTckSolo") + n(t, "defTckAst"),
		},
		{ key: "tfl", label: S.tacklesForLoss, value: (t) => n(t, "defTckLoss") },
		{ key: "sk", label: S.sacks, value: (t) => n(t, "defSk") },
	],
	specialTeams: [
		{ key: "fg", label: S.fieldGoals, value: fieldGoals },
		{
			key: "punt",
			label: S.puntAverage,
			value: (t) => ratio(n(t, "pntYds"), n(t, "pnt")),
			digits: 1,
		},
		{
			key: "ret",
			label: S.returnYards,
			value: (t) => n(t, "krYds") + n(t, "prYds"),
		},
	],
};

export const categoryRows = (game: Game, tab: BoxTab) =>
	rowsOf(CATEGORY_STATS[tab], game);

export type LeaderKind = "passing" | "rushing" | "receiving";
export type Leader = { side: Side; player: BoxPlayer; yards: number };

const LEADER_YARDS: Record<LeaderKind, string> = {
	passing: "pssYds",
	rushing: "rusYds",
	receiving: "recYds",
};

// The game's best in each category across both teams, by yards
export const leaderOf = (game: Game, kind: LeaderKind): Leader | undefined => {
	const key = LEADER_YARDS[kind];
	const all = (["away", "home"] as const).flatMap((side) =>
		game[side].groups[kind].map((player) => ({
			side,
			player,
			yards: n(player.stats, key),
		})),
	);
	return all.toSorted((a, b) => b.yards - a.yards)[0];
};
