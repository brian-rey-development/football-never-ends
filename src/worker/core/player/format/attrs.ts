import { PLAYER } from "../../../../common/constants.ts";
import type { Player } from "../../../../common/types/player.ts";
import type {
	PlayerAttr,
	PlayerSalaryRow,
} from "../../../../common/types/playerFormat.ts";
import g from "../../../util/g.ts";
import helpers from "../../../util/helpers.ts";
import { withInjuryReports } from "../injuryDrops.ts";
import { getCurrentContractAttr, getSalaryInPeriod } from "./contractAttrs.ts";
import { estimateDraftRatings } from "./ratings.ts";
import { getSalariesTotal, getSalaryRows } from "./salary.ts";
import { formatLatestTransaction } from "./transactions.ts";
import type {
	AbbrevsLookup,
	FormatOutput,
	PlayerFormatOptionsRequired,
	SalaryRow,
} from "./types.ts";
import isUntradable from "../../trade/isUntradable.ts";

const THOUSANDS_PER_MILLION = 1000;

type AttrContext = {
	output: FormatOutput;
	p: Player;
	options: PlayerFormatOptionsRequired;
	abbrevsCache: AbbrevsLookup | undefined;
	perspectiveTid: number;
	getSalaryRowsCached: () => SalaryRow[];
};

type AttrHandler = (ctx: AttrContext) => void;

const asNumberOrNull = (value: unknown) =>
	typeof value === "number" ? value : null;

const countRelatives = (p: Player, type: "brother" | "father" | "son") =>
	p.relatives.filter((rel) => rel.type === type).length;

const handleAge: AttrHandler = ({ output, p, options }) => {
	const s = options.season ?? options.seasonRange?.[1] ?? g.get("season");
	output.age = s - p.born.year;
};

const handleDraft: AttrHandler = ({ output, p, options, perspectiveTid }) => {
	const draft = { ...p.draft, age: p.draft.year - p.born.year };
	output.draft = options.fuzz
		? { ...draft, ...estimateDraftRatings(p, draft, perspectiveTid) }
		: draft;
};

// Estimate pick number from draft round and pick. Would be better to store the real value
const handleDraftPosition: AttrHandler = ({ output, p }) => {
	const numActiveTeams = g.get("numActiveTeams");
	output.draftPosition =
		p.draft.round > 0 && p.draft.pick > 0
			? p.draft.pick + (p.draft.round - 1) * numActiveTeams
			: // Undrafted
				Math.round((0.5 + g.get("numDraftRounds")) * numActiveTeams);
};

const handleContract: AttrHandler = ({
	output,
	p,
	options,
	getSalaryRowsCached,
}) => {
	const { season, seasonRange } = options;
	if (
		seasonRange === undefined &&
		(g.get("season") === season || season === undefined)
	) {
		output.contract = getCurrentContractAttr(p);
	} else {
		output.contract = {
			amount: getSalaryInPeriod(getSalaryRowsCached(), { season, seasonRange }),
			exp: season,
		};
	}
};

const handleSalaries: AttrHandler = ({
	output,
	abbrevsCache,
	getSalaryRowsCached,
}) => {
	const salaries: PlayerSalaryRow[] = getSalaryRowsCached().map((row) => ({
		...row,
		amount: row.amount / THOUSANDS_PER_MILLION,
		payers: row.payers.map((payer) => ({
			...payer,
			abbrev:
				abbrevsCache?.get(row.season, payer.tid) ??
				helpers.getAbbrev(payer.tid),
			amount: payer.amount / THOUSANDS_PER_MILLION,
		})),
	}));
	output.salaries = salaries;
};

const handleNumAllStar: AttrHandler = ({ output, p, options }) => {
	const { season, seasonRange } = options;
	output.numAllStar = p.awards.filter(
		(a) =>
			a.type === "All-Star" &&
			(season === undefined || a.season <= season) &&
			(seasonRange === undefined ||
				(a.season >= seasonRange[0] && a.season <= seasonRange[1])),
	).length;
};

const handleExperience: AttrHandler = ({ output, p, options }) => {
	const seasons = new Set<number>();
	for (const row of p.stats) {
		// gp is for real player data before minutes were tracked
		const played = (row.min ?? 0) > 0 || (row.gp ?? 0) > 0;
		if (
			played &&
			(options.season === undefined || row.season <= options.season)
		) {
			seasons.add(row.season);
		}
	}
	output.experience = seasons.size;
};

const handleInjury: AttrHandler = ({ output, p, options }) => {
	output.injury =
		options.season !== undefined && options.season < g.get("season")
			? { type: "Healthy", gamesRemaining: 0 }
			: helpers.deepCopy(p.injury);
};

const handleLastSalary: AttrHandler = ({ output, p }) => {
	// Last season of his most recent contract
	const amount = p.contracts.at(-1)?.amounts.at(-1);
	output.lastSalary =
		amount === undefined ? undefined : amount / THOUSANDS_PER_MILLION;
};

const ATTR_HANDLERS: Partial<Record<PlayerAttr, AttrHandler>> = {
	age: handleAge,
	ageAtDeath: ({ output, p }) => {
		output.ageAtDeath =
			typeof p.diedYear === "number" ? p.diedYear - p.born.year : null;
	},
	// Non-dead players wil not have any diedYear property
	diedYear: ({ output, p }) => {
		output.diedYear = asNumberOrNull(p.diedYear);
	},
	draft: handleDraft,
	// Separate from "draft" so the abbrev lookup is only done when it's actually used
	draftAbbrev: ({ output, p, abbrevsCache }) => {
		output.draftAbbrev = abbrevsCache?.get(p.draft.year, p.draft.tid) ?? "???";
	},
	draftPosition: handleDraftPosition,
	contract: handleContract,
	abbrev: ({ output, p }) => {
		output.abbrev = helpers.getAbbrev(p.tid);
	},
	injuries: ({ output, p, options, perspectiveTid }) => {
		output.injuries = options.fuzz
			? withInjuryReports(p, perspectiveTid)
			: helpers.deepCopy(p.injuries);
	},
	hof: ({ output, p }) => {
		output.hof = !!p.hof;
	},
	watch: ({ output, p }) => {
		output.watch = p.watch ?? 0;
	},
	injury: handleInjury,
	salary: ({ output, options, getSalaryRowsCached }) => {
		const { season, seasonRange } = options;
		output.salary = getSalaryInPeriod(getSalaryRowsCached(), {
			season,
			seasonRange,
		});
	},
	lastSalary: handleLastSalary,
	salaries: handleSalaries,
	salariesTotal: ({ output, p, getSalaryRowsCached }) => {
		output.salariesTotal =
			getSalariesTotal(p, getSalaryRowsCached()) / THOUSANDS_PER_MILLION;
	},
	name: ({ output, p }) => {
		output.name = `${p.firstName} ${p.lastName}`;
	},
	untradable: ({ output, p }) => {
		Object.assign(output, isUntradable(p));
	},
	numBrothers: ({ output, p }) => {
		output.numBrothers = countRelatives(p, "brother");
	},
	numFathers: ({ output, p }) => {
		output.numFathers = countRelatives(p, "father");
	},
	numSons: ({ output, p }) => {
		output.numSons = countRelatives(p, "son");
	},
	numAllStar: handleNumAllStar,
	latestTransaction: ({ output, p, options, abbrevsCache }) => {
		const { season, tid } = options;
		output.latestTransaction = formatLatestTransaction({
			p,
			season,
			tid,
			abbrevsCache,
		});
	},
	latestTransactionSeason: ({ output, p }) => {
		output.latestTransactionSeason = p.transactions?.at(-1)?.season;
	},
	jerseyNumber: ({ output, p }) => {
		output.jerseyNumber = helpers.getJerseyNumber(
			p,
			p.tid === PLAYER.RETIRED ? "mostCommon" : "current",
		);
	},
	experience: handleExperience,
};

const createContext = (
	output: FormatOutput,
	p: Player,
	options: PlayerFormatOptionsRequired,
	abbrevsCache: AbbrevsLookup | undefined,
): AttrContext => {
	let salaryRowsCache: SalaryRow[] | undefined;
	return {
		output,
		p,
		options,
		abbrevsCache,
		perspectiveTid: options.perspectiveTid ?? g.get("userTid"),
		getSalaryRowsCached: () => (salaryRowsCache ??= getSalaryRows(p)),
	};
};

/** Fills in the player attributes that were asked for, which are the ones that are not ratings or stats. */
export const processAttrs = (
	output: FormatOutput,
	p: Player,
	options: PlayerFormatOptionsRequired,
	abbrevsCache: AbbrevsLookup | undefined,
) => {
	const ctx = createContext(output, p, options, abbrevsCache);

	for (const attr of options.attrs) {
		const handler = ATTR_HANDLERS[attr];
		if (handler) {
			handler(ctx);
		} else {
			// Several other attrs are not primitive types, so deepCopy
			output[attr] = helpers.deepCopy(p[attr as keyof Player]);
		}
	}
};
