import { copy } from "../../copy.ts";
import type { ScoutingSummary } from "./Reports.tsx";

export type EvidenceSource = "consensus" | "internal";

// With no report of the organization's own, the ranges are what the league as a whole knows, so they are named that
export const evidenceSource = (
	summary: Pick<ScoutingSummary, "ownPlayer" | "reports">,
): EvidenceSource =>
	summary.ownPlayer || summary.reports > 0 ? "internal" : "consensus";

export const sourceName = (source: EvidenceSource) =>
	copy.player.scouting.source[source];

export const sourceInKey = (source: EvidenceSource) =>
	copy.player.scouting.sourceInKey[source];
