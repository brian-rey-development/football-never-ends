import type { RosterPlayer, RosterTrend, PlayerRatings } from "@fne/football";
import type { RatingsEstimate } from "@fne/football/scouting";
import { helpers } from "../../../common/helpers.ts";
import type { Player } from "../../../common/types/player.ts";
import {
	capSavingsOnRelease,
	deadMoneyOnRelease,
	guaranteesSomething,
} from "../../../common/contractGuarantees.ts";
import { getCurrentContract } from "../../../common/contracts.ts";
import {
	getContractForRelease,
	getContractSummaryOrThrow,
} from "../../core/contract/index.ts";
import g from "../../util/g.ts";
import { getContractStartSeason } from "../../util/getContractStartSeason.ts";
import { getPayrollSeason } from "../../util/getPayrollSeason.ts";
import { ovrEstimate, potEstimate } from "../footballProfile/estimates.ts";
import { seasonStats } from "./stats.ts";
import { getUserEstimate } from "../../core/scouting/estimate/levels.ts";
import isUntradable from "../../core/trade/isUntradable.ts";

const ESTIMATE_ONLY = { ovrs: false, intervals: false };
// Smaller year to year moves sit inside scouting noise, so they read as flat
const TREND_THRESHOLD = 3;

const trendOf = (p: Player, now: RatingsEstimate): RosterTrend | undefined => {
	const season = g.get("season");
	const before = p.ratings.findLast((row) => row.season < season);
	if (!before) {
		return undefined;
	}
	const delta = now.ovr - getUserEstimate(p, before, ESTIMATE_ONLY).ovr;
	if (Math.abs(delta) < TREND_THRESHOLD) {
		return "flat";
	}
	return delta > 0 ? "up" : "down";
};

const draftText = ({ draft }: Player) =>
	draft.round > 0
		? `${draft.year} round ${draft.round}, pick ${draft.pick}`
		: `${draft.year} undrafted`;

const yearsWithTeam = (p: Player) =>
	new Set(
		p.stats
			.filter((row) => row.tid === p.tid && !row.playoffs)
			.map((row) => row.season),
	).size;

const availability = (p: Player, season: number) => ({
	injury:
		p.injury.gamesRemaining > 0
			? { type: p.injury.type, gamesRemaining: p.injury.gamesRemaining }
			: undefined,
	gamesMissed: p.injuries
		.filter((injury) => injury.season === season)
		.reduce((sum, injury) => sum + injury.games, 0),
	careerInjuries: p.injuries.length,
});

const tradeStatus = (p: Player) => {
	const status = isUntradable(p);
	return {
		untradable: status.untradable,
		untradableMsg: status.untradableMsg ?? "",
	};
};

const releaseCost = (p: Player) => {
	const contract = getCurrentContract(p);
	if (!contract) {
		return { deadMoney: 0, capSavings: 0 };
	}
	const asReleased = getContractForRelease(contract);
	const startSeason = getContractStartSeason();
	return {
		deadMoney: deadMoneyOnRelease(asReleased, startSeason),
		capSavings: capSavingsOnRelease(asReleased, getPayrollSeason()),
	};
};

// A drafted player is only free to cut while none of his rookie contract is guaranteed, which is what release does
const freeToCut = (
	p: Player,
	contract: ReturnType<typeof getContractSummaryOrThrow>,
	season: number,
) => {
	const current = getCurrentContract(p);
	return (
		helpers.justDrafted({ draft: p.draft, contract }, g.get("phase"), season) &&
		(current === undefined || !guaranteesSomething(current))
	);
};

export const rosterRow = (
	p: Player,
	estimate: RatingsEstimate,
): RosterPlayer => {
	const row = p.ratings.at(-1) as PlayerRatings;
	const season = g.get("season");
	const contract = getContractSummaryOrThrow(p);
	return {
		pid: p.pid,
		name: `${p.firstName} ${p.lastName}`,
		pos: row.pos,
		jerseyNumber: p.jerseyNumber,
		imgURL: p.imgURL || undefined,
		face: p.imgURL ? undefined : p.face,
		age: season - p.born.year,
		ovr: ovrEstimate(estimate),
		pot: potEstimate(estimate),
		trend: trendOf(p, estimate),
		salary: contract.amount,
		exp: contract.exp,
		yearsWithTeam: yearsWithTeam(p),
		draft: draftText(p),
		...availability(p, season),
		...seasonStats(p, row.pos, season),
		watch: (p.watch ?? 0) > 0,
		...tradeStatus(p),
		justDrafted: freeToCut(p, contract, season),
		...releaseCost(p),
	};
};
