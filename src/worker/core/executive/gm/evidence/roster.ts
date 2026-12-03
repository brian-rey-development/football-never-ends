import type { PositionGroup } from "../../../../../common/executiveTypes.ts";
import { POSITION_GROUP } from "../../kernel/archetypes.ts";
import { avgAgeAcquired, pickFlow, tradesPerSeason } from "./acquisitions.ts";
import {
	acquiredShare,
	avgSigningAmount,
	contractYears,
	draftAge,
} from "./selections.ts";
import type {
	EvidenceInput,
	EvidenceKey,
	EvidenceMetric,
	EvidencePlayer,
} from "../../../../../common/executiveEvidenceTypes.ts";

const ACQUIRED_SHARES = [
	acquiredShare("QB", "acquiredShareQB"),
	acquiredShare("OL", "acquiredShareOL"),
	acquiredShare("DL", "acquiredShareDL"),
];

const COMMIT_HORIZON_SEASONS = 3;

const CAP_SHARE_GROUPS: readonly (readonly [PositionGroup, EvidenceKey])[] = [
	["QB", "capShareQB"],
	["OL", "capShareOL"],
	["DL", "capShareDL"],
	["LB", "capShareLB"],
	["DB", "capShareDB"],
	["SKILL", "capShareSKILL"],
	["ST", "capShareST"],
];

const sum = (values: number[]): number =>
	values.reduce((total, value) => total + value, 0);

const totalAmount = (players: EvidencePlayer[]): number =>
	sum(players.map((p) => p.contract.amount));

const isBuilt = (player: EvidencePlayer): boolean =>
	player.arrival !== "inherited";

export const capShares = (input: EvidenceInput): EvidenceMetric[] => {
	const built = input.roster.filter(isBuilt);
	return CAP_SHARE_GROUPS.map(([group, key]) => {
		const members = built.filter((p) => POSITION_GROUP[p.pos] === group);
		const value =
			input.salaryCap > 0 ? totalAmount(members) / input.salaryCap : null;
		return { key, value, base: members.length };
	});
};

const commitmentForSeason = (
	roster: EvidencePlayer[],
	season: number,
): number => totalAmount(roster.filter((p) => p.contract.exp >= season));

export const capOutlook = (input: EvidenceInput): EvidenceMetric[] => {
	const base = input.roster.length;
	const seasons = Array.from(
		{ length: COMMIT_HORIZON_SEASONS },
		(_, i) => input.season + 1 + i,
	);
	const committed = sum(
		seasons.map((season) => commitmentForSeason(input.roster, season)),
	);
	return [
		{
			key: "capRoom",
			value: input.salaryCap - totalAmount(input.roster),
			base,
		},
		{
			key: "commitNext3",
			value: committed / COMMIT_HORIZON_SEASONS,
			base,
		},
	];
};

export const ownDrafteesKept = (input: EvidenceInput): EvidenceMetric => {
	const kept = input.roster.filter((p) => p.draftedByGm).length;
	const value = input.draftedCount === 0 ? null : kept / input.draftedCount;
	return { key: "ownDrafteesKept", value, base: input.draftedCount };
};

export const builtShare = (input: EvidenceInput): EvidenceMetric => {
	const base = input.roster.length;
	const value = base === 0 ? null : input.roster.filter(isBuilt).length / base;
	return { key: "builtShare", value, base };
};

export const computeEvidence = (input: EvidenceInput): EvidenceMetric[] => [
	avgAgeAcquired(input),
	...pickFlow(input),
	...capShares(input),
	...capOutlook(input),
	tradesPerSeason(input),
	ownDrafteesKept(input),
	builtShare(input),
	draftAge(input),
	...ACQUIRED_SHARES.map((share) => share(input)),
	avgSigningAmount(input),
	contractYears(input),
];
