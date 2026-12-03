import type { ExecutiveTraits } from "../../common/executiveTypes.ts";
import { type EvidenceInput } from "../../common/executiveEvidenceTypes.ts";
import { decisionMetrics } from "./decisions.ts";
import type { GmMetricKey } from "./metricKeys.ts";
import { mean } from "./stats.ts";
import type { RunResult } from "./runResult.ts";
import { computeEvidence } from "../../worker/core/executive/testing/internals.ts";

// One GM of one league, with the evidence of the end of the run
export type GmRecord = {
	seed: number;
	tid: number;
	archetype: string;
	traits: ExecutiveTraits;
	metrics: Partial<Record<GmMetricKey, number>>;
	capRoomMean: number;
};

type TraitKey = Exclude<keyof ExecutiveTraits, "version" | "positional">;

export const traitValue = (traits: ExecutiveTraits, path: string): number => {
	const [head, group] = path.split(".");
	if (head === "positional") {
		return traits.positional[group as keyof ExecutiveTraits["positional"]];
	}
	return traits[head as TraitKey];
};
// The harness's own measure wins over the public evidence of the same name, because the effect gate asks what the GM did and not what a reader could see
const metricsOf = (run: RunResult, tid: number, input: EvidenceInput) => {
	const metrics: GmRecord["metrics"] = {};
	for (const { key, value } of computeEvidence(input)) {
		if (value !== null) {
			metrics[key] = value;
		}
	}
	return { ...metrics, ...decisionMetrics(run.decisions, tid) };
};

const capRoomMeanOf = (run: RunResult, tid: number) =>
	mean(
		run.teamSeasons.filter((row) => row.tid === tid).map((row) => row.capRoom),
	);

export const toGmRecords = (runs: readonly RunResult[]): GmRecord[] =>
	runs.flatMap((run) =>
		run.gms.flatMap((gm) => {
			const input = run.inputs[gm.tid];
			return input
				? [
						{
							seed: run.seed,
							tid: gm.tid,
							archetype: gm.archetype,
							traits: gm.traits,
							metrics: metricsOf(run, gm.tid, input),
							capRoomMean: capRoomMeanOf(run, gm.tid),
						},
					]
				: [];
		}),
	);

export type MetricName = GmMetricKey | "capRoomMean" | "capShareFront";

const FRONT_GROUPS = ["capShareQB", "capShareOL", "capShareDL"] as const;

// Defined only when the GM has players in all three groups, so a missing share never reads as zero
export const metricValue = (
	record: GmRecord,
	name: MetricName,
): number | undefined => {
	if (name === "capRoomMean") {
		return record.capRoomMean;
	}
	if (name === "capShareFront") {
		const parts = FRONT_GROUPS.map((key) => record.metrics[key]);
		return parts.every((part) => part !== undefined)
			? parts.reduce((total, part) => total + part, 0)
			: undefined;
	}
	return record.metrics[name];
};
