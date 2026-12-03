import type { TeamNum } from "@fne/football";
import type { TeamLabel } from "./format.ts";
import { copy } from "../../copy.ts";

export const TeamToggle = ({
	teams,
	t,
	onChange,
}: {
	teams: readonly [TeamLabel, TeamLabel];
	t: TeamNum;
	onChange: (t: TeamNum) => void;
}) => (
	<div className="ds-seg" role="group" aria-label={copy.liveGame.teamToggle}>
		{([1, 0] as const).map((tn) => (
			<button
				key={tn}
				type="button"
				aria-pressed={t === tn}
				onClick={() => onChange(tn)}
			>
				{teams[tn].abbrev}
			</button>
		))}
	</div>
);
