import { useMemo, type ReactNode } from "react";
import { matchAccentVars } from "@fne/ui";

type Colors = readonly string[];

// The scope the match center components draw in: its type, its two team colors and its container. A page that embeds them, such as the game log, wraps them in this
export const MatchScope = ({
	colors,
	children,
}: {
	colors: readonly [Colors, Colors];
	children: ReactNode;
}) => {
	const style = useMemo(() => matchAccentVars(colors), [colors]);
	return (
		<div className="mc mc-embedded" style={style}>
			{children}
		</div>
	);
};
