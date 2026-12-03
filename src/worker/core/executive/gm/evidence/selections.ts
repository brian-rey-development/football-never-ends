import { mean } from "@fne/kernel";
import type { PositionGroup } from "../../../../../common/executiveTypes.ts";
import { POSITION_GROUP } from "../../kernel/archetypes.ts";
import type {
	EvidenceInput,
	EvidenceKey,
	EvidenceMetric,
} from "../../../../../common/executiveEvidenceTypes.ts";

// The age at which a drafted player has stayed in school past the usual four years
const OLDER_DRAFTEE_AGE = 22;

const metricOf = (key: EvidenceKey, values: number[]): EvidenceMetric => ({
	key,
	value: mean(values) ?? null,
	base: values.length,
});

export const draftAge = (input: EvidenceInput): EvidenceMetric =>
	metricOf(
		"draftAge",
		input.draftPicks.map((pick) => (pick.age >= OLDER_DRAFTEE_AGE ? 1 : 0)),
	);

const acquiredPositions = (input: EvidenceInput): string[] => [
	...input.draftPicks.map((pick) => pick.pos),
	...input.signings.map((signing) => signing.pos),
	...input.trades.flatMap((trade) =>
		trade.received.flatMap((asset) =>
			asset.kind === "player" ? asset.pos : [],
		),
	),
];

export const acquiredShare =
	(group: PositionGroup, key: EvidenceKey) =>
	(input: EvidenceInput): EvidenceMetric =>
		metricOf(
			key,
			acquiredPositions(input).map((pos) =>
				POSITION_GROUP[pos] === group ? 1 : 0,
			),
		);

export const avgSigningAmount = (input: EvidenceInput): EvidenceMetric =>
	metricOf(
		"avgSigningAmount",
		input.signings.map((signing) => signing.amount),
	);

export const contractYears = (input: EvidenceInput): EvidenceMetric =>
	metricOf("contractYears", [
		...input.signings.map((signing) => signing.years),
		...input.reSigns.map((reSign) => reSign.years),
	]);
