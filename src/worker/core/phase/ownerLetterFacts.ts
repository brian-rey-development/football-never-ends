import { SALARY_CAP_SCALE } from "../../../common/constants.ts";
import type { OwnerMood } from "../../../common/types/messages.ts";
import type { OwnerObjective } from "../../../common/executiveTypes.ts";
import type { TeamSeason } from "../../../common/types/team.ts";
import { seasonPayroll, userTeamSeason } from "../executive/owner/index.ts";
import { FIRED_TOTAL } from "../executive/owner/index.ts";
import { getPlayoffsByConf } from "../season/getPlayoffsByConf.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import type {
	JobStanding,
	LetterFacts,
	ObjectiveFact,
	Trend,
} from "./ownerLetter.ts";
import { getFormatted } from "../team/getFormatted.ts";

// Same as updateOwnerMood, in millions of dollars
const EXPECTED_PROFIT = 15;
const SECURE_TOTAL = 2;
const SHAKY_TOTAL = 0;

type Record3 = { won: number; lost: number; tied: number };

// Matches the en dash records the interface shows
const recordText = ({ won, lost, tied }: Record3) =>
	tied > 0 ? `${won}–${lost}–${tied}` : `${won}–${lost}`;

const winShare = ({ won, lost, tied }: Record3) =>
	(won + tied / 2) / Math.max(1, won + lost + tied);

const trendOf = (now: Record3, before: Record3): Trend => {
	const diff = winShare(now) - winShare(before);
	return diff > 0 ? "up" : diff < 0 ? "down" : "same";
};

const previousSeason = async (now: Record3) => {
	const before = await idb.cache.teamSeasons.indexGet(
		"teamSeasonsByTidSeason",
		[g.get("userTid"), g.get("season") - 1],
	);
	if (!before || before.won + before.lost + before.tied === 0) {
		return undefined;
	}
	return { record: recordText(before), trend: trendOf(now, before) };
};

const playoffPhrase = async (roundsWon: number) => {
	const numRounds = g.get("numGamesPlayoffSeries", "current").length;
	if (roundsWon < 0) {
		return "missed the playoffs";
	}
	if (roundsWon === numRounds) {
		return "won the championship";
	}
	if (roundsWon === numRounds - 1) {
		return "lost in the championship game";
	}
	const playoffsByConf = await getPlayoffsByConf(g.get("season"));
	return `lost in the ${helpers.playoffRoundName(roundsWon, numRounds, playoffsByConf)}`;
};

const restingStanding = (total: number): JobStanding => {
	if (total < SHAKY_TOTAL) {
		return "shaky";
	}
	return total >= SECURE_TOTAL ? "secure" : "safe";
};

const jobStanding = (
	total: number,
	deltas: OwnerMood,
	firedTotal: number = FIRED_TOTAL,
): JobStanding => {
	if (g.get("season") < g.get("gracePeriodEnd")) {
		return "grace";
	}
	if (g.get("godMode")) {
		return "godMode";
	}
	const change = deltas.wins + deltas.playoffs + deltas.money;
	if (total + change < firedTotal) {
		return "lastChance";
	}
	if (total + 2 * change < firedTotal) {
		return "warning";
	}
	return restingStanding(total);
};

const moneyFacts = (profit: number) => {
	const expected = (EXPECTED_PROFIT * g.get("salaryCap")) / SALARY_CAP_SCALE;
	const budget = g.get("budget");
	return {
		profit: budget ? helpers.formatCurrency(Math.abs(profit), "M") : undefined,
		profitAmount: profit,
		expectedProfit: helpers.formatCurrency(expected, "M"),
		expectedAmount: expected,
	};
};

type SeasonNumbers = { won: number; playoffRoundsWon: number };

// Payroll is kept in thousands of dollars and the letter speaks in millions
const payrollText = (thousands: number) =>
	helpers.formatCurrency(thousands / 1000, "M");

const amountText = (kind: OwnerObjective["kind"], amount: number) => {
	switch (kind) {
		case "payroll":
			return payrollText(amount);
		case "profit":
			return helpers.formatCurrency(Math.abs(amount), "M");
		default:
			return String(amount);
	}
};

const fallbackActual = (
	kind: OwnerObjective["kind"],
	season: SeasonNumbers,
	payroll: number,
) => {
	const figures: Partial<Record<OwnerObjective["kind"], number>> = {
		wins: season.won,
		playoffRounds: season.playoffRoundsWon,
		payroll,
	};
	return figures[kind] ?? 0;
};

// The judged figure is the season's own, and a row judged before objectives recorded it falls back to the numbers the letter already has
const actualOf = (
	objective: OwnerObjective,
	season: SeasonNumbers,
	payroll: number,
) => {
	if (objective.kind === "keepPlayer") {
		return objective.met ? 1 : 0;
	}
	return objective.actual ?? fallbackActual(objective.kind, season, payroll);
};

type JudgedObjective = OwnerObjective & { met: boolean };

const kindExtras = (o: JudgedObjective, target: number, numRounds: number) => {
	if (o.kind === "playoffRounds") {
		return {
			afterRebuild: o.afterRebuild === true,
			titleGame: target > 0 && target === numRounds - 1,
		};
	}
	return o.kind === "keepPlayer" ? { name: o.name } : {};
};

const factOf = (
	o: JudgedObjective,
	actual: number,
	numRounds: number,
): ObjectiveFact => {
	const target = o.kind === "keepPlayer" ? 1 : o.target;
	return {
		kind: o.kind,
		met: o.met,
		target,
		actual,
		targetText: amountText(o.kind, target),
		actualText: amountText(o.kind, actual),
		...kindExtras(o, target, numRounds),
	};
};

// Only objectives that were judged reach the letter
const objectiveFacts = async (
	teamSeason: TeamSeason | undefined,
	season: SeasonNumbers,
): Promise<ObjectiveFact[]> => {
	if (!teamSeason?.ownerObjectives) {
		return [];
	}
	const payroll = await seasonPayroll(teamSeason);
	const numRounds = g.get("numGamesPlayoffSeries", "current").length;
	return teamSeason.ownerObjectives.flatMap((o) =>
		o.met === undefined
			? []
			: [factOf({ ...o, met: o.met }, actualOf(o, season, payroll), numRounds)],
	);
};

type SeasonAttrs = Record3 & SeasonNumbers & { profit: number };

const seasonFacts = async (s: SeasonAttrs) => ({
	record: recordText(s),
	previous: await previousSeason(s),
	playoffs: await playoffPhrase(s.playoffRoundsWon),
	madePlayoffs: s.playoffRoundsWon >= 0,
	champion:
		s.playoffRoundsWon === g.get("numGamesPlayoffSeries", "current").length,
	...moneyFacts(s.profit),
});

const loadUserSeason = () =>
	getFormatted({
		seasonAttrs: ["won", "lost", "tied", "playoffRoundsWon", "profit"],
		season: g.get("season"),
		tid: g.get("userTid"),
	});

export const letterFacts = async (
	total: number,
	deltas: OwnerMood,
	firedTotal: number = FIRED_TOTAL,
): Promise<LetterFacts | undefined> => {
	const t = await loadUserSeason();
	if (!t) {
		return undefined;
	}
	const s = t.seasonAttrs;
	return {
		...(await seasonFacts(s)),
		deltas,
		objectives: await objectiveFacts(await userTeamSeason(), s),
		standing: jobStanding(total, deltas, firedTotal),
		graceEnds: g.get("gracePeriodEnd"),
	};
};
