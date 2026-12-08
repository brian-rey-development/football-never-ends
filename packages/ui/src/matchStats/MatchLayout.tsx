import clsx from "clsx";
import type { ReactNode } from "react";
import { Icon } from "../text/Icon.tsx";
import type { MatchSide } from "../match/MatchParts.tsx";

// The three columns of the gamecast tab, which stack on a narrow screen
export const GamecastGrid = ({ children }: { children: ReactNode }) => (
	<div className="mc-grid">{children}</div>
);

// One column of the gamecast, the side column holding the comparison or the feed column holding the plays
export const GamecastColumn = ({
	kind,
	children,
}: {
	kind?: "side" | "feed";
	children: ReactNode;
}) => <div className={clsx("mc-col", kind)}>{children}</div>;

// The play and speed controls with the count of plays under the field. A sheet of choices, when the game waits for one, takes the full width above them
export const BroadcastControls = ({
	sheet,
	controls,
	count,
}: {
	sheet?: ReactNode;
	controls: ReactNode;
	count: string;
}) => (
	<>
		{sheet ? <div className="mc-sheet">{sheet}</div> : null}
		<div className="mc-controls">
			{controls}
			<span className="mc-count">{count}</span>
		</div>
	</>
);

// The win probability now and the chart of how it got there
export const WinBody = ({ children }: { children: ReactNode }) => (
	<div className="mc-wp-body">{children}</div>
);

// The current win probability of one team in its ink, with how far it moved
export const WinNow = ({
	side,
	value,
	change,
}: {
	side: MatchSide;
	value: string;
	change: string;
}) => (
	<p className={`mc-wp-now t${side}`}>
		<b className="mc-team-ink">{value}</b>
		<small>{change}</small>
	</p>
);

// A tab that shows one team at a time, with the team named in the head and a switch beside it
export const TeamViewSection = ({
	title,
	toggle,
	children,
}: {
	title: string;
	toggle: ReactNode;
	children: ReactNode;
}) => (
	<section className="mc-team-view">
		<header className="mc-section-head">
			<h2>{title}</h2>
			{toggle}
		</header>
		{children}
	</section>
);

type FocusButtonProps = {
	label: string;
	title: string;
	active: boolean;
	onClick: () => void;
};

// The button in the scoreboard footer that hides the page chrome to give the match more room
export const FocusButton = ({
	label,
	title,
	active,
	onClick,
}: FocusButtonProps) => (
	<button
		type="button"
		className="mc-focus-btn"
		onClick={onClick}
		title={title}
	>
		<Icon name={active ? "shrink" : "expand"} />
		{label}
	</button>
);

// The note above the match center about leaving the game, with a button that hides it
export const MatchNotice = ({
	dismiss,
	onDismiss,
	children,
}: {
	dismiss: string;
	onDismiss: () => void;
	children: ReactNode;
}) => (
	<p className="mc-notice">
		{children}
		<button type="button" onClick={onDismiss}>
			{dismiss}
		</button>
	</p>
);
