import type { Outcome } from "@fne/football";
import { Text, type TextTone } from "@fne/ui";

const OUTCOME_TONE: Record<Outcome, TextTone | undefined> = {
	W: "win",
	L: "loss",
	T: undefined,
};

export const OutcomeLetter = ({ outcome }: { outcome: Outcome }) => (
	<Text tone={OUTCOME_TONE[outcome]}>
		<strong>{outcome}</strong>
	</Text>
);
