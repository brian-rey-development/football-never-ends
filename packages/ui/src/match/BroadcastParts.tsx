import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";

export type BugSide = {
	abbrev: string;
	logo: string | undefined;
	color: string | undefined;
	score: number;
	hasBall: boolean;
	timeouts: number | undefined;
};

const MAX_TIMEOUTS = 3;

const BugTeam = ({ side }: { side: BugSide }) => (
	<div
		className="mc-bug-team"
		style={{ "--bug-team": side.color ?? "var(--ink-2)" } as CSSProperties}
	>
		{side.logo ? <img src={side.logo} alt="" /> : null}
		<span>
			<b>{side.abbrev}</b>
			{side.timeouts === undefined ? null : (
				<span className="mc-bug-timeouts" aria-hidden>
					{Array.from({ length: MAX_TIMEOUTS }, (_, i) => (
						<i key={i} className={i < side.timeouts! ? "on" : undefined} />
					))}
				</span>
			)}
		</span>
		<i className={side.hasBall ? "mc-bug-ball" : "mc-bug-ball off"} />
		<strong>{side.score}</strong>
	</div>
);

// The score as a television bar: each team on its color, then the clock and the down
export const ScoreBug = ({
	label,
	sides,
	period,
	clock,
	situation,
}: {
	label: string;
	sides: readonly [BugSide, BugSide];
	period: string;
	clock: string | undefined;
	situation: string | undefined;
}) => (
	<div className="mc-bug" role="group" aria-label={label}>
		<BugTeam side={sides[0]} />
		<BugTeam side={sides[1]} />
		<div className="mc-bug-clock">
			<span>{period}</span>
			{clock ? <strong>{clock}</strong> : null}
		</div>
		{situation ? <div className="mc-bug-down">{situation}</div> : null}
	</div>
);

// The game filling the window: one bar of score and switches, the field with the play-by-play docked on it, and whatever the coach has to answer underneath
export const BroadcastStage = ({
	brand,
	bug,
	tools,
	field,
	side,
	lower,
	call,
	bar,
}: {
	brand: ReactNode;
	bug: ReactNode;
	tools: ReactNode;
	field: ReactNode;
	side: ReactNode;
	lower: ReactNode;
	call: ReactNode;
	bar: ReactNode;
}) => (
	<div className={clsx("mc-cast ds-night", side && "with-side")}>
		<header className="mc-cast-top">
			<span className="mc-cast-brand">{brand}</span>
			{bug}
			<div className="mc-cast-tools">{tools}</div>
		</header>
		<div className="mc-cast-main">
			<div className="mc-cast-field">{field}</div>
			{side ? <aside className="mc-cast-side">{side}</aside> : null}
			{lower ? <div className="mc-cast-lower">{lower}</div> : null}
		</div>
		<div className="mc-cast-call">{call}</div>
		<footer className="mc-cast-bar">{bar}</footer>
	</div>
);
