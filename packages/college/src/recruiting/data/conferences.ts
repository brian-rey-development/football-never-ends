import type { Family } from "../families.ts";

export type ConferenceSeed = {
	name: string;
	divisions: [string, string];
	familyPrior: Record<Family, number>;
};

const EAST_WEST: [string, string] = ["East", "West"];
const NORTH_SOUTH: [string, string] = ["North", "South"];

const prior = (
	airRaid: number,
	spread: number,
	proStyle: number,
	powerRun: number,
	option: number,
): Record<Family, number> => ({ airRaid, spread, proStyle, powerRun, option });

// The priors stay close to each other on purpose. In real play-by-play the conference explains almost none of the spread in style between teams.
export const CONFERENCES: readonly ConferenceSeed[] = [
	{
		name: "ACC",
		divisions: NORTH_SOUTH,
		familyPrior: prior(0.13, 0.37, 0.28, 0.18, 0.04),
	},
	{
		name: "American",
		divisions: EAST_WEST,
		familyPrior: prior(0.13, 0.37, 0.24, 0.18, 0.08),
	},
	{
		name: "Big 12",
		divisions: NORTH_SOUTH,
		familyPrior: prior(0.2, 0.4, 0.22, 0.15, 0.03),
	},
	{
		name: "Big Ten",
		divisions: EAST_WEST,
		familyPrior: prior(0.08, 0.3, 0.33, 0.26, 0.03),
	},
	{
		name: "Conference USA",
		divisions: EAST_WEST,
		familyPrior: prior(0.17, 0.4, 0.22, 0.17, 0.04),
	},
	{
		name: "MAC",
		divisions: EAST_WEST,
		familyPrior: prior(0.1, 0.35, 0.28, 0.23, 0.04),
	},
	{
		name: "Mountain West",
		divisions: EAST_WEST,
		familyPrior: prior(0.15, 0.33, 0.26, 0.18, 0.08),
	},
	{
		name: "Pac-12",
		divisions: NORTH_SOUTH,
		familyPrior: prior(0.18, 0.4, 0.26, 0.13, 0.03),
	},
	{
		name: "SEC",
		divisions: EAST_WEST,
		familyPrior: prior(0.08, 0.35, 0.33, 0.21, 0.03),
	},
	{
		name: "Sun Belt",
		divisions: EAST_WEST,
		familyPrior: prior(0.12, 0.36, 0.22, 0.22, 0.08),
	},
];
