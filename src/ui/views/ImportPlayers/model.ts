import { PHASE, PLAYER } from "../../../common/constants.ts";
import {
	getContractAmount,
	getContractExp,
	getCurrentContract,
	getNearestContractAmount,
} from "../../../common/contracts.ts";
import type { BasicInfo } from "../../../common/leagueFileTypes.ts";
import type { Contract } from "../../../common/types/contract.ts";
import type { Player } from "../../../common/types/player.ts";
import { copy } from "../../copy.ts";
import type { TeamInfo } from "../../util/teamMark.ts";

export type ImportRow = {
	id: number;
	p: Player;
	picked: boolean;
	contractAmount: string;
	contractExp: string;
	draftYear: string;
	season: number;
	seasonOffset: number;
	tid: number;
};

export type Destination = { tid: number; name: string };

type ExportedContract = { amount: number; exp: number | undefined };

type FileContext = {
	teamInfoCache: readonly TeamInfo[];
	currentSeason: number;
	phase: number;
};

type FilePlayer = Player & { exportedSeason?: number };

const DEFAULT_AMOUNT = 1;
const THOUSAND = 1000;

// For a player from a player export, the contract he had in some season, to use as the default when importing him. undefined if unknown.
export const getExportedPlayerContract = (
	p: {
		contractDemand?: { amount: number; exp: number };
		contracts?: Contract[];
		ratings: { season: number }[];
		tid: number;
	},
	season: number,
): ExportedContract | undefined => {
	if (p.ratings.at(-1)?.season === season) {
		if (p.contractDemand) {
			return p.contractDemand;
		}
		const current = getCurrentContract({
			contracts: p.contracts ?? [],
			tid: p.tid,
		});
		if (current) {
			return {
				amount: getNearestContractAmount(current, season),
				exp: getContractExp(current),
			};
		}
	}
	const contract = p.contracts?.findLast(
		(c) => getContractAmount(c, season) !== undefined,
	);
	return contract
		? { amount: getContractAmount(contract, season)!, exp: undefined }
		: undefined;
};

const isUsableTid = (tid: number, teamInfoCache: readonly TeamInfo[]) =>
	tid >= PLAYER.UNDRAFTED &&
	tid < teamInfoCache.length &&
	!(tid >= 0 && teamInfoCache[tid]!.disabled);

const exportedTid = (
	p: FilePlayer,
	exportedSeason: number | undefined,
	teamInfoCache: readonly TeamInfo[],
) => {
	if (
		!Array.isArray(p.stats) ||
		p.stats.length === 0 ||
		exportedSeason === undefined
	) {
		return undefined;
	}
	const row = p.stats.findLast((ps) => ps.season === exportedSeason);
	return row &&
		row.tid < teamInfoCache.length &&
		!teamInfoCache[row.tid]?.disabled
		? row.tid
		: undefined;
};

const rowOf = (p: FilePlayer, id: number, context: FileContext): ImportRow => {
	const { teamInfoCache, currentSeason, phase } = context;
	const exportedSeason =
		typeof p.exportedSeason === "number" ? p.exportedSeason : undefined;
	const season = exportedSeason ?? p.ratings.at(-1)!.season;
	const tid = exportedTid(p, exportedSeason, teamInfoCache) ?? p.tid;
	const contract = getExportedPlayerContract(p, season);
	const seasonOffset = currentSeason - season;
	return {
		id,
		p,
		picked: false,
		contractAmount: String(
			contract ? contract.amount / THOUSAND : DEFAULT_AMOUNT,
		),
		contractExp: String((contract?.exp ?? season + 1) + seasonOffset),
		draftYear: String(currentSeason + (phase >= PHASE.DRAFT ? 1 : 0)),
		season: season + seasonOffset,
		seasonOffset,
		tid: isUsableTid(tid, teamInfoCache) ? tid : PLAYER.FREE_AGENT,
	};
};

// Rows of a player export file, which the worker does not validate
export const rowsFromFile = (basicInfo: BasicInfo, context: FileContext) => {
	const players = (basicInfo.players ?? []) as FilePlayer[];
	return players.map((p, i) => rowOf(p, i, context));
};

export const destinationsOf = (
	teamInfoCache: readonly TeamInfo[],
): Destination[] => [
	{ tid: PLAYER.UNDRAFTED, name: copy.importPlayers.draftProspect },
	{ tid: PLAYER.FREE_AGENT, name: copy.importPlayers.freeAgent },
	...teamInfoCache
		.map((t, tid) => ({
			tid,
			name: `${t.region} ${t.name}`,
			disabled: t.disabled,
		}))
		.filter((t) => !t.disabled)
		.toSorted((a, b) => a.name.localeCompare(b.name) || a.tid - b.tid)
		.map(({ tid, name }) => ({ tid, name })),
];

export const ratingsOf = (row: ImportRow) =>
	row.p.ratings.findLast((pr) => pr.season + row.seasonOffset === row.season) ??
	row.p.ratings.at(-1)!;

export const agesOf = (row: ImportRow) =>
	[...new Set(row.p.ratings.map((pr) => pr.season))].map((season) => ({
		season: season + row.seasonOffset,
		age: season - row.p.born.year,
	}));

export const ageOf = (row: ImportRow) =>
	agesOf(row).find((a) => a.season === row.season)?.age ?? 0;

export const hasContract = (row: ImportRow) => row.tid >= PLAYER.FREE_AGENT;

export const nameOf = (row: ImportRow) =>
	`${row.p.firstName} ${row.p.lastName}`;

export const importEntry = (row: ImportRow) => ({
	p: row.p,
	contractAmount: row.contractAmount,
	contractExp: row.contractExp,
	draftYear: row.draftYear,
	season: row.season,
	seasonOffset: row.seasonOffset,
	tid: row.tid,
});
