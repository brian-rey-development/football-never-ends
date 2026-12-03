import type { EVIDENCE_KEYS } from "./executiveEvidenceKeys.ts";

export type EvidenceKey = (typeof EVIDENCE_KEYS)[number];

export type EvidenceAsset =
	| { kind: "player"; pid: number; age: number; pos: string }
	| { kind: "pick"; season: number; round: number };

export type EvidenceTrade = {
	season: number;
	received: EvidenceAsset[];
	sent: EvidenceAsset[];
};

export type EvidencePlayer = {
	pid: number;
	pos: string;
	age: number;
	contract: { amount: number; exp: number };
	arrival: "draft" | "trade" | "freeAgent" | "inherited";
	draftedByGm: boolean;
};

export type EvidenceSigning = {
	season: number;
	age: number;
	pos: string;
	amount: number;
	years: number;
};

export type EvidenceDraftPick = { season: number; age: number; pos: string };

export type EvidenceReSign = { season: number; amount: number; years: number };

export type EvidenceInput = {
	season: number;
	salaryCap: number;
	tenureSeasons: number;
	draftedCount: number;
	trades: EvidenceTrade[];
	signings: EvidenceSigning[];
	draftPicks: EvidenceDraftPick[];
	reSigns: EvidenceReSign[];
	roster: EvidencePlayer[];
};

export type EvidenceMetric = {
	key: EvidenceKey;
	value: number | null;
	base: number;
};

export type PercentileMetric = EvidenceMetric & {
	percentile: number | null;
	// Of the values that exist across the league's GMs, so it holds only public evidence
	median: number | null;
	// 1 is the highest value in the league, ties share a rank
	rank: number | null;
	league: number[];
};

export type GmEvidence = {
	metrics: PercentileMetric[];
	arrivedCount: number;
	rosterCount: number;
};
