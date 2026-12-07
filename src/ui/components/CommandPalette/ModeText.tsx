import { Fragment } from "react";
import { copy } from "../../copy.ts";
import { MODES } from "./types.ts";

export const ModeText = ({ inLeague }: { inLeague: boolean }) => {
	// Hide players/teams in league
	const modes = MODES.filter((mode) => inLeague || mode.key === "!");

	return (
		<>
			{copy.commandPalette.type}{" "}
			{modes.map((mode, i) => (
				<Fragment key={mode.key}>
					{i === 0 ? null : i === modes.length - 1 ? ", or " : ", "}
					<span className="palette-key">{mode.key}</span>{" "}
					{copy.commandPalette.toSearch} {mode.description}
				</Fragment>
			))}
			.
		</>
	);
};
