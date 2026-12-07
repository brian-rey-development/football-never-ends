import type { TeamNum } from "@fne/football";
import { Segmented } from "@fne/ui";
import type { TeamLabel } from "./format.ts";
import { copy } from "../../copy.ts";

const SIDES = [1, 0] as const;

export const TeamToggle = ({
	teams,
	t,
	onChange,
}: {
	teams: readonly [TeamLabel, TeamLabel];
	t: TeamNum;
	onChange: (t: TeamNum) => void;
}) => (
	<Segmented
		label={copy.liveGame.teamToggle}
		items={SIDES.map((tn) => ({ id: String(tn), label: teams[tn].abbrev }))}
		value={String(t)}
		onChange={(id) => {
			const next = SIDES.find((tn) => String(tn) === id);
			if (next !== undefined) {
				onChange(next);
			}
		}}
	/>
);
