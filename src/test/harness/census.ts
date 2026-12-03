import type { EvidenceInput } from "../../common/executiveEvidenceTypes.ts";
import type { RunResult } from "./runResult.ts";
import { mean, sd } from "./stats.ts";

export type CensusRow = {
	event: string;
	perGmSeason: number;
	sd: number;
	gms: number;
};

type Counter = (gm: { tid: number }, run: RunResult) => number | undefined;

const seasonsPlayed = (run: RunResult) =>
	new Set(run.teamSeasons.map((row) => row.season)).size;

// Per GM and season, from what the harness read off the league. Free agent signings, re-signs and draft picks do not depend on the evidence module.
const fromDecisions =
	(pick: (run: RunResult) => { tid: number }[]): Counter =>
	({ tid }, run) =>
		seasonsPlayed(run) === 0
			? undefined
			: pick(run).filter((row) => row.tid === tid).length / seasonsPlayed(run);

// Per GM and season, from the evidence input of the end of the run, which is what the metrics are built on
const fromEvidence =
	(count: (input: EvidenceInput) => number): Counter =>
	({ tid }, run) => {
		const input = run.inputs[tid];
		return input && count(input) / input.tenureSeasons;
	};

const COUNTERS: [string, Counter][] = [
	["draft picks", fromDecisions((run) => run.decisions.drafts)],
	["free agent signings", fromDecisions((run) => run.decisions.signings)],
	["re-signs", fromDecisions((run) => run.decisions.reSigns)],
	["draft picks (evidence)", fromEvidence((input) => input.draftedCount)],
	["trades (evidence)", fromEvidence((input) => input.trades.length)],
	[
		"free agent signings (evidence)",
		fromEvidence((input) => input.signings.length),
	],
];

const rowFor = (
	event: string,
	counter: Counter,
	runs: readonly RunResult[],
): CensusRow => {
	const rates = runs.flatMap((run) =>
		run.gms.flatMap((gm) => counter(gm, run) ?? []),
	);
	return {
		event,
		perGmSeason: mean(rates),
		sd: sd(rates),
		gms: rates.length,
	};
};

// How many of each decision a GM makes in a season. The rows with "(evidence)" read the evidence input, so they show how much of it the metrics can see.
export const census = (runs: readonly RunResult[]): CensusRow[] =>
	COUNTERS.map(([event, counter]) => rowFor(event, counter, runs));

const EVENT_WIDTH = 32;

export const formatCensus = (rows: readonly CensusRow[]) =>
	[
		`${"event".padEnd(EVENT_WIDTH)}${"per gm season".padStart(15)}${"sd".padStart(8)}${"gms".padStart(6)}`,
		...rows.map(
			(row) =>
				`${row.event.padEnd(EVENT_WIDTH)}${row.perGmSeason.toFixed(2).padStart(15)}${row.sd.toFixed(2).padStart(8)}${String(row.gms).padStart(6)}`,
		),
	].join("\n");
