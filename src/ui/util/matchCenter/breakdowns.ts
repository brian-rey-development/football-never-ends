import type { TeamNum } from "@fne/football";
import type { Play } from "./types.ts";

const SHORT_MAX = 9;
const INTERMEDIATE_MAX = 19;
const EXPLOSIVE_RUN = 10;

export type Line = {
	key: string;
	plays: number;
	completions: number;
	yards: number;
	touchdowns: number;
	interceptions: number;
	airYards: number;
	epa: number;
	successes: number;
	explosive: number;
	sacks: number;
};

const emptyLine = (key: string): Line => ({
	key,
	plays: 0,
	completions: 0,
	yards: 0,
	touchdowns: 0,
	interceptions: 0,
	airYards: 0,
	epa: 0,
	successes: 0,
	explosive: 0,
	sacks: 0,
});

const addPlay = (line: Line, p: Play): Line => ({
	key: line.key,
	plays: line.plays + 1,
	completions: line.completions + (p.pass?.complete ? 1 : 0),
	yards: line.yards + p.yards,
	touchdowns: line.touchdowns + (p.touchdown ? 1 : 0),
	interceptions: line.interceptions + (p.pass?.intercepted ? 1 : 0),
	airYards: line.airYards + (p.pass?.airYds ?? 0),
	epa: line.epa + (p.epa ?? 0),
	successes: line.successes + ((p.epa ?? 0) > 0 ? 1 : 0),
	explosive:
		line.explosive + (p.kind === "run" && p.yards >= EXPLOSIVE_RUN ? 1 : 0),
	sacks: line.sacks + (p.kind === "sack" ? 1 : 0),
});

const groupBy = (
	plays: readonly Play[],
	keyOf: (p: Play) => string | undefined,
	order?: readonly string[],
) => {
	const lines = new Map<string, Line>(
		(order ?? []).map((k) => [k, emptyLine(k)]),
	);
	for (const p of plays) {
		const key = keyOf(p);
		if (key !== undefined) {
			lines.set(key, addPlay(lines.get(key) ?? emptyLine(key), p));
		}
	}
	return [...lines.values()];
};

export const passesOf = (plays: readonly Play[], t: TeamNum) =>
	plays.filter((p) => p.t === t && p.kind === "pass" && p.pass);

export const runsOf = (plays: readonly Play[], t: TeamNum) =>
	plays.filter((p) => p.t === t && p.kind === "run");

const depthOf = (p: Play) => {
	const air = p.pass?.airYds;
	if (air === undefined) {
		return undefined;
	}
	return air <= SHORT_MAX
		? "Short"
		: air <= INTERMEDIATE_MAX
			? "Intermediate"
			: "Deep";
};

export const depthLines = (plays: readonly Play[], t: TeamNum) =>
	groupBy(passesOf(plays, t), depthOf, ["Short", "Intermediate", "Deep"]);

export const rusherLines = (plays: readonly Play[], t: TeamNum) =>
	groupBy(runsOf(plays, t), (p) => p.run?.rusher).toSorted(
		(a, b) => b.plays - a.plays,
	);

export type PersonnelLine = Line & { passes: number };

export type PersonnelSide = "personnel" | "defense";

export const personnelLines = (
	plays: readonly Play[],
	t: TeamNum,
	side: PersonnelSide,
): PersonnelLine[] => {
	const snaps = plays.filter(
		(p) =>
			p.t === t &&
			p[side] &&
			(p.kind === "pass" || p.kind === "run" || p.kind === "sack"),
	);
	return groupBy(snaps, (p) => p[side])
		.map((line) => ({
			...line,
			passes: snaps.filter((p) => p[side] === line.key && p.kind !== "run")
				.length,
		}))
		.toSorted((a, b) => b.plays - a.plays);
};
