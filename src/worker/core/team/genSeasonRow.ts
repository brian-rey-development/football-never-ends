import g from "../../util/g.ts";
import type {
	Team,
	TeamBasic,
	TeamSeasonWithoutKey,
} from "../../../common/types/team.ts";
import { DEFAULT_JERSEY } from "../../../common/constants.ts";

const emptyRecords = () => ({
	wonHome: 0,
	lostHome: 0,
	tiedHome: 0,
	otlHome: 0,
	wonAway: 0,
	lostAway: 0,
	tiedAway: 0,
	otlAway: 0,
	wonDiv: 0,
	lostDiv: 0,
	tiedDiv: 0,
	otlDiv: 0,
	wonConf: 0,
	lostConf: 0,
	tiedConf: 0,
	otlConf: 0,
});

const emptyRevenues = () => ({
	luxuryTaxShare: 0,
	merch: 0,
	sponsor: 0,
	ticket: 0,
	nationalTv: 0,
	localTv: 0,
});

const emptyExpenses = () => ({
	salary: 0,
	luxuryTax: 0,
	minTax: 0,
	scouting: 0,
	coaching: 0,
	health: 0,
	facilities: 0,
});

const emptyExpenseLevels = () => ({
	scouting: 0,
	coaching: 0,
	health: 0,
	facilities: 0,
});

const emptyOwnerMood = () => ({
	wins: 0,
	playoffs: 0,
	money: 0,
});

const identityOf = (t: Team | TeamBasic) => ({
	tid: t.tid,
	cid: t.cid,
	did: t.did,
	region: t.region,
	name: t.name,
	abbrev: t.abbrev,
	imgURL: t.imgURL,
	colors: t.colors,
	jersey: t.jersey ?? DEFAULT_JERSEY,
});

const emptyGames = () => ({
	gpHome: 0,
	att: 0,
	cash: 10000,
	won: 0,
	lost: 0,
	tied: 0,
	otl: 0,
	...emptyRecords(),
	lastTen: [],
	streak: 0,
});

// playoffRoundsWon is -1 if the team didn't make the playoffs, 0 if it lost in the first round, ... N if it won the championship
const genBlankSeason = (
	t: Team | TeamBasic,
	season: number,
	defaultStadiumCapacity: number,
): TeamSeasonWithoutKey => ({
	...identityOf(t),
	season,
	...emptyGames(),
	playoffRoundsWon: -1,
	hype: Math.random(),
	pop: 1,
	stadiumCapacity: defaultStadiumCapacity,
	revenues: emptyRevenues(),
	expenses: emptyExpenses(),
	expenseLevels: emptyExpenseLevels(),
	payrollEndOfSeason: -1,
	ownerMood: emptyOwnerMood(),
	numPlayersTradedAway: 0,
});

const applyTeamOverrides = (
	newSeason: TeamSeasonWithoutKey,
	t: Team | TeamBasic,
) => {
	if (typeof t.pop === "number") {
		newSeason.pop = t.pop;
	}

	if (typeof t.imgURLSmall === "string") {
		newSeason.imgURLSmall = t.imgURLSmall;
	}

	if ("stadiumCapacity" in t && typeof t.stadiumCapacity === "number") {
		newSeason.stadiumCapacity = t.stadiumCapacity;
	}
};

const carryOwnerMood = (
	newSeason: TeamSeasonWithoutKey,
	prevSeason: TeamSeasonWithoutKey,
) => {
	if (prevSeason.ownerMood) {
		newSeason.ownerMood = prevSeason.ownerMood;
	}
};

const carryOverFromPrevSeason = (
	newSeason: TeamSeasonWithoutKey,
	t: Team | TeamBasic,
	prevSeason: TeamSeasonWithoutKey,
) => {
	newSeason.hype = prevSeason.hype;
	newSeason.cash = prevSeason.cash;
	if (t.pop === undefined) {
		newSeason.pop = prevSeason.pop;
	}
	if (!("stadiumCapacity" in t) || t.stadiumCapacity === undefined) {
		newSeason.stadiumCapacity = prevSeason.stadiumCapacity;
	}
	if (g.get("userTid") === t.tid) {
		carryOwnerMood(newSeason, prevSeason);
	}
};

const genSeasonRow = (
	t: Team | TeamBasic,
	prevSeason?: TeamSeasonWithoutKey,
	season: number = g.get("season"),
	defaultStadiumCapacity: number = g.get("defaultStadiumCapacity"),
) => {
	const newSeason = genBlankSeason(t, season, defaultStadiumCapacity);
	applyTeamOverrides(newSeason, t);

	if (prevSeason) {
		// New season, carrying over some values from the previous season
		carryOverFromPrevSeason(newSeason, t, prevSeason);
	}

	return newSeason;
};

export default genSeasonRow;
