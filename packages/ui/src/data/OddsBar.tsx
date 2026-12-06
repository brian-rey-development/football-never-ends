import { SplitBar, type BarTone } from "./Bars.tsx";

export type OddsSide = {
	// Names the side next to its figure, such as a team's abbreviation
	label: string;
	// The chance as the caller formats it
	text: string;
	value: number;
	tone: Extract<BarTone, "accent" | "grey">;
};

const Figure = ({ side }: { side: OddsSide }) => (
	<span className={side.tone === "accent" ? "ds-odds-fav" : undefined}>
		{side.label} {side.text}
	</span>
);

// Both sides' chances on one bar, so the favorite and the size of the edge read at a glance. The favorite's figure is heavier, the bar is accent for it and grey for the other
export const OddsBar = ({ sides }: { sides: [OddsSide, OddsSide] }) => (
	<span className="ds-odds">
		<Figure side={sides[0]} />
		<SplitBar segments={sides} />
		<Figure side={sides[1]} />
	</span>
);
