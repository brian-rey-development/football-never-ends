import { SCOUTING_CONSTANTS } from "./constants.ts";
import { namedNormal } from "./noise.ts";
import type { SdContext } from "./types.ts";

const { BIAS_SD, BIAS_PERSISTENCE } = SCOUTING_CONSTANTS;

const FOOTBALL: Record<string, string> = {
	thp: "arm",
	thv: "accuracy and processing",
	tha: "accuracy and processing",
	spd: "athleticism",
	endu: "athleticism",
	elu: "athleticism",
	hgt: "size and strength",
	stre: "size and strength",
	hnd: "hands and route running",
	rtr: "hands and route running",
	bsc: "hands and route running",
	pbk: "blocking",
	rbk: "blocking",
	pcv: "coverage",
	prs: "pass rush and tackling",
	tck: "pass rush and tackling",
	rns: "pass rush and tackling",
	kpw: "kicking",
	kac: "kicking",
	ppw: "kicking",
	pac: "kicking",
};

const OTHER_DEPARTMENT = "other";

const MAP = FOOTBALL;

// The department of a team's staff that judges the rating, which every rating belongs to
export const getDepartment = (ratingKey: string) =>
	MAP[ratingKey] ?? OTHER_DEPARTMENT;

const LOOKBACK_SEASONS = 24;
const FRESH_SHARE = Math.sqrt(1 - BIAS_PERSISTENCE ** 2);

const freshDraw = (
	seed: number,
	tid: number,
	department: string,
	season: number,
) => namedNormal(`bias:${seed}:${tid}:${department}`, season);

const computeLean = (
	seed: number,
	tid: number,
	department: string,
	season: number,
) => {
	let walk = freshDraw(seed, tid, department, season - LOOKBACK_SEASONS);
	for (let back = LOOKBACK_SEASONS - 1; back >= 0; back--) {
		walk =
			BIAS_PERSISTENCE * walk +
			FRESH_SHARE * freshDraw(seed, tid, department, season - back);
	}
	return walk * BIAS_SD;
};

const MAX_TEAM_SEASONS = 5000;

type TeamSeasonLeans = Map<string, number>;

const readLean = (
	leans: TeamSeasonLeans,
	seed: number,
	tid: number,
	department: string,
	season: number,
) => {
	let lean = leans.get(department);
	if (lean === undefined) {
		lean = computeLean(seed, tid, department, season);
		leans.set(department, lean);
	}
	return lean;
};

// What an estimator keeps of the leans it has worked out, so they go with it and clear() releases them. A lean is a function of the league, team, department and season alone, so every player a department judges shares it, and one player's error says nothing certain about it. It drifts from season to season like the team tendencies in the game sim.
export const createLeanStore = () => {
	let teamSeasons = new Map<string, TeamSeasonLeans>();

	const getTeamSeason = (seed: number, tid: number, season: number) => {
		const key = `${seed}:${tid}:${season}`;
		let leans = teamSeasons.get(key);
		if (!leans) {
			if (teamSeasons.size >= MAX_TEAM_SEASONS) {
				teamSeasons = new Map();
			}
			leans = new Map<string, number>();
			teamSeasons.set(key, leans);
		}
		return leans;
	};

	// How far one team's department leans in one season, in rating points
	const get = (seed: number, tid: number, department: string, season: number) =>
		readLean(getTeamSeason(seed, tid, season), seed, tid, department, season);

	// The lean of each department of the context's team in the row's season
	const forContext = (context: SdContext) => {
		const { seed, biasTid, rowSeason } = context;
		let leans: TeamSeasonLeans | undefined;
		return (department: string) => {
			leans ??= getTeamSeason(seed, biasTid, rowSeason);
			return readLean(leans, seed, biasTid, department, rowSeason);
		};
	};

	const clear = () => {
		teamSeasons = new Map();
	};

	return { get, forContext, clear };
};

export type LeanStore = ReturnType<typeof createLeanStore>;
