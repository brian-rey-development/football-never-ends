import { PHASE } from "../../../../common/constants.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import type { QuoteFacts } from "../text/quotes/generate.ts";

const NUMBER_WORDS: readonly string[] = ["one", "two", "three", "four", "five"];

const ORDINAL_WORDS: readonly string[] = [
	"first",
	"second",
	"third",
	"fourth",
	"fifth",
	"sixth",
	"seventh",
	"eighth",
	"ninth",
	"tenth",
];

const DEADLINE_POSITIONS: readonly string[] = [
	"QB",
	"RB",
	"WR",
	"TE",
	"OL",
	"DL",
	"LB",
	"CB",
	"S",
];

const RECORD_PHASES: ReadonlySet<Phase> = new Set([
	PHASE.REGULAR_SEASON,
	PHASE.AFTER_TRADE_DEADLINE,
]);

export type RecordLine = { won: number; lost: number; tied?: number };

export type PlayerName = { firstName: string; lastName: string };

export type PlayerLine = PlayerName & { pos: string; age: number };

export type TradeAsset =
	| {
			kind: "player";
			name: { first: string; last: string };
			pos: string;
			age: number;
			value: number;
	  }
	| { kind: "pick"; round: number; season: number | string };

export const recordText = ({ won, lost, tied = 0 }: RecordLine) =>
	tied > 0 ? `${won}-${lost}-${tied}` : `${won}-${lost}`;

const gamesPlayed = ({ won, lost, tied = 0 }: RecordLine) => won + lost + tied;

type TeamInput = {
	phase: Phase;
	season: number;
	region: string;
	current?: RecordLine;
	lastSeason?: RecordLine;
	final?: boolean;
};

const showsCurrent = (i: TeamInput) =>
	i.current !== undefined &&
	(i.final === true ||
		(RECORD_PHASES.has(i.phase) && gamesPlayed(i.current) >= 1));

export const teamFacts = (i: TeamInput): QuoteFacts => ({
	teamRegion: i.region,
	...(showsCurrent(i) ? { record: recordText(i.current!) } : {}),
	...(i.lastSeason === undefined
		? {}
		: { recordLastSeason: recordText(i.lastSeason) }),
});

export const playerFacts = (p: PlayerLine): QuoteFacts => ({
	playerName: `${p.firstName} ${p.lastName}`,
	playerLastName: p.lastName,
	playerAge: String(p.age),
	position: p.pos,
});

const wordFor = (words: readonly string[], n: number) => words[n - 1];

const pickFacts = (
	pick: Extract<TradeAsset, { kind: "pick" }>,
): QuoteFacts => ({
	round: wordFor(ORDINAL_WORDS, pick.round)!,
	pickSeason: String(pick.season),
});

const isUsablePick = (
	asset: TradeAsset,
): asset is Extract<TradeAsset, { kind: "pick" }> =>
	asset.kind === "pick" &&
	typeof asset.season === "number" &&
	wordFor(ORDINAL_WORDS, asset.round) !== undefined;

const earliestPick = (assets: readonly TradeAsset[]) =>
	assets.filter(isUsablePick).toSorted((a, b) => a.round - b.round)[0];

const bestPlayer = (assets: readonly TradeAsset[]) =>
	assets
		.filter(
			(asset): asset is Extract<TradeAsset, { kind: "player" }> =>
				asset.kind === "player",
		)
		.toSorted((a, b) => b.value - a.value)[0];

type TradeInput = {
	received: readonly TradeAsset[];
	sent: readonly TradeAsset[];
	partnerRegion: string;
	partnerGm?: PlayerName;
};

export const tradeFacts = (i: TradeInput): QuoteFacts => {
	const best = bestPlayer(i.received);
	const pick = earliestPick(i.sent);
	return {
		partnerRegion: i.partnerRegion,
		...(best === undefined
			? {}
			: playerFacts({
					firstName: best.name.first,
					lastName: best.name.last,
					pos: best.pos,
					age: best.age,
				})),
		...(pick === undefined ? {} : pickFacts(pick)),
		...(i.partnerGm === undefined
			? {}
			: {
					partnerGmFirst: i.partnerGm.firstName,
					partnerGmLast: i.partnerGm.lastName,
				}),
	};
};

export const draftFacts = (i: {
	player: PlayerLine;
	round: number;
	pickNumber: number;
	season: number;
}): QuoteFacts => {
	const round = wordFor(ORDINAL_WORDS, i.round);
	return {
		...playerFacts(i.player),
		...(round === undefined ? {} : { round }),
		pickNumber: String(i.pickNumber),
		pickSeason: String(i.season),
	};
};

export const signingFacts = (i: {
	player: PlayerLine;
	contractYears: number;
}): QuoteFacts => {
	const years = wordFor(NUMBER_WORDS, i.contractYears);
	return {
		...playerFacts(i.player),
		...(years === undefined ? {} : { contractYears: years }),
	};
};

const weakestPosition = (roster: readonly { pos: string; ovr: number }[]) => {
	let weakest: { pos: string; best: number } | undefined;
	for (const pos of DEADLINE_POSITIONS) {
		const ovrs = roster.filter((p) => p.pos === pos).map((p) => p.ovr);
		const best = Math.max(...ovrs);
		if (ovrs.length > 0 && (weakest === undefined || best < weakest.best)) {
			weakest = { pos, best };
		}
	}
	return weakest?.pos;
};

export const deadlineFacts = (i: {
	roster: readonly { pos: string; ovr: number }[];
}): QuoteFacts => {
	const position = weakestPosition(i.roster);
	return position === undefined ? {} : { position };
};

export const aftermathFacts = (i: {
	playerName: string;
	lastName: string;
	phrase: string;
}): QuoteFacts => ({
	aftermath: i.phrase,
	playerName: i.playerName,
	playerLastName: i.lastName,
});

const ACRONYM = /^[A-Z]{2,}$/;

export const injuryPhrase = (type: string) =>
	`the ${type
		.split(/\s+/)
		.filter((word) => word.length > 0)
		.map((word) => (ACRONYM.test(word) ? word : word.toLowerCase()))
		.join(" ")}`;
