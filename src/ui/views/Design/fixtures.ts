import type { MarkTeam } from "@fne/ui";

export type SeasonRow = {
	season: number;
	team: string;
	games: number;
	cmp: number;
	att: number;
	yds: number;
	td: number;
	int: number;
	epa: number;
};

export const SEASONS: SeasonRow[] = [
	{
		season: 2022,
		team: "ATL",
		games: 12,
		cmp: 221,
		att: 361,
		yds: 2484,
		td: 14,
		int: 11,
		epa: -0.04,
	},
	{
		season: 2023,
		team: "ATL",
		games: 17,
		cmp: 342,
		att: 541,
		yds: 3812,
		td: 22,
		int: 13,
		epa: 0.03,
	},
	{
		season: 2024,
		team: "ATL",
		games: 17,
		cmp: 368,
		att: 562,
		yds: 4105,
		td: 27,
		int: 10,
		epa: 0.09,
	},
	{
		season: 2025,
		team: "ATL",
		games: 16,
		cmp: 371,
		att: 553,
		yds: 4296,
		td: 29,
		int: 9,
		epa: 0.12,
	},
	{
		season: 2026,
		team: "ATL",
		games: 11,
		cmp: 262,
		att: 381,
		yds: 3140,
		td: 23,
		int: 5,
		epa: 0.21,
	},
];

export const CURRENT_SEASON = 2026;

export const PERCENTILES: {
	stat: string;
	value: string;
	percentile: number;
}[] = [
	{ stat: "EPA per dropback", value: "+0.21", percentile: 94 },
	{ stat: "CPOE", value: "+4.1", percentile: 88 },
	{ stat: "Success rate", value: "51.3%", percentile: 85 },
	{ stat: "aDOT", value: "8.4", percentile: 63 },
	{ stat: "Sack rate", value: "7.9%", percentile: 22 },
	{ stat: "Interception rate", value: "2.8%", percentile: 31 },
];

export const SALARIES: {
	name: string;
	team: string;
	salary: number;
	subject?: boolean;
}[] = [
	{ name: "J. Ortiz", team: "NYC", salary: 45000 },
	{ name: "D. Pryor", team: "LA", salary: 41500 },
	{ name: "R. Voss", team: "BOS", salary: 34800 },
	{ name: "M. Hale", team: "ATL", salary: 31200, subject: true },
	{ name: "T. Nakamura", team: "SEA", salary: 29500 },
	{ name: "A. Bennett", team: "MIA", salary: 27000 },
];

export const TEAMS: Record<
	string,
	MarkTeam & { region: string; name: string }
> = {
	atl: {
		abbrev: "ATL",
		region: "Atlanta",
		name: "Gold Club",
		imgURL: "/img/logos-primary/ATL.svg",
		imgURLSmall: "/img/logos-secondary/ATL.svg",
	},
	bos: {
		abbrev: "BOS",
		region: "Boston",
		name: "Massacre",
		imgURL: "/img/logos-primary/BOS.svg",
		imgURLSmall: "/img/logos-secondary/BOS.svg",
	},
	exp: { abbrev: "EXP", region: "Expansion", name: "Team", color: "#7a4b9c" },
};

export const GRADES: { attr: string; key: boolean; range: [number, number] }[] =
	[
		{ attr: "Throwing accuracy", key: true, range: [62, 71] },
		{ attr: "Throwing vision", key: true, range: [74, 83] },
		{ attr: "Throwing power", key: true, range: [55, 63] },
		{ attr: "Elusiveness", key: false, range: [41, 52] },
	];
