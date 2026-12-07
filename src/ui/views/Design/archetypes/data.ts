import type { MarkTeam } from "@fne/ui";

export const PACKERS: MarkTeam = { abbrev: "GB", color: "#203731" };

export type Prospect = {
	pid: number;
	name: string;
	pos: string;
	school: string;
	consensus: number;
	range: [number, number];
	likely: number;
};

const FIRST = ["Jalen", "Marcus", "Devin", "Tyler", "Isaiah", "Caleb", "Andre"];
const LAST = [
	"Owens",
	"Bird",
	"Carter",
	"Hayes",
	"Moss",
	"Tate",
	"Banks",
	"Reyes",
	"Okafor",
	"Lindqvist",
	"Brooks",
];
const POSITIONS = ["QB", "RB", "WR", "TE", "OL", "DL", "EDGE", "LB", "CB", "S"];
const SCHOOLS = [
	"Ohio State",
	"Indiana",
	"Miami",
	"Pittsburgh",
	"Oregon",
	"LSU",
];

const NAMED: Prospect[] = [
	{
		pid: 1,
		name: "Roderic Smith",
		pos: "OL",
		school: "Stanford",
		consensus: 1,
		range: [72, 86],
		likely: 80,
	},
	{
		pid: 2,
		name: "Julian Owens",
		pos: "DL",
		school: "Ohio State",
		consensus: 2,
		range: [70, 84],
		likely: 77,
	},
	{
		pid: 3,
		name: "Corey Bird",
		pos: "LB",
		school: "Indiana",
		consensus: 3,
		range: [66, 82],
		likely: 75,
	},
	{
		pid: 4,
		name: "Kylen Smith",
		pos: "WR",
		school: "Miami",
		consensus: 4,
		range: [64, 84],
		likely: 76,
	},
	{
		pid: 5,
		name: "Kalen Morris",
		pos: "RB",
		school: "Michigan",
		consensus: 5,
		range: [64, 84],
		likely: 78,
	},
	{
		pid: 6,
		name: "Eddie Williams",
		pos: "CB",
		school: "Pittsburgh",
		consensus: 6,
		range: [62, 80],
		likely: 71,
	},
];

// Coprime strides spread names, positions and schools without a random seed, so every load draws the same pool
const generated = (i: number): Prospect => {
	const low = 70 - Math.floor(i / 9) - ((i * 7) % 6);
	return {
		pid: i + 1,
		name: `${FIRST[(i * 3) % FIRST.length]} ${LAST[(i * 5) % LAST.length]}`,
		pos: POSITIONS[(i * 7) % POSITIONS.length]!,
		school: SCHOOLS[(i * 5) % SCHOOLS.length]!,
		consensus: i + 1,
		range: [low, low + 10 + (i % 3) * 5],
		likely: low + 6,
	};
};

export const POOL: Prospect[] = [
	...NAMED,
	...Array.from({ length: 394 }, (_, i) => generated(i + NAMED.length)),
];

export type Tier = { id: number; pids: number[] };

export const BOARD: Tier[] = [
	{ id: 1, pids: [5, 1] },
	{ id: 2, pids: [3] },
	{ id: 3, pids: [] },
];

export const PICKS = [16, 48, 80, 112, 144, 176, 208].map((overall, i) => ({
	round: i + 1,
	pick: `${i + 1}.16`,
	overall,
}));

export type RosterRow = {
	pid: number;
	name: string;
	pos: string;
	age: number;
	ovr: number;
	capHit: number;
	years: number;
};

const ROSTER_NAMES = [
	["Jordan Williams", "QB", 28, 38.4, 4],
	["Marcus Johnson", "EDGE", 26, 22.1, 3],
	["David Smith", "WR", 24, 12.8, 2],
	["James Carter", "CB", 30, 9.2, 1],
	["Robert Davis", "OL", 27, 7.6, 2],
] as const;

const ROSTER_POSITIONS = ["RB", "TE", "OL", "DL", "LB", "S", "WR", "K", "P"];

export const ROSTER: RosterRow[] = Array.from({ length: 53 }, (_, i) => {
	const named = ROSTER_NAMES[i];
	return named
		? {
				pid: i,
				name: named[0],
				pos: named[1],
				age: named[2],
				ovr: [88, 84, 79, 76, 74][i]!,
				capHit: named[3],
				years: named[4],
			}
		: {
				pid: i,
				name: `${FIRST[i % FIRST.length]} ${LAST[(i * 4) % LAST.length]}`,
				pos: ROSTER_POSITIONS[(i * 4) % ROSTER_POSITIONS.length]!,
				age: 22 + ((i * 5) % 11),
				ovr: 48 + ((i * 17) % 25),
				capHit: Math.round((0.8 + ((i * 37) % 60) / 10) * 10) / 10,
				years: 1 + (i % 4),
			};
});

export const PASSING = [
	{ season: 2019, yds: 231.2, league: 228.4, rank: 14 },
	{ season: 2020, yds: 244.9, league: 233.1, rank: 10 },
	{ season: 2021, yds: 226.3, league: 229.6, rank: 19 },
	{ season: 2022, yds: 252.7, league: 226.8, rank: 6 },
	{ season: 2023, yds: 239.5, league: 230.2, rank: 12 },
	{ season: 2024, yds: 261.4, league: 231.9, rank: 4 },
	{ season: 2025, yds: 248.4, league: 230.2, rank: 8 },
];
