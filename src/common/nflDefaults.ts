import { clamp01, clamp } from "@fne/kernel";
import type { Conf, Div } from "./types/gameAttributes.ts";
import type { NonEmptyArray } from "@fne/kernel";
import { NFL_SR_PREFIX, NFL_TEAMS, nflTeamBySrID } from "./nflTeams.ts";
import type { NflHistory } from "./nflTeams/types.ts";

const RECENT_SEASONS = 5;
const TITLES_FOR_FULL_LEGACY = 12;
const WIN_PCT_FLOOR = 0.4;
const WIN_PCT_SPAN = 0.2;
const HYPE_MIN = 0.05;
const HYPE_MAX = 0.95;

// Fans follow recent winning most, then the trophy case, then decades of results, so a dynasty that went cold still draws more than a perennial loser
const nflHype = (h: NflHistory) => {
	const recent = h.recentPlayoffs / RECENT_SEASONS;
	const legacy = clamp01(
		(2 * h.superBowls.length + h.earlierTitles.length + h.conferenceTitles) /
			TITLES_FOR_FULL_LEGACY,
	);
	const tradition = clamp01((h.winPct - WIN_PCT_FLOOR) / WIN_PCT_SPAN);
	const hype = 0.1 + 0.4 * recent + 0.25 * legacy + 0.25 * tradition;
	return clamp(hype, HYPE_MIN, HYPE_MAX);
};

export const nflHypeBySrID = (srID: string | undefined) => {
	const team = nflTeamBySrID(srID);
	return team ? nflHype(team.history) : undefined;
};

// Real retired numbers carry no year in the data, so they read as retired before the league's first season
export const nflRetiredNumbers = (srID: string | undefined, season: number) =>
	(nflTeamBySrID(srID)?.history.retiredNumbers ?? []).map((r) => ({
		number: String(r.number),
		seasonRetired: season - 1,
		seasonTeamInfo: season,
		text: r.name,
	}));

export const nflTeamsDefault = () =>
	NFL_TEAMS.map((t, tid) => ({
		tid,
		cid: t.cid,
		did: t.did,
		region: t.region,
		name: t.name,
		abbrev: t.abbrev,
		pop: t.pop,
		colors: t.colors,
		jersey: t.jersey,
		stadiumCapacity: t.stadiumCapacity,
		imgURL: `/img/nfl/${t.abbrev}.png`,
		imgURLSmall: `/img/nfl/${t.abbrev}.png`,
		srID: `${NFL_SR_PREFIX}${t.abbrev}`,
	}));

export const DEFAULT_CONFS: NonEmptyArray<Conf> = [
	{
		cid: 0,
		name: "AFC",
	},
	{
		cid: 1,
		name: "NFC",
	},
];

export const DEFAULT_DIVS: NonEmptyArray<Div> = [
	{
		did: 0,
		cid: 0,
		name: "East",
	},
	{
		did: 1,
		cid: 0,
		name: "North",
	},
	{
		did: 2,
		cid: 0,
		name: "South",
	},
	{
		did: 3,
		cid: 0,
		name: "West",
	},
	{
		did: 4,
		cid: 1,
		name: "East",
	},
	{
		did: 5,
		cid: 1,
		name: "North",
	},
	{
		did: 6,
		cid: 1,
		name: "South",
	},
	{
		did: 7,
		cid: 1,
		name: "West",
	},
];
