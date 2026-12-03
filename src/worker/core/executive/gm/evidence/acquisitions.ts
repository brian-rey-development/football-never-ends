import { mean, sum } from "@fne/kernel";
import type {
	EvidenceInput,
	EvidenceMetric,
	EvidenceTrade,
} from "../../../../../common/executiveEvidenceTypes.ts";

const FIRST_ROUND = 1;

const countPicks = (
	trades: EvidenceTrade[],
	side: "sent" | "received",
	onlyFirsts: boolean,
): number =>
	sum(
		trades.map(
			(trade) =>
				trade[side].filter(
					(asset) =>
						asset.kind === "pick" &&
						(!onlyFirsts || asset.round === FIRST_ROUND),
				).length,
		),
	);

export const avgAgeAcquired = (input: EvidenceInput): EvidenceMetric => {
	const tradedAges = input.trades.flatMap((trade) =>
		trade.received.flatMap((asset) =>
			asset.kind === "player" ? [asset.age] : [],
		),
	);
	const ages = [...tradedAges, ...input.signings.map((s) => s.age)];
	const value = mean(ages) ?? null;
	return { key: "avgAgeAcquired", value, base: ages.length };
};

export const pickFlow = (input: EvidenceInput): EvidenceMetric[] => {
	const base = input.trades.length;
	const firstsSent = countPicks(input.trades, "sent", true);
	const firstsReceived = countPicks(input.trades, "received", true);
	const picksNet =
		countPicks(input.trades, "received", false) -
		countPicks(input.trades, "sent", false);
	return [
		{ key: "firstsSent", value: firstsSent, base },
		{ key: "firstsReceived", value: firstsReceived, base },
		{ key: "picksNet", value: picksNet, base },
	];
};

export const tradesPerSeason = (input: EvidenceInput): EvidenceMetric => ({
	key: "tradesPerSeason",
	value: input.trades.length / Math.max(1, input.tenureSeasons),
	base: input.trades.length,
});
