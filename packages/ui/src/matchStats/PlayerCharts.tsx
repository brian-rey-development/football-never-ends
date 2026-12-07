import type { ReactNode } from "react";
import { MatchHeading, type MatchSide } from "../match/MatchParts.tsx";

export type ShareRow = {
	key: number;
	name: string;
	share: number;
	text: string;
};

export type DropbackSegment = { key: string; count: number; title: string };

export type DropbackRow = {
	key: number;
	name: string;
	segments: readonly DropbackSegment[];
};

export type DropbackOutcome = { key: string; label: string };

// One team's player panels, which set the team ink for every mark in them
export const PlayerStack = ({
	side,
	children,
}: {
	side: MatchSide;
	children: ReactNode;
}) => <div className={`mc-stack t${side}`}>{children}</div>;

// A player table with a chart of the same players beside it, stacking on a narrow screen
export const PlayerSplit = ({ children }: { children: ReactNode }) => (
	<div className="mc-split players ds-column-table">{children}</div>
);

type ShareBarsProps = { title: string; rows: readonly ShareRow[] };

const ShareLine = ({ row }: { row: ShareRow }) => (
	<li>
		<span>{row.name}</span>
		<i>
			<u style={{ width: `${row.share * 100}%` }} />
		</i>
		<b>{row.text}</b>
	</li>
);

// Each player's part of one total, such as carries, as a bar and a percentage
export const ShareBars = ({ title, rows }: ShareBarsProps) => (
	<div className="mc-shares">
		<MatchHeading>{title}</MatchHeading>
		<ul>
			{rows.map((row) => (
				<ShareLine key={row.key} row={row} />
			))}
		</ul>
	</div>
);

type DropbackBarsProps = {
	title: string;
	outcomes: readonly DropbackOutcome[];
	rows: readonly DropbackRow[];
};

const DropbackLine = ({ row }: { row: DropbackRow }) => (
	<div className="mc-db-row">
		<span>{row.name}</span>
		<span className="mc-db-bar">
			{row.segments.map((segment) => (
				<i
					key={segment.key}
					className={segment.key}
					style={{ flexGrow: segment.count }}
					title={segment.title}
				>
					{segment.count}
				</i>
			))}
		</span>
	</div>
);

const DropbackKey = ({
	outcomes,
}: {
	outcomes: readonly DropbackOutcome[];
}) => (
	<div className="ds-key">
		{outcomes.map((outcome) => (
			<span key={outcome.key}>
				<i className={`mc-db-key ${outcome.key}`} />
				{outcome.label}
			</span>
		))}
	</div>
);

// How each passer's dropbacks ended, one bar per passer split by outcome, with a key of the outcomes
export const DropbackBars = ({ title, outcomes, rows }: DropbackBarsProps) => (
	<div className="mc-dropbacks">
		<MatchHeading>{title}</MatchHeading>
		{rows.map((row) => (
			<DropbackLine key={row.key} row={row} />
		))}
		<DropbackKey outcomes={outcomes} />
	</div>
);
