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

// The game filling the window, with everything else laid over the field
export const BroadcastStage = ({
	field,
	bug,
	tools,
	left,
	right,
	call,
	bar,
}: {
	field: ReactNode;
	bug: ReactNode;
	tools: ReactNode;
	left: ReactNode;
	right: ReactNode;
	call: ReactNode;
	bar: ReactNode;
}) => (
	<div className={left || right ? "mc-cast with-sides" : "mc-cast"}>
		<div className="mc-cast-field">{field}</div>
		<div className="mc-cast-top">
			{bug}
			<div className="mc-cast-tools">{tools}</div>
		</div>
		{left ? <aside className="mc-cast-side left">{left}</aside> : null}
		{right ? <aside className="mc-cast-side right">{right}</aside> : null}
		<div className="mc-cast-bottom">
			{call}
			<div className="mc-cast-bar">{bar}</div>
		</div>
	</div>
);
