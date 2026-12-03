import type { Outcome } from "@fne/football";

const OUTCOME_CLASS: Record<Outcome, string | undefined> = {
	W: "ds-win",
	L: "ds-loss",
	T: undefined,
};

export const OutcomeLetter = ({ outcome }: { outcome: Outcome }) => (
	<b className={OUTCOME_CLASS[outcome]}>{outcome}</b>
);
