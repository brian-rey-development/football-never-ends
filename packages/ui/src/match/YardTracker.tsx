import type { ReactNode } from "react";
import type { MatchSide } from "./MatchParts.tsx";

export type YardTick = { at: number; label: ReactNode; mid?: boolean };

export type YardDrive = { side: MatchSide; left: number; width: number };

type YardTrackerProps = {
	ticks: readonly YardTick[];
	drive?: YardDrive;
	firstDown?: number;
	ball: { side: MatchSide; at: number };
};

const percent = (value: number) => `${value}%`;

type YardBarProps = Pick<
	YardTrackerProps,
	"ticks" | "drive" | "firstDown" | "ball"
>;

const DriveSpan = ({ drive }: { drive: YardDrive }) => (
	<u
		className={`drive t${drive.side}`}
		style={{ left: percent(drive.left), width: percent(drive.width) }}
	/>
);

const YardBar = ({ ticks, drive, firstDown, ball }: YardBarProps) => (
	<div className="bar">
		<span className="ez t1" />
		<span className="ez t0" />
		{ticks.map((tick) => (
			<s
				key={tick.at}
				className={tick.mid ? "mid" : undefined}
				style={{ left: percent(tick.at) }}
			/>
		))}
		{drive ? <DriveSpan drive={drive} /> : null}
		{firstDown === undefined ? null : (
			<b className="fd" style={{ left: percent(firstDown) }} />
		)}
		<i className={`ball t${ball.side}`} style={{ left: percent(ball.at) }} />
	</div>
);

const YardNums = ({ ticks }: { ticks: readonly YardTick[] }) => (
	<div className="nums">
		{ticks.map((tick) => (
			<span key={tick.at} style={{ left: percent(tick.at) }}>
				{tick.label}
			</span>
		))}
	</div>
);

// A thin strip of the whole field under the scoreboard with the end zones, yard ticks, the drive so far, the first down line and the ball. Every position is a percent of the strip's width
export const YardTracker = ({
	ticks,
	drive,
	firstDown,
	ball,
}: YardTrackerProps) => (
	<div className="mc-trk" aria-hidden>
		<YardBar ticks={ticks} drive={drive} firstDown={firstDown} ball={ball} />
		<YardNums ticks={ticks} />
	</div>
);
