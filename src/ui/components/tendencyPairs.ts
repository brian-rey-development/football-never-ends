import type { View } from "@fne/contract";
import type { DetailPair } from "@fne/ui";
import { copy } from "../copy.ts";

export const tendencyPairs = (
	tendencies: View<"coach">["tendencies"],
): DetailPair[] =>
	tendencies.map(({ kind, lean }) => ({
		label: copy.staffTerms.tendencies[kind].label,
		value: copy.staffTerms.tendencies[kind][lean],
	}));
