import type { DetailPair } from "@fne/ui";
import { PHASE_TEXT } from "../../common/constants.ts";
import { helpers } from "../util/helpers.ts";
import type { Phase } from "../../common/types/phase.ts";
import { copy } from "../copy.ts";

export const seasonPhaseFacts = (
	season: number,
	phase: Phase,
): DetailPair[] => [
	{ label: copy.terms.season.label, value: season },
	{
		label: copy.terms.phase.label,
		value: helpers.upperCaseFirstLetter(PHASE_TEXT[phase]),
	},
];
