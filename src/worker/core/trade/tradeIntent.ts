import type { DraftPick } from "../../../common/types/draft.ts";
import type { Phase } from "../../../common/types/phase.ts";
import type { Team } from "../../../common/types/team.ts";
import type { TradeTeams } from "../../../common/types/trade.ts";
import type { ExecutiveKnobs } from "../executive/index.ts";
import {
	getStrategyFactor,
	isFutureDraft,
} from "../team/valueChange/strategy.ts";

export type IntentTeam = {
	strategy: Team["strategy"];
	knobs?: Pick<ExecutiveKnobs, "strategyWeight" | "pickValueMultiplier">;
};

// The strategy factors are gentle because they price assets. As weights on what to offer and what to ask for they need an exponent to show, a larger one for ages, whose factors stay within a tenth of 1.
const PICK_SHARPNESS = 8;
const AGE_SHARPNESS = 10;
export const CROSS_SHARE = 0.9;
export const HOLD_SHARPNESS = 2;
const PLAYER_ONLY_SHARE = 0.7;
export const ASK_PICK_SHARE = 0.3;
const FIRST_ROUND = 1;
// The same age the trade valuation gives a draft pick
const PICK_AGE = 20;

// Since the 2011 labor deal only the 2022 Browns owed three future firsts at once. The Rams, Broncos, Seahawks, Texans and Bears all stopped at two.
export const MAX_FUTURE_FIRSTS_OWED = 2;

export const isFuturePick = (
	dp: Pick<DraftPick, "season">,
	season: number,
	phase: Phase,
) => isFutureDraft(dp.season, season, phase);

// How a team prices an asset against the market, the same factor its trade valuation applies
export const playerLean = (team: IntentTeam, age: number) =>
	getStrategyFactor(
		team.strategy,
		{ age },
		false,
		team.knobs?.strategyWeight ?? 1,
	);

export const pickLean = (team: IntentTeam, futurePick: boolean) =>
	getStrategyFactor(
		team.strategy,
		{ age: PICK_AGE },
		futurePick,
		team.knobs?.strategyWeight ?? 1,
	) * (team.knobs?.pickValueMultiplier ?? 1);

// An asset a team prices below the market is one it is glad to move, and one it prices above is one it goes after
export const sellPickWeight = (lean: number) => lean ** -PICK_SHARPNESS;
export const wantPickWeight = (lean: number) => lean ** PICK_SHARPNESS;
export const sellPlayerWeight = (lean: number) => lean ** -AGE_SHARPNESS;
export const wantPlayerWeight = (lean: number) => lean ** AGE_SHARPNESS;

// How one asset sits between the team that owns it and the team that would get it
export type Flow = { sell: number; want: number };

export const pickFlow = (
	from: IntentTeam,
	to: IntentTeam,
	futurePick: boolean,
): Flow => ({
	sell: sellPickWeight(pickLean(from, futurePick)),
	want: wantPickWeight(pickLean(to, futurePick)),
});

export const playerFlow = (
	from: IntentTeam,
	to: IntentTeam,
	age: number,
): Flow => ({
	sell: sellPlayerWeight(playerLean(from, age)),
	want: wantPlayerWeight(playerLean(to, age)),
});

// The team that opens a deal follows its own lean in full, and the other team's lean can only hold an asset back. Without that cap two rebuilders would swap firsts as often as a contender sends one to a rebuilder.
export const offerWeight = ({ sell, want }: Flow) => sell * Math.min(1, want);
export const askWeight = ({ sell, want }: Flow) => want * Math.min(1, sell);

// The chance that an asset may be added to balance a deal, which takes an owner glad to move it and a receiver glad to have it. Neither GM asked for these assets, so the bar is higher than for the ones that open the deal.
export const availability = ({ sell, want }: Flow) =>
	(Math.min(1, sell) * Math.min(1, want)) ** HOLD_SHARPNESS;

// A contender looks for a rebuilding partner and a rebuilder for a contender, because each has what the other is after. The side with fewer teams looks across this often, and the side with more only as often as there are partners to go around. Every team is then approached about equally often, so a lone rebuilder among contenders does not become the hub of every trade.
export const crossShare = (same: number, across: number) =>
	across === 0 ? 0 : CROSS_SHARE * Math.min(1, across / (same + 1));

// One weight per candidate partner, in the order given
export const partnerWeights = (
	own: IntentTeam,
	others: readonly IntentTeam[],
) => {
	const isAcross = (other: IntentTeam) => other.strategy !== own.strategy;
	const across = others.filter(isAcross).length;
	const same = others.length - across;
	const share = same === 0 ? 1 : crossShare(same, across);
	return others.map((other) =>
		isAcross(other) ? share / across : (1 - share) / same,
	);
};

// Cumulative thresholds for one uniform draw. A pick weight of 1 gives back the 0.7 and 0.85 the engine always used.
export const offerThresholds = (pickWeight: number) => {
	const picks = (1 - PLAYER_ONLY_SHARE) * pickWeight;
	const total = PLAYER_ONLY_SHARE + picks;
	return {
		playerOnly: PLAYER_ONLY_SHARE / total,
		pickOnly: (PLAYER_ONLY_SHARE + picks / 2) / total,
	};
};

export const askPickShare = (pickWeight: number) => {
	const picks = ASK_PICK_SHARE * pickWeight;
	return picks / (1 - ASK_PICK_SHARE + picks);
};

type OwedPick = Pick<DraftPick, "dpid" | "tid" | "originalTid" | "round">;

const isOwnFirst = (dp: OwedPick, tid: number) =>
	dp.round === FIRST_ROUND && dp.originalTid === tid;

export const firstsOwed = (picks: readonly OwedPick[], tid: number) =>
	picks.filter((dp) => isOwnFirst(dp, tid) && dp.tid !== tid).length;

const afterTrade = (picks: readonly OwedPick[], teams: TradeTeams) =>
	picks.map((dp) => {
		const from = teams.findIndex((t) => t.dpids.includes(dp.dpid));
		return from < 0 ? dp : { ...dp, tid: teams[1 - from]!.tid };
	});

// A team already past the limit, in a league saved before the rule, may still trade as long as it does not owe more. bound says which teams the rule holds for, which leaves out a team the user runs.
export const breaksPickStock = (
	picks: readonly OwedPick[],
	teams: TradeTeams,
	bound: (tid: number) => boolean = () => true,
) => {
	const after = afterTrade(picks, teams);
	return teams.some(({ tid }) => {
		const owed = firstsOwed(after, tid);
		return (
			bound(tid) &&
			owed > MAX_FUTURE_FIRSTS_OWED &&
			owed > firstsOwed(picks, tid)
		);
	});
};

// The own firsts a team may not add to a deal, because it already owes the limit
export const lockedFirsts = (picks: readonly OwedPick[], tid: number) =>
	firstsOwed(picks, tid) < MAX_FUTURE_FIRSTS_OWED
		? []
		: picks
				.filter((dp) => isOwnFirst(dp, tid) && dp.tid === tid)
				.map((dp) => dp.dpid);
