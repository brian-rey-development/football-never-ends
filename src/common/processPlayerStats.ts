import {
	ADVANCED_DERIVED_STATS,
	ADVANCED_RAW_STATS,
	ADVANCED_RAW_STAT_SET,
	COMPUTED_PLAYER_STATS,
	playerStats,
	qbRat,
} from "@fne/football";
import { countText } from "./countText.ts";
import { helpers } from "./helpers.ts";
import { defaultGameAttributes } from "./defaultGameAttributes.ts";
import type { GameAttributesLeague } from "./types/gameAttributes.ts";
import type { PlayerStatAttr, PlayerStatsPlus } from "./types/playerFormat.ts";
import type { PlayerStatsToProcess } from "./types/player.ts";

type ProcessedStatValue<Stat extends string> = Stat extends PlayerStatAttr
	? PlayerStatsPlus[Stat]
	: number | string | undefined;

// Stat names outside the football definitions (such as "won" on award rows) have no type to look up
export type ProcessedPlayerStats<Stat extends string = PlayerStatAttr> = {
	[S in Exclude<Stat, "playoffs">]: ProcessedStatValue<S>;
} & {
	playoffs: boolean | undefined;
	hasTot?: true;
};

// How processPlayerStats reads any of its input shapes, by stat name
export type StatRow = Readonly<
	Record<(typeof playerStats.raw)[number] | "season", number>
> & {
	readonly hasTot?: true;
	readonly playoffs?: boolean;
	readonly pra?: number;
	readonly qbL?: number;
	readonly qbOTL?: number;
	readonly qbT?: number;
	readonly qbW?: number;
};

type StatFunction = (
	ps: StatRow,
	extra: {
		bornYear: number | undefined;
		getFantasyPoints: () => GameAttributesLeague["fantasyPoints"];
	},
) => number | string | undefined;

// Team rows have the same advanced counters as player rows, so these rates work on both
type AdvancedRow = Readonly<
	Record<(typeof ADVANCED_RAW_STATS)[number], number>
>;
type AdvancedFunction = (ps: AdvancedRow) => number | undefined;

// Rates over the counters recorded since advanced tracking began, with no value instead of zero when there is nothing to divide by
const per = (numerator: number, denominator: number) =>
	denominator > 0 ? numerator / denominator : undefined;

const pct = (numerator: number, denominator: number) =>
	denominator > 0 ? (100 * numerator) / denominator : undefined;

export const advancedStatFunctions = {
	drbEpaPer: (ps) => per(ps.drbEpa, ps.drb),
	drbSuccPct: (ps) => pct(ps.drbSucc, ps.drb),
	cpoe: (ps) => pct(ps.pssCmpTrk - ps.pssCmpExp, ps.pssTrk),
	adot: (ps) => per(ps.pssAir, ps.pssTrk),
	rusEpaPer: (ps) => per(ps.rusEpa, ps.rusPly),
	rusSuccPct: (ps) => pct(ps.rusSucc, ps.rusPly),
	rusExplPct: (ps) => pct(ps.rusExpl, ps.rusPly),
	tgtEpaPer: (ps) => per(ps.tgtEpa, ps.tgtTrk),
	tgtSuccPct: (ps) => pct(ps.tgtSucc, ps.tgtTrk),
	tgtAdot: (ps) => per(ps.tgtAir, ps.tgtTrk),
	yacPerRec: (ps) => per(ps.recYac, ps.recTrk),
	covEpaPer: (ps) => per(ps.covEpa, ps.covTgt),
	covCmpPct: (ps) => pct(ps.covCmp, ps.covTgt),
	fgoe: (ps) => (ps.fgaTrk > 0 ? ps.fgTrk - ps.fgExp : undefined),
} satisfies Record<(typeof ADVANCED_DERIVED_STATS)[number], AdvancedFunction>;

// Advanced stats keep no value instead of 0, so seasons before tracking and empty denominators show blank instead of a fake zero
const KEEP_EMPTY: ReadonlySet<string> = new Set([
	...ADVANCED_RAW_STAT_SET,
	...Object.keys(advancedStatFunctions),
]);

export const statFunctions = {
	...advancedStatFunctions,
	cmpPct: (ps) => helpers.percentage(ps.pssCmp, ps.pss),
	qbRat: (ps) => qbRat(ps),
	rusYdsPerAtt: (ps) => ps.rusYds / ps.rus,
	fg: (ps) => ps.fg0 + ps.fg20 + ps.fg30 + ps.fg40 + ps.fg50,
	fga: (ps) => ps.fga0 + ps.fga20 + ps.fga30 + ps.fga40 + ps.fga50,
	fgPct: (ps) =>
		helpers.percentage(
			ps.fg0 + ps.fg20 + ps.fg30 + ps.fg40 + ps.fg50,
			ps.fga0 + ps.fga20 + ps.fga30 + ps.fga40 + ps.fga50,
		),
	xpPct: (ps) => helpers.percentage(ps.xp, ps.xpa),
	kickingPts: (ps) =>
		3 * (ps.fg0 + ps.fg20 + ps.fg30 + ps.fg40 + ps.fg50) + ps.xp,
	pntYdsPerAtt: (ps) => ps.pntYds / ps.pnt,
	defTck: (ps) => ps.defTckSolo + ps.defTckAst,
	qbRec: (ps) => {
		if (ps.qbW !== undefined && ps.qbL !== undefined) {
			return helpers.formatRecord({
				won: ps.qbW,
				lost: ps.qbL,
				tied: ps.qbT,
				otl: ps.qbOTL,
			});
		}
		return "0-0";
	},
	pssTDPct: (ps) => helpers.percentage(ps.pssTD, ps.pss),
	pssIntPct: (ps) => helpers.percentage(ps.pssInt, ps.pss),
	pssYdsPerAtt: (ps) => ps.pssYds / ps.pss,
	pssAdjYdsPerAtt: (ps) =>
		(ps.pssYds + 20 * ps.pssTD - 45 * ps.pssInt) / ps.pss,
	pssYdsPerCmp: (ps) => ps.pssYds / ps.pssCmp,
	pssYdsPerGame: (ps) => ps.pssYds / ps.gp,
	pssNetYdsPerAtt: (ps) => (ps.pssYds - ps.pssSkYds) / (ps.pss + ps.pssSk),
	pssAdjNetYdsPerAtt: (ps) =>
		(ps.pssYds + 20 * ps.pssTD - 45 * ps.pssInt - ps.pssSkYds) /
		(ps.pss + ps.pssSk),
	pssSkPct: (ps) => helpers.percentage(ps.pssSk, ps.pssSk + ps.pss),
	rusYdsPerGame: (ps) => ps.rusYds / ps.gp,
	rusPerGame: (ps) => ps.rus / ps.gp,
	recYdsPerRec: (ps) => ps.recYds / ps.rec,
	recPerGame: (ps) => ps.rec / ps.gp,
	recYdsPerGame: (ps) => ps.recYds / ps.gp,
	recCatchPct: (ps) => helpers.percentage(ps.rec, ps.tgt),
	touches: (ps) => ps.rus + ps.rec,
	ydsPerTouch: (ps) => (ps.rusYds + ps.recYds) / (ps.rus + ps.rec),
	ydsFromScrimmage: (ps) => ps.rusYds + ps.recYds,
	rusRecTD: (ps) => ps.rusTD + ps.recTD,
	prYdsPerAtt: (ps) => ps.prYds / ps.pr,
	krYdsPerAtt: (ps) => ps.krYds / ps.kr,
	allPurposeYds: (ps) =>
		ps.rusYds + ps.recYds + ps.prYds + ps.krYds + ps.defIntYds + ps.defFmbYds,
	koTBPct: (ps) => helpers.percentage(ps.koTB, ps.ko),
	koYdsPerAtt: (ps) => helpers.ratio(ps.koYds, ps.ko),
	okRecPct: (ps) => helpers.percentage(ps.okRec, ps.ok),
	totTD: (ps) =>
		ps.rusTD + ps.recTD + ps.prTD + ps.krTD + ps.defIntTD + ps.defFmbTD,
	fp: (ps, { getFantasyPoints }) => {
		let value =
			ps.pssYds / 25 +
			4 * ps.pssTD +
			(ps.rusYds + ps.recYds) / 10 +
			6 * (ps.rusTD + ps.recTD + ps.prTD + ps.krTD) -
			2 * (ps.pssInt + ps.fmbLost) +
			ps.xp +
			3 * ps.fg0 +
			3 * ps.fg20 +
			3 * ps.fg30 +
			4 * ps.fg40 +
			5 * ps.fg50;

		const fantasyPoints = getFantasyPoints();
		if (fantasyPoints === "ppr") {
			value += ps.rec;
		} else if (fantasyPoints === "halfPpr") {
			value += 0.5 * ps.rec;
		}

		return value;
	},
	pbwr: (ps) => helpers.percentage(ps.pbw, ps.pba),
	rbwr: (ps) => helpers.percentage(ps.rbw, ps.rba),
	skAlwPct: (ps) => helpers.percentage(ps.skAlw, ps.pba),
	pntTBPct: (ps) => helpers.percentage(ps.pntTB, ps.pnt),
	pntIn20Pct: (ps) => helpers.percentage(ps.pntIn20, ps.pnt),
	keyStats: (ps) => {
		const defTck = ps.defTckSolo + ps.defTckAst;
		const fga = ps.fga0 + ps.fga20 + ps.fga30 + ps.fga40 + ps.fga50;
		const counts = {
			passer: ps.pss,
			rusher: ps.rus,
			receiver: ps.rec,
			defender: defTck,
			kicker: fga + ps.xpa,
			punter: ps.pnt,
			ol: ((ps.pba ?? 0) + (ps.pra ?? 0)) / 10,
		};
		let role;
		let max = 0;

		for (const [key, value] of Object.entries(counts)) {
			if (value > max) {
				role = key;
				max = value;
			}
		}
		if (
			(role === "rusher" && ps.recYds > 0.5 * ps.rusYds) ||
			(role === "receiver" && ps.rusYds > 0.5 * ps.recYds)
		) {
			role = "rusRec";
		}

		if (role === "passer") {
			return `${helpers
				.percentage(ps.pssCmp, ps.pss)
				?.toFixed(1)}%, ${countText(ps.pssYds, "yard")}, ${
				ps.pssTD
			} TD, ${ps.pssInt} int, ${qbRat(ps).toFixed(1)} QBRat`;
		} else if (role === "rusher") {
			return `${countText(ps.rus, "rush", "rushes")}, ${countText(ps.rusYds, "yard")}, ${(
				ps.rusYds / ps.rus
			).toFixed(1)} avg, ${ps.rusTD} TD`;
		} else if (role === "receiver") {
			return `${countText(ps.rec, "catch", "catches")}, ${countText(ps.recYds, "yard")}, ${(
				ps.recYds / ps.rec
			).toFixed(1)} avg, ${ps.recTD} TD`;
		} else if (role === "rusRec") {
			return `${countText(ps.rec + ps.rus, "touch", "touches")}, ${countText(ps.recYds + ps.rusYds, "total yard")}, ${ps.recTD + ps.rusTD} TD`;
		} else if (role === "defender") {
			return `${countText(defTck, "tackle")}, ${countText(ps.defSk, "sack")}, ${ps.defPssDef} PD, ${ps.defInt} int`;
		} else if (role === "kicker") {
			const fgm = ps.fg0 + ps.fg20 + ps.fg30 + ps.fg40 + ps.fg50;
			return `${countText(fgm, "FG")}, ${helpers.percentage(fgm, fga)?.toFixed(1)}%`;
		} else if (role === "punter") {
			return `${ps.pnt} punts, ${(ps.pntYds / ps.pnt).toFixed(1)} yards avg`;
		} else if (role === "ol") {
			return `${ps.pbw} PBW${ps.pba > 0 ? ` (${helpers.percentage(ps.pbw, ps.pba)?.toFixed(1)}%)` : ""}, ${ps.rbw} RBW${ps.rba > 0 ? ` (${helpers.percentage(ps.rbw, ps.rba)?.toFixed(1)}%)` : ""}`;
		} else {
			return "";
		}
	},
	age: (ps, { bornYear }) => {
		if (bornYear === undefined) {
			throw new Error(
				"You must supply bornYear to processStats if you want age",
			);
		}

		return ps.season - bornYear;
	},
} satisfies Record<
	| (typeof ADVANCED_DERIVED_STATS)[number]
	| (typeof COMPUTED_PLAYER_STATS)[number],
	StatFunction
>;

// The default getFantasyPoints is only for when the fantasyPoints setting does not matter. Otherwise, use the ui/worker versions of this function, which use the current league's setting
export const processPlayerStats = <Stat extends string>(
	ps: PlayerStatsToProcess,
	stats: Iterable<Stat>,
	bornYear?: number,
	getFantasyPoints: () => GameAttributesLeague["fantasyPoints"] = () =>
		defaultGameAttributes.fantasyPoints,
): ProcessedPlayerStats<Stat> => {
	const statRow = ps as StatRow; // Every input shape is an object of stats keyed by name
	const row: Partial<Record<Stat, number | string>> = {};

	const statFunctions2: Record<string, StatFunction | undefined> =
		statFunctions;
	const extra = {
		bornYear,
		getFantasyPoints,
	};

	for (const stat of stats) {
		const statFunction = statFunctions2[stat];
		const value = statFunction
			? statFunction(statRow, extra)
			: (ps as Record<string, number>)[stat];

		// Stats with no value count as 0, except the ones that mean nothing instead of 0
		const isEmpty = value === undefined || Number.isNaN(value);
		row[stat] =
			isEmpty && stat !== "jerseyNumber" && !KEEP_EMPTY.has(stat) ? 0 : value;
	}

	// Since they come in same stream, always need to be able to distinguish
	const processed = {
		...row,
		playoffs: statRow.playoffs,
	} as ProcessedPlayerStats<Stat>;

	// Always pass through hasTot
	if (statRow.hasTot) {
		processed.hasTot = statRow.hasTot;
	}

	return processed;
};
