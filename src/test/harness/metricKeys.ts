import {
	type EvidenceKey,
	type EvidenceMetric,
} from "../../common/executiveEvidenceTypes.ts";
import { EVIDENCE_KEYS } from "../../common/executiveEvidenceKeys.ts";

export type MetricKey = EvidenceKey;

export type HarnessMetric = {
	key: MetricKey;
	value: number | null;
	base: number;
};

export const ALL_METRIC_KEYS: readonly MetricKey[] = EVIDENCE_KEYS;

const evidenceKeys: ReadonlySet<string> = new Set(EVIDENCE_KEYS);

export const isEvidenceMetric = (
	metric: HarnessMetric,
): metric is EvidenceMetric => evidenceKeys.has(metric.key);

// Measured by the harness from the draft picks themselves, so it has no evidence key
export type GmMetricKey = MetricKey | "draftShareOL";
