import { clamp, last } from "@fne/kernel";
import type { Player, PlayerWithoutKey } from "../../../common/types/player.ts";
import { DEFAULT_LEVEL } from "@fne/football";
import {
	asRecord,
	exactEstimate,
	PUBLIC_TID,
	MAX_RATING,
	MIN_RATING,
} from "@fne/football/scouting";
import { estimateRatings } from "../scouting/estimate/liveEstimator.ts";
import { isFuzzDisabled } from "../scouting/estimate/fuzz.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import { productionTerm } from "./productionTerm.ts";
import type { RatingsEstimate } from "@fne/football/scouting";
import {
	getScoutingLevel,
	loadScoutingLevels,
} from "../scouting/estimate/levels.ts";
import updateOvrMeanStd from "./updateOvrMeanStd.ts";
import { valueFromOvrPot } from "./value.ts";

export type Perception = {
	ovr: number;
	pot: number;
	ovrs: Record<string, number> | undefined;
	ratings: Record<string, number>;
	value: number;
	valueNoPot: number;
};

type PerceptionOptions = {
	// Position-specific ovrs are the expensive part of an estimate, so skip them unless team ovr is needed
	ovrs?: boolean;
};

const exactPerception = (p: Player): Perception => {
	const row = last(p.ratings);
	return {
		ovr: row.ovr,
		pot: row.pot,
		ovrs: row.ovrs,
		ratings: asRecord(row),
		value: p.value,
		valueNoPot: p.valueNoPot,
	};
};

// Whether the team already owns a player changes how well it knows him, so it is part of the key. Without it, a player traded to the team would keep the opinion the previous team had of him.
const getKey = (tid: number, p: Player) => `${tid}:${p.pid}:${p.tid === tid}`;

type ValueOptions = { ovrMean: number; ovrStd: number };

const perceivedFromEstimate = (
	p: Player,
	estimate: RatingsEstimate,
	valueOptions: ValueOptions,
): Perception => ({
	ovr: estimate.ovr,
	pot: estimate.pot,
	ovrs: estimate.ovrs,
	ratings: estimate.ratings,
	value: valueFromOvrPot(p, estimate, valueOptions),
	valueNoPot: valueFromOvrPot(p, estimate, { ...valueOptions, noPot: true }),
});

const PERCEPTION_ESTIMATE_OPTIONS = {
	intervals: false,
	pots: false,
	purpose: "ai",
} as const;

const estimatePerception = (
	tid: number,
	p: Player,
	ovrs: boolean,
	valueOptions: ValueOptions,
): Perception => {
	const options = { ...PERCEPTION_ESTIMATE_OPTIONS, ovrs };
	const level = getScoutingLevel(tid);
	const estimate = estimateRatings(p, last(p.ratings), tid, level, options);
	return perceivedFromEstimate(p, estimate, valueOptions);
};

// The standard deviation of the team's error in ovr for this player. It costs a sensitivity probe per rating, so it is separate from the perception and only worked out for the few players a caller asks about.
const estimateOvrSd = (tid: number, p: Player) => {
	const estimate = estimateRatings(
		p,
		last(p.ratings),
		tid,
		getScoutingLevel(tid),
		{ ovrs: false, purpose: "ai" },
	);
	return estimate.ovrSd ?? 0;
};

// Memoizes by key. Ratings do not change during one operation (a draft, a trade search, a day of free agency), so each (team, player) pair is computed once and reused.
const memoizeByTeamAndPlayer = <T>(compute: (tid: number, p: Player) => T) => {
	const cache = new Map<string, T>();
	return (tid: number, p: Player): T => {
		const key = getKey(tid, p);
		const cached = cache.get(key);
		if (cached !== undefined) {
			return cached;
		}

		const computed = compute(tid, p);
		cache.set(key, computed);
		return computed;
	};
};

// What one team believes about a player. The scouting level of every perspective must already be loaded.
export const createTeamPerception = (
	ovrMean: number,
	ovrStd: number,
	{ ovrs = true }: PerceptionOptions = {},
) => {
	const valueOptions = { ovrMean, ovrStd };
	const memoizedPerception = memoizeByTeamAndPlayer((tid, p) =>
		estimatePerception(tid, p, ovrs, valueOptions),
	);
	const perceive = (tid: number, p: Player): Perception =>
		isFuzzDisabled() ? exactPerception(p) : memoizedPerception(tid, p);

	const memoizedOvrSd = memoizeByTeamAndPlayer(estimateOvrSd);
	const ovrSd = (tid: number, p: Player) =>
		isFuzzDisabled() ? 0 : memoizedOvrSd(tid, p);

	return Object.assign(perceive, { ovrSd });
};

// Gets everything a perception needs that is asynchronous, for the teams that will be doing the perceiving
export const loadTeamPerception = async (
	tids: number[],
	options?: PerceptionOptions,
) => {
	await updateOvrMeanStd();
	await loadScoutingLevels(tids);
	return createTeamPerception(local.playerOvrMean, local.playerOvrStd, options);
};

const CONSENSUS_OPTIONS = {
	ovrs: false,
	intervals: false,
	purpose: "ai",
} as const;

const clampRating = (x: number) => clamp(x, MIN_RATING, MAX_RATING);

const shiftRange = (
	range: [number, number] | undefined,
	by: number,
): [number, number] | undefined =>
	range && [clampRating(range[0] + by), clampRating(range[1] + by)];

// Estimates are cached and shared, so the term goes onto a copy. A range moves with its estimate by the shift that was applied to it.
const withProductionTerm = (
	estimate: RatingsEstimate,
	term: number,
): RatingsEstimate => {
	if (term === 0) {
		return estimate;
	}
	const ovr = clampRating(estimate.ovr + term);
	const pot = Math.max(ovr, clampRating(estimate.pot + term));
	return {
		...estimate,
		ovr,
		pot,
		ovrRange: shiftRange(estimate.ovrRange, ovr - estimate.ovr),
		potRange: shiftRange(estimate.potRange, pot - estimate.pot),
	};
};

// The market view rule. What the league as a whole believes about a player is public information, like media draft rankings and the asks agents publish, so a user may read a noisy public potential out of a contract ask. It is an estimate made from public knowledge only (PUBLIC_TID at the default budget, no reports, no own-team knowledge), so it carries its own error at public precision, and it is the truth only when estimates are exact. The user's error is nested in it (the user's team sees what the market sees and adds its own work), and every AI team's is drawn independently of it. Contract asks, contract lengths, moods and the market's pick values all follow it. A "market view" range in the UI can come from getConsensusEstimate with intervals. A player with a college record also carries the public read of his production (productionTerm), which a team's own perception never reads.
export const getConsensusEstimate = (
	p: PlayerWithoutKey,
	options: { intervals?: boolean } = {},
) => {
	if (isFuzzDisabled()) {
		return exactEstimate(last(p.ratings));
	}

	const estimate = estimateRatings(
		p,
		last(p.ratings),
		PUBLIC_TID,
		DEFAULT_LEVEL,
		{
			...CONSENSUS_OPTIONS,
			intervals: options.intervals ?? CONSENSUS_OPTIONS.intervals,
		},
	);
	return withProductionTerm(estimate, productionTerm(p, g.get("season")));
};

// Needs the league ovr mean and std, which updateOvrMeanStd keeps.
export const getConsensusValue = (p: PlayerWithoutKey, noPot?: boolean) => {
	if (isFuzzDisabled()) {
		return noPot ? p.valueNoPot : p.value;
	}

	return valueFromOvrPot(p, getConsensusEstimate(p), {
		ovrMean: local.playerOvrMean,
		ovrStd: local.playerOvrStd,
		noPot,
	});
};
