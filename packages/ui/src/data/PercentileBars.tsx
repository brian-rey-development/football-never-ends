import clsx from "clsx";
import type { ReactNode } from "react";
import { Tip } from "../text/Tip.tsx";

export type PercentileRow = {
	key: string;
	label: ReactNode;
	percentile: number | undefined;
	// A place and not a grade, such as how often a team passes, so it stays grey whatever the rank
	neutral?: boolean;
	value: ReactNode;
	median: ReactNode;
};

export type PercentileGroup = { name?: string; rows: PercentileRow[] };

export type PercentileHeads = {
	percentile: { label: string; tip: string };
	value: string;
	median: { label: string; tip: string };
	scale: readonly [string, string, string];
};

// Seven steps of a diverging scale. Literal class names, so PurgeCSS keeps every one
const TIER_BOUNDS = [
	[90, "ds-pctl-t7"],
	[80, "ds-pctl-t6"],
	[70, "ds-pctl-t5"],
	[60, "ds-pctl-t4"],
	[40, "ds-pctl-t3"],
	[20, "ds-pctl-t2"],
] as const;

const tierClass = (percentile: number) =>
	TIER_BOUNDS.find(([floor]) => percentile >= floor)?.[1] ?? "ds-pctl-t1";

const NEUTRAL_TIER = "ds-pctl-t3";

const trackClass = (percentile: number | undefined, neutral?: boolean) => {
	if (percentile === undefined) {
		return undefined;
	}
	return neutral ? NEUTRAL_TIER : tierClass(percentile);
};

// The one percentile mark in the app: a rail filled to the rank, a tick at the median and a circle holding the number. Lists and table cells use it alike
export const PercentileTrack = ({
	percentile,
	neutral,
}: {
	percentile: number | undefined;
	neutral?: boolean;
}) => (
	<span className={clsx("ds-pctl-track", trackClass(percentile, neutral))}>
		<span className="ds-pctl-rail" />
		{percentile === undefined ? null : (
			<span className="ds-pctl-fill" style={{ width: `${percentile}%` }} />
		)}
		<span className="ds-pctl-tick" />
		{percentile === undefined ? null : (
			<span className="ds-pctl-dot" style={{ left: `${percentile}%` }}>
				{percentile}
			</span>
		)}
	</span>
);

const Row = ({ row }: { row: PercentileRow }) => (
	<div role="listitem" className="ds-pctl-row">
		<span className="ds-pctl-label">{row.label}</span>
		<PercentileTrack percentile={row.percentile} neutral={row.neutral} />
		<span className="ds-pctl-value">{row.value}</span>
		<span className="ds-pctl-median">{row.median}</span>
	</div>
);

const Heads = ({
	heads,
	ranked,
}: {
	heads: PercentileHeads;
	ranked: boolean;
}) => (
	<>
		<div className="ds-pctl-row ds-pctl-head">
			<span className="ds-pctl-blank" />
			{ranked ? (
				<Tip tip={heads.percentile.tip}>{heads.percentile.label}</Tip>
			) : (
				<span className="ds-pctl-blank" />
			)}
			<span>{heads.value}</span>
			<Tip tip={heads.median.tip}>{heads.median.label}</Tip>
		</div>
		{ranked ? (
			<div className="ds-pctl-row ds-pctl-head" aria-hidden="true">
				<span className="ds-pctl-blank" />
				<span className="ds-pctl-scale">
					{heads.scale.map((word) => (
						<span key={word}>{word}</span>
					))}
				</span>
				<span className="ds-pctl-blank" />
				<span className="ds-pctl-blank" />
			</div>
		) : null}
	</>
);

const GroupRows = ({ group }: { group: PercentileGroup }) => (
	<>
		{group.name ? <h4 className="ds-pctl-group">{group.name}</h4> : null}
		{group.rows.map((row) => (
			<Row key={row.key} row={row} />
		))}
	</>
);

// One compact row per metric: a track filled to the percentile, a circle at its end holding the number, then the player's value and the position median. Groups share the columns, so every track starts and ends on the same line
export const PercentileBars = ({
	groups,
	heads,
	ranked,
	label,
}: {
	groups: PercentileGroup[];
	heads: PercentileHeads;
	ranked: boolean;
	label: string;
}) => (
	<div className="ds-pctl" role="list" aria-label={label}>
		<Heads heads={heads} ranked={ranked} />
		{groups.map((group, i) => (
			<GroupRows key={group.name ?? i} group={group} />
		))}
	</div>
);

export type SupportRow = {
	key: string;
	label: string;
	value: ReactNode;
	median: ReactNode;
};

type SupportTableProps = {
	rows: SupportRow[];
	heads: Pick<PercentileHeads, "value" | "median">;
	label: string;
};

// Figures that back the rankings, such as volume or overlapping rates, with a value and a median and no bar
export const SupportTable = ({ rows, heads, label }: SupportTableProps) => (
	<div className="ds-pctl-table" role="list" aria-label={label}>
		<div className="ds-pctl-row ds-pctl-head">
			<span />
			<span>{heads.value}</span>
			<Tip tip={heads.median.tip}>{heads.median.label}</Tip>
		</div>
		{rows.map((row) => (
			<div key={row.key} role="listitem" className="ds-pctl-row">
				<span className="ds-pctl-label">{row.label}</span>
				<span className="ds-pctl-value">{row.value}</span>
				<span className="ds-pctl-median">{row.median}</span>
			</div>
		))}
	</div>
);

// Rankings on the left and the figures that back them on the right, split by one hairline and no boxes. Narrow screens stack the two
export const PercentileLayout = ({
	main,
	side,
}: {
	main: ReactNode;
	side: ReactNode;
}) => (
	<div className="ds-pctl-layout">
		<section className="ds-pctl-main">{main}</section>
		<aside className="ds-pctl-side">{side}</aside>
	</div>
);

// A titled part of a percentile layout, with a note beside the title such as the size of the pool
export const PercentileSection = ({
	title,
	meta,
	children,
}: {
	title: string;
	meta?: string;
	children: ReactNode;
}) => (
	<section>
		<h3 className="ds-pctl-title">
			{title}
			{meta ? <span className="ds-pctl-meta">{meta}</span> : null}
		</h3>
		{children}
	</section>
);
