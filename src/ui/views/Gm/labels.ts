import { pct } from "@fne/kernel";
import { countText } from "../../../common/countText.ts";
import { copy, fill } from "../../copy.ts";
import { fullName } from "../../util/names.ts";
import { recordText as dsRecordText } from "@fne/ui";
import type {
	ExecutiveArchetype,
	ExecutiveBackground,
	QuoteOccasion,
} from "../../../common/executiveTypes.ts";

type Job = {
	seasons: number;
	won: number;
	lost: number;
	tied: number;
	playoffAppearances: number;
	titles: number;
};

export const BACKGROUND_LABEL: Record<ExecutiveBackground, string> =
	copy.gm.backgrounds;

export const ARCHETYPE_LABEL: Record<ExecutiveArchetype, string> =
	copy.gm.archetypes;

export const OCCASION_LABEL: Record<QuoteOccasion, string> = copy.gm.occasions;

const FIRST_GAME_WEEK = 1;
const LAST_GAME_WEEK = 19;

// Offseason weeks add nothing to the occasion, which already names the moment
export const whenLabel = (season: number, week: number) =>
	fill(weekLabel(week) ? copy.gm.when.seasonWeek : copy.gm.when.season, {
		season,
		week,
	});

export const weekLabel = (week: number) =>
	week >= FIRST_GAME_WEEK && week <= LAST_GAME_WEEK
		? fill(copy.gm.when.week, { week })
		: undefined;

export const gamesPlayed = (job: Job) => job.won + job.lost + job.tied;

export const recordText = (job: Job) =>
	gamesPlayed(job) === 0
		? copy.gm.none
		: dsRecordText(job.won, job.lost, job.tied);

export const winRate = (job: Job) =>
	gamesPlayed(job) === 0
		? undefined
		: (job.won + job.tied / 2) / gamesPlayed(job);

export const winRateText = (job: Job) => {
	const rate = winRate(job);
	return rate === undefined ? undefined : pct(rate);
};

// Seasons with at least one game played in the job, the same count the record covers
export const seasonsText = (seasons: number) => countText(seasons, "season");

export const tenureText = (seasons: number) =>
	seasons === 0 ? copy.gm.firstSeason : seasonsText(seasons);

export const age = (born: number, season: number) => season - born;

export type MetricGroup = "acquisitions" | "mix" | "cap" | "exposure";

export type MetricDef = {
	label: string;
	tip: string;
	group: MetricGroup;
	noun: readonly [string, string];
	format: "pct" | "dec1" | "dec2" | "int" | "money" | "signed" | "years";
};

type Noun = { singular: string; plural: string };

const nounOf = ({ singular, plural }: Noun) => [singular, plural] as const;

const CAP_NOUN = nounOf(copy.gm.nouns.playerAdded);
const TRADE_NOUN = nounOf(copy.gm.nouns.trade);
const ACQUISITION_NOUN = nounOf(copy.gm.nouns.acquisition);
const SIGNING_NOUN = nounOf(copy.gm.nouns.signing);
const CONTRACT_NOUN = nounOf(copy.gm.nouns.contract);

// Keyed by string because the worker can add a metric before this table has a label for it, and a metric without a label is skipped
export const METRICS: Record<string, MetricDef | undefined> = {
	avgAgeAcquired: {
		...copy.gm.metrics.avgAgeAcquired,
		group: "acquisitions",
		noun: nounOf(copy.gm.nouns.player),
		format: "dec1",
	},
	draftAge: {
		...copy.gm.metrics.draftAge,
		group: "acquisitions",
		noun: nounOf(copy.gm.nouns.draftPick),
		format: "pct",
	},
	tradesPerSeason: {
		...copy.gm.metrics.tradesPerSeason,
		group: "acquisitions",
		noun: TRADE_NOUN,
		format: "dec2",
	},
	firstsSent: {
		...copy.gm.metrics.firstsSent,
		group: "acquisitions",
		noun: TRADE_NOUN,
		format: "int",
	},
	firstsReceived: {
		...copy.gm.metrics.firstsReceived,
		group: "acquisitions",
		noun: TRADE_NOUN,
		format: "int",
	},
	picksNet: {
		...copy.gm.metrics.picksNet,
		group: "acquisitions",
		noun: TRADE_NOUN,
		format: "signed",
	},
	ownDrafteesKept: {
		...copy.gm.metrics.ownDrafteesKept,
		group: "acquisitions",
		noun: nounOf(copy.gm.nouns.draftPick),
		format: "pct",
	},
	acquiredShareQB: {
		...copy.gm.metrics.acquiredShareQB,
		group: "mix",
		noun: ACQUISITION_NOUN,
		format: "pct",
	},
	acquiredShareOL: {
		...copy.gm.metrics.acquiredShareOL,
		group: "mix",
		noun: ACQUISITION_NOUN,
		format: "pct",
	},
	acquiredShareDL: {
		...copy.gm.metrics.acquiredShareDL,
		group: "mix",
		noun: ACQUISITION_NOUN,
		format: "pct",
	},
	capShareQB: {
		...copy.gm.metrics.capShareQB,
		group: "cap",
		noun: CAP_NOUN,
		format: "pct",
	},
	capShareOL: {
		...copy.gm.metrics.capShareOL,
		group: "cap",
		noun: CAP_NOUN,
		format: "pct",
	},
	capShareDL: {
		...copy.gm.metrics.capShareDL,
		group: "cap",
		noun: CAP_NOUN,
		format: "pct",
	},
	capShareLB: {
		...copy.gm.metrics.capShareLB,
		group: "cap",
		noun: CAP_NOUN,
		format: "pct",
	},
	capShareDB: {
		...copy.gm.metrics.capShareDB,
		group: "cap",
		noun: CAP_NOUN,
		format: "pct",
	},
	capShareSKILL: {
		...copy.gm.metrics.capShareSKILL,
		group: "cap",
		noun: CAP_NOUN,
		format: "pct",
	},
	capShareST: {
		...copy.gm.metrics.capShareST,
		group: "cap",
		noun: CAP_NOUN,
		format: "pct",
	},
	capRoom: {
		...copy.gm.metrics.capRoom,
		group: "exposure",
		noun: CONTRACT_NOUN,
		format: "money",
	},
	commitNext3: {
		...copy.gm.metrics.commitNext3,
		group: "exposure",
		noun: CONTRACT_NOUN,
		format: "money",
	},
	avgSigningAmount: {
		...copy.gm.metrics.avgSigningAmount,
		group: "exposure",
		noun: SIGNING_NOUN,
		format: "money",
	},
	contractYears: {
		...copy.gm.metrics.contractYears,
		group: "exposure",
		noun: SIGNING_NOUN,
		format: "years",
	},
};

export const baseText = (def: MetricDef, base: number) =>
	countText(base, def.noun[0], def.noun[1]);

type Leaf = {
	firstName: string;
	lastName: string;
	tenureStartSeason: number | undefined;
	job: Job;
};

const maxBy = <T>(items: T[], score: (item: T) => number | undefined) =>
	items
		.flatMap((item) => {
			const value = score(item);
			return value === undefined ? [] : [{ item, value }];
		})
		.toSorted((a, b) => b.value - a.value)[0];

export const longestTenure = (rows: Leaf[]) => {
	const found = maxBy(rows, (row) =>
		row.job.seasons > 0 ? row.job.seasons : undefined,
	);
	return found && { name: fullName(found.item), seasons: found.value };
};

export const bestRecord = (rows: Leaf[]) => {
	const found = maxBy(rows, (row) => winRate(row.job));
	return found && { name: fullName(found.item), job: found.item.job };
};

export const hiredIn = (rows: Leaf[], season: number) =>
	rows.filter((row) => row.tenureStartSeason === season).length;
