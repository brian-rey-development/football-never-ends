import type { PlayerInjury } from "@fne/football";
import g from "../../../util/g.ts";
import type { TeamTraits } from "../../executive/index.ts";
import {
	getContractsFactor,
	getStrategyFactor,
	isFutureDraft,
} from "./strategy.ts";
import { valueToTradeValue } from "./tradeValue.ts";
import type { Asset, Side } from "./types.ts";

const DRAFTED_ENDOWMENT_EXPONENT = 2;

// Picks are scaled on both sides. Players are scaled by position when they come in and by endowment when they go out, doubled in log space for players this GM drafted.
const getTraitMultiplier = (asset: Asset, side: Side, team: TeamTraits) => {
	const { knobs } = team;
	if (asset.type === "pick") {
		return knobs.pickValueMultiplier;
	}
	if (side === "add") {
		return asset.positionGroup
			? knobs.positionalMultiplier[asset.positionGroup]
			: 1;
	}
	return asset.draftedByGm
		? knobs.endowmentMultiplier ** DRAFTED_ENDOWMENT_EXPONENT
		: knobs.endowmentMultiplier;
};

// Like the fudge factor, a multiplier only makes sense on a positive asset
const applyTraitMultiplier = (
	tradeValue: number,
	asset: Asset,
	side: Side,
	team: TeamTraits | undefined,
) => {
	if (tradeValue <= 0 || !team) {
		return tradeValue;
	}
	const multiplier = getTraitMultiplier(asset, side, team);
	return multiplier === 1 ? tradeValue : tradeValue * multiplier;
};

const normalizeForInjury = (value: number, injury: PlayerInjury) =>
	injury.gamesRemaining > 75
		? value - value * 0.75
		: value - (value * injury.gamesRemaining) / 100;

type SumContext = {
	strategy: string;
	side: Side;
	season: number;
	phase: number;
	weight: number;
	contractsFactor: number;
	includeInjuries: boolean;
};

const getSumContext = (
	strategy: string,
	tid: number,
	side: Side,
	teamTraits: TeamTraits | undefined,
): SumContext => ({
	strategy,
	side,
	season: g.get("season"),
	phase: g.get("phase"),
	weight: teamTraits?.knobs.strategyWeight ?? 1,
	contractsFactor: getContractsFactor(
		strategy,
		teamTraits?.knobs.contractsFactorScale ?? 1,
	),
	includeInjuries: side === "add" && tid !== g.get("userTid"),
});

const getDiscountedValue = (p: Asset, ctx: SumContext) => {
	const futurePick =
		p.type === "pick" && isFutureDraft(p.draftYear, ctx.season, ctx.phase);

	// These factors don't make sense for negative value players!!!
	const value =
		p.value * getStrategyFactor(ctx.strategy, p, futurePick, ctx.weight);
	return ctx.includeInjuries ? normalizeForInjury(value, p.injury) : value;
};

const getAdjustedValue = (p: Asset, ctx: SumContext) => {
	let value = getDiscountedValue(p, ctx);

	// Really bad players will just get no PT, but don't to count them as 0 because then AI thinks it can't find a trade
	if (value < 0) {
		value /= 20;
	}

	value += ctx.contractsFactor * p.contractValue;

	// if a player was just drafted and can be released, they shouldn't have negative value
	return p.type === "player" && p.justDrafted ? Math.max(0, value) : value;
};

export const sumValues = (
	players: Asset[],
	strategy: string,
	tid: number,
	side: Side,
	teamTraits?: TeamTraits,
) => {
	if (players.length === 0) {
		return 0;
	}

	const ctx = getSumContext(strategy, tid, side, teamTraits);
	return players.reduce((memo, p) => {
		const tradeValue = valueToTradeValue(getAdjustedValue(p, ctx));
		return memo + applyTraitMultiplier(tradeValue, p, side, teamTraits);
	}, 0);
};
