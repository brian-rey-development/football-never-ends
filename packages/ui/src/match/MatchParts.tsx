import clsx from "clsx";
import { useMemo, type ReactNode } from "react";
import { matchAccentVars } from "../charts/accent.ts";

// The two sides of a game, as the match center numbers them: 0 is home and 1 is away
export type MatchSide = 0 | 1;

const sideClass = (side: MatchSide | undefined) =>
	side === undefined ? undefined : `t${side}`;

// The root of a match center, which turns the colors of the two teams into the inks every piece inside reads. A game log embeds it inside a ds page
export const MatchFrame = ({
	colors,
	embedded,
	children,
}: {
	colors: readonly [readonly string[], readonly string[]];
	embedded?: boolean;
	children: ReactNode;
}) => {
	const style = useMemo(
		() => matchAccentVars([colors[0], colors[1]]),
		[colors],
	);
	return (
		<div className={clsx("mc", embedded && "mc-embedded")} style={style}>
			{children}
		</div>
	);
};

// A team's abbreviation or number in the ink of that team, so a reader ties it to the side without reading it. With no side it takes the ink of the enclosing module
export const TeamInk = ({
	side,
	strong,
	children,
}: {
	side?: MatchSide;
	strong?: boolean;
	children: ReactNode;
}) => {
	const Tag = strong ? "b" : "span";
	return <Tag className={clsx(sideClass(side), "mc-team-ink")}>{children}</Tag>;
};

// The heading of one block inside a match center panel, such as Pass defense
export const MatchHeading = ({ children }: { children: ReactNode }) => (
	<h3 className="mc-h3">{children}</h3>
);

// One team's breakdown inside a panel, which sets the team ink for every mark in it
export const MatchModule = ({
	side,
	children,
}: {
	side: MatchSide;
	children: ReactNode;
}) => <div className={`mc-mod t${side}`}>{children}</div>;

// Two blocks of a module side by side, stacking on a narrow match center
export const ModulePair = ({ children }: { children: ReactNode }) => (
	<div className="mc-mod-pair">{children}</div>
);

// A block heading with its key on the same line
export const ModuleHead = ({
	title,
	children,
}: {
	title: ReactNode;
	children?: ReactNode;
}) => (
	<div className="mc-mod-head">
		<MatchHeading>{title}</MatchHeading>
		{children}
	</div>
);

export type ToneName =
	| "pass"
	| "run"
	| "none"
	| "loss"
	| "flat"
	| "good"
	| "strong";

// The square that keys a tone of the team ink, such as pass against run
export const ToneSwatch = ({ tone }: { tone: ToneName }) => (
	<i className={`mc-tone ${tone}`} />
);

export type ToneKeyItem = { tone: ToneName; label: ReactNode };

// A chart key that closes a match center chart, with a gap above it, holding KeyItems or tone swatches
export const MatchKey = ({ children }: { children: ReactNode }) => (
	<div className="ds-key mc-legend">{children}</div>
);

const ToneItems = ({ items }: { items: readonly ToneKeyItem[] }) =>
	items.map((item) => (
		<span key={item.tone}>
			<ToneSwatch tone={item.tone} />
			{item.label}
		</span>
	));

type ToneKeyProps = {
	title?: ReactNode;
	items: readonly ToneKeyItem[];
	below?: boolean;
};

// A key of tone swatches, with an optional title before the swatches and a gap above when it closes a chart
export const ToneKey = ({ title, items, below }: ToneKeyProps) => (
	<div className={clsx("ds-key", below && "mc-legend")}>
		{title === undefined ? null : (
			<span className="mc-legend-title">{title}</span>
		)}
		<ToneItems items={items} />
	</div>
);

// The line a block shows in place of its list when the game has nothing for it yet
export const MatchNone = ({ children }: { children: ReactNode }) => (
	<p className="ds-muted mc-none">{children}</p>
);
