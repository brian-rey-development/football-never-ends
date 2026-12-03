import { rangeFromTuple } from "@fne/kernel";
import { UNKNOWN_RATING_TEXT } from "../../../common/ratingRange.ts";
import { rangeLabel } from "@fne/football";
import { copy, fill } from "../../copy.ts";

type OfferPlayer = {
	age: number;
	contract: { amount: number; exp: number };
	ratings: {
		pos: string;
		ovr: number;
		ovrRange?: readonly [number, number];
	};
};

// Same scale as the trade screen's range bars, so a player reads the same before and after Negotiate. A player with no scouted range shows none, never the estimate alone
const abilityText = (
	ovr: number | undefined,
	range: readonly [number, number] | undefined,
) => {
	const scouted = rangeFromTuple(ovr, range);
	return scouted ? rangeLabel(scouted) : UNKNOWN_RATING_TEXT;
};

export const playerParts = (
	p: OfferPlayer,
	moneyMillions: (millions: number) => string,
) => [
	p.ratings.pos,
	fill(copy.trade.offers.player.age, { age: p.age }),
	abilityText(p.ratings.ovr, p.ratings.ovrRange),
	fill(copy.trade.deal.contractLine, {
		amount: moneyMillions(p.contract.amount),
		exp: p.contract.exp,
	}),
];

type SeasonStats = { gp?: number; keyStats?: string };

export const productionLine = (stats: SeasonStats) =>
	!stats.gp
		? copy.trade.offers.player.noGames
		: [
				fill(copy.trade.offers.player.games, { games: stats.gp }),
				stats.keyStats,
			]
				.filter(Boolean)
				.join(", ");
