import { signed } from "@fne/kernel";
import { helpers as commonHelpers } from "../../common/helpers.ts";
import { formatDecimal, type FormatDecimalOptions } from "@fne/kernel";
import { local } from "./local.ts";
import type { LeagueUrlParts } from "@fne/contract";

const leagueUrl = (components: Readonly<LeagueUrlParts>): string => {
	const lid = local.getState().lid;

	if (typeof lid !== "number") {
		return "/";
	}

	return commonHelpers.leagueUrlBase(lid, components);
};

// Team URL part using the current abbrev, like "ATL_0". The abbrev is just for display, the tid is what's used to find the team.
const getTeamUrlPart = (tid: number): string => {
	const abbrev = local.getState().teamInfoCache[tid]?.abbrev;
	return abbrev === undefined ? String(tid) : `${abbrev}_${tid}`;
};

const plusMinus = (arg: number, d: number): string => {
	if (Number.isNaN(arg)) {
		return "";
	}

	return signed(arg, d);
};

type RoundType =
	| "oneDecimalPlace"
	| "twoDecimalPlaces"
	| "threeDecimalPlaces"
	| "roundWinp"
	| "plusMinus"
	| "plusMinusNoDecimalPlace"
	| "noDecimalPlace"
	| "minutes";

// This only works for stats that are displayed the same in all contexts (per game, totals, individual game - yes, min in BBGM has a special override for individual games) - ideally would have a more comprehensive system. Currently it just assumes things that aren't the same in all contexts are 0 decimal places when totals and 1 otherwise.
const roundOverrides: Record<string, RoundType> = {
	gp: "noDecimalPlace",
	gs: "noDecimalPlace",
	yearsWithTeam: "noDecimalPlace",
	cmpPct: "oneDecimalPlace",
	qbRat: "oneDecimalPlace",
	rusYdsPerAtt: "oneDecimalPlace",
	recYdsPerRec: "oneDecimalPlace",
	fgPct: "oneDecimalPlace",
	xpPct: "oneDecimalPlace",
	pntYdsPerAtt: "oneDecimalPlace",
	krYdsPerAtt: "oneDecimalPlace",
	prYdsPerAtt: "oneDecimalPlace",
	pts: "noDecimalPlace",
	yds: "noDecimalPlace",
	ply: "noDecimalPlace",
	tov: "noDecimalPlace",
	fmbLost: "noDecimalPlace",
	pssCmp: "noDecimalPlace",
	pss: "noDecimalPlace",
	pssYds: "noDecimalPlace",
	pssLng: "noDecimalPlace",
	pssTD: "noDecimalPlace",
	pssInt: "noDecimalPlace",
	pssSk: "noDecimalPlace",
	pssSkYds: "noDecimalPlace",
	rus: "noDecimalPlace",
	rusYds: "noDecimalPlace",
	rusLng: "noDecimalPlace",
	rusTD: "noDecimalPlace",
	rec: "noDecimalPlace",
	recYds: "noDecimalPlace",
	recLng: "noDecimalPlace",
	recTD: "noDecimalPlace",
	pen: "noDecimalPlace",
	penYds: "noDecimalPlace",
	drives: "noDecimalPlace",
	defInt: "noDecimalPlace",
	defIntYds: "noDecimalPlace",
	defIntTD: "noDecimalPlace",
	defIntLng: "noDecimalPlace",
	defPssDef: "noDecimalPlace",
	defFmbFrc: "noDecimalPlace",
	defFmbRec: "noDecimalPlace",
	defFmbYds: "noDecimalPlace",
	defFmbTD: "noDecimalPlace",
	defFmbLng: "noDecimalPlace",
	defSk: "noDecimalPlace",
	defTck: "noDecimalPlace",
	defTckSolo: "noDecimalPlace",
	defTckAst: "noDecimalPlace",
	defTckLoss: "noDecimalPlace",
	defSft: "noDecimalPlace",
	fmb: "noDecimalPlace",
	fg0: "noDecimalPlace",
	fga0: "noDecimalPlace",
	fg20: "noDecimalPlace",
	fga20: "noDecimalPlace",
	fg30: "noDecimalPlace",
	fga30: "noDecimalPlace",
	fg40: "noDecimalPlace",
	fga40: "noDecimalPlace",
	fg50: "noDecimalPlace",
	fga50: "noDecimalPlace",
	fg: "noDecimalPlace",
	fga: "noDecimalPlace",
	fgLng: "noDecimalPlace",
	xp: "noDecimalPlace",
	xpa: "noDecimalPlace",
	kickingPts: "noDecimalPlace",
	tp: "noDecimalPlace",
	tpa: "noDecimalPlace",
	allTD: "noDecimalPlace",
	ko: "noDecimalPlace",
	koYds: "noDecimalPlace",
	koYdsPerAtt: "oneDecimalPlace",
	koTB: "noDecimalPlace",
	koTBPct: "oneDecimalPlace",
	ok: "noDecimalPlace",
	okRec: "noDecimalPlace",
	okRecPct: "oneDecimalPlace",
	pnt: "noDecimalPlace",
	pntYds: "noDecimalPlace",
	pntLng: "noDecimalPlace",
	pntIn20: "noDecimalPlace",
	pntIn20Pct: "oneDecimalPlace",
	pntTB: "noDecimalPlace",
	pntTBPct: "oneDecimalPlace",
	pntBlk: "noDecimalPlace",
	pr: "noDecimalPlace",
	prYds: "noDecimalPlace",
	prTD: "noDecimalPlace",
	prLng: "noDecimalPlace",
	kr: "noDecimalPlace",
	krYds: "noDecimalPlace",
	krTD: "noDecimalPlace",
	krLng: "noDecimalPlace",
	touches: "noDecimalPlace",
	ydsFromScrimmage: "noDecimalPlace",
	rusRecTD: "noDecimalPlace",
	tgt: "noDecimalPlace",
	allPurposeYds: "noDecimalPlace",
	av: "noDecimalPlace",
	fp: "twoDecimalPlaces",
	pbw: "noDecimalPlace",
	pba: "noDecimalPlace",
	pbwr: "oneDecimalPlace",
	rbw: "noDecimalPlace",
	rba: "noDecimalPlace",
	rbwr: "oneDecimalPlace",
	skAlw: "noDecimalPlace",
	skAlwPct: "oneDecimalPlace",
	advGp: "noDecimalPlace",
	drb: "noDecimalPlace",
	drbSucc: "noDecimalPlace",
	pssTrk: "noDecimalPlace",
	pssCmpTrk: "noDecimalPlace",
	pssAir: "noDecimalPlace",
	pssExpl: "noDecimalPlace",
	rusPly: "noDecimalPlace",
	rusSucc: "noDecimalPlace",
	rusExpl: "noDecimalPlace",
	tgtTrk: "noDecimalPlace",
	recTrk: "noDecimalPlace",
	tgtSucc: "noDecimalPlace",
	tgtAir: "noDecimalPlace",
	recYac: "noDecimalPlace",
	covTgt: "noDecimalPlace",
	covCmp: "noDecimalPlace",
	covYds: "noDecimalPlace",
	drbEpa: "plusMinus",
	rusEpa: "plusMinus",
	tgtEpa: "plusMinus",
	covEpa: "plusMinus",
	cpoe: "plusMinus",
	fgoe: "plusMinus",
	drbEpaPer: "twoDecimalPlaces",
	rusEpaPer: "twoDecimalPlaces",
	tgtEpaPer: "twoDecimalPlaces",
	covEpaPer: "twoDecimalPlaces",
	pssCmpExp: "oneDecimalPlace",
	fgExp: "oneDecimalPlace",
	adot: "oneDecimalPlace",
	tgtAdot: "oneDecimalPlace",
	yacPerRec: "oneDecimalPlace",
	drbSuccPct: "oneDecimalPlace",
	rusSuccPct: "oneDecimalPlace",
	rusExplPct: "oneDecimalPlace",
	tgtSuccPct: "oneDecimalPlace",
	covCmpPct: "oneDecimalPlace",
};

const formatDecimalWithoutNegativeZero = (
	value: number,
	options: FormatDecimalOptions,
) => {
	const output = formatDecimal(value, options);
	if (output === "-0") {
		return "0";
	}
	return output;
};

const formatNumber = (value: number, type: RoundType): string => {
	if (type === "oneDecimalPlace") {
		if (value === 100) {
			return "100";
		}

		return formatDecimalWithoutNegativeZero(value, {
			maximumFractionDigits: 1,
			minimumFractionDigits: 1,
		});
	} else if (type === "twoDecimalPlaces") {
		return formatDecimalWithoutNegativeZero(value, {
			maximumFractionDigits: 2,
			minimumFractionDigits: 2,
		});
	} else if (type === "threeDecimalPlaces") {
		return formatDecimalWithoutNegativeZero(value, {
			maximumFractionDigits: 3,
			minimumFractionDigits: 3,
		});
	} else if (type === "roundWinp") {
		return commonHelpers.roundWinp(value);
	} else if (type === "plusMinus") {
		return plusMinus(value, 1);
	} else if (type === "plusMinusNoDecimalPlace") {
		return plusMinus(value, 0);
	} else if (type === "noDecimalPlace") {
		return formatDecimalWithoutNegativeZero(value, {
			maximumFractionDigits: 0,
		});
	} else if (type === "minutes") {
		if (value > 100) {
			return formatDecimalWithoutNegativeZero(value, {
				maximumFractionDigits: 0,
			});
		}

		if (value === 0) {
			return "--:--";
		}

		const remainder = value % 1;
		let seconds = Math.round(remainder * 60);
		let minutes = Math.floor(value);
		while (seconds >= 60) {
			minutes += 1;
			seconds -= 60;
		}
		return `${minutes}:${seconds >= 10 ? seconds : `0${seconds}`}`;
	} else {
		throw new Error("Should never happen");
	}
};

const roundStat = (
	valueInput: unknown,
	stat: string,
	totals: boolean = false,
): string => {
	try {
		if (typeof valueInput === "string") {
			return valueInput;
		}

		// Missing values (like historical data) or anything else that is not a number
		if (typeof valueInput !== "number") {
			return "";
		}

		// Number of decimals for many stats
		const decimalPlaces = totals ? 0 : 1;

		const value = Number.isNaN(valueInput) ? 0 : valueInput;

		if (value === Infinity) {
			return "inf";
		}
		if (value === -Infinity) {
			return "-inf";
		}

		let type = roundOverrides[stat];
		if (!type && stat.startsWith("opp")) {
			const withoutOpp = stat.replace("opp", "");
			const statWithoutOpp = `${withoutOpp.charAt(0).toLowerCase()}${withoutOpp.slice(1)}`;
			type = roundOverrides[statWithoutOpp];
		}

		if (type) {
			if (type === "plusMinus" && totals) {
				return formatNumber(value, "plusMinusNoDecimalPlace");
			}
			return formatNumber(value, type);
		}

		return formatDecimalWithoutNegativeZero(value, {
			maximumFractionDigits: decimalPlaces,
			minimumFractionDigits: decimalPlaces,
		});
	} catch {
		return "";
	}
};

const yearRanges = (inputYears: number[]): string[] => {
	if (inputYears.length <= 1) {
		return inputYears.map(String);
	}

	const arr = [...inputYears];
	arr.sort((a, b) => a - b);

	const groups = [[arr[0]!]];

	for (let i = 1; i < arr.length; i++) {
		if (arr[i]! - arr[i - 1]! > 1) {
			groups.push([]);
		}

		groups.at(-1)!.push(arr[i]!);
	}

	return groups.map((group) => {
		if (group.length <= 1) {
			// If no consecutive years, display individually
			return String(group[0]);
		} else {
			// If consecutive, display as a range but with the common prefix removed, like 2019-20 for 2019-2020
			// Leave at least 2 years at end, like 2005-06 rather than 2005-6
			// Include whole year if more than 2 digits at end, like 2099-2100 rather than 2099-100
			const first = String(group[0]);
			let last = String(group.at(-1));
			if (first.length === last.length) {
				const index = first.length - 2;
				if (first.slice(0, index) === last.slice(0, index)) {
					last = last.slice(index);
				}
			}

			return `${first}-${last}`;
		}
	});
};

const formatCurrency = (
	amount: number,
	initialUnits?: "M" | "",
	precision?: number,
): string => {
	const currencyFormat = local.getState().currencyFormat;
	return commonHelpers.formatCurrencyBase(
		currencyFormat,
		amount,
		initialUnits,
		precision,
	);
};

export const helpers = {
	...commonHelpers,
	formatCurrency,
	formatNumber,
	getTeamUrlPart,
	leagueUrl,
	roundStat,
	yearRanges,
};
