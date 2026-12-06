import clsx from "clsx";
import type { ReactNode } from "react";

export type BarRow = {
	key: string;
	rank?: number;
	label: ReactNode;
	note?: ReactNode;
	bar: ReactNode;
	value: ReactNode;
	subject?: boolean;
};

// The column names of a list whose bar and value measure different things, such as a figure and its percentile
export type BarHead = { label?: ReactNode; bar: ReactNode; value: ReactNode };

const COLUMNS_CLASS = {
	grades: "ds-barlist-grades",
	intervals: "ds-barlist-intervals",
};

const RankSpacer = ({ ranked }: { ranked: boolean }) =>
	ranked ? <span /> : null;

const BarListHead = ({ head, ranked }: { head: BarHead; ranked: boolean }) => (
	<div className="ds-barlist-row ds-barlist-head">
		<RankSpacer ranked={ranked} />
		<span className="ds-barlist-label">{head.label}</span>
		<span className="ds-barlist-bar">{head.bar}</span>
		<span className="ds-barlist-value">{head.value}</span>
	</div>
);

const BarListRow = ({ row }: { row: BarRow }) => (
	<div
		role="listitem"
		className={clsx("ds-barlist-row", row.subject && "ds-barlist-subject")}
	>
		{row.rank !== undefined ? (
			<span className="ds-barlist-rank">{row.rank}</span>
		) : null}
		<span className="ds-barlist-label">
			{row.label}
			{row.note ? <span className="ds-barlist-note">{row.note}</span> : null}
		</span>
		<span className="ds-barlist-bar">{row.bar}</span>
		<span className="ds-barlist-value">{row.value}</span>
	</div>
);

const BarListScale = ({
	scale,
	ranked,
}: {
	scale: ReactNode;
	ranked: boolean;
}) => (
	<div className="ds-barlist-row" aria-hidden="true">
		<RankSpacer ranked={ranked} />
		<span />
		<span className="ds-barlist-bar">{scale}</span>
		<span />
	</div>
);

// Label, bar, value: the one layout for every ranked or measured list. Columns are shared across rows, so every bar starts and ends on the same line
export const BarList = ({
	rows,
	scale,
	label,
	noteBelow,
	head,
	valueFirst,
	columns,
}: {
	rows: BarRow[];
	scale?: ReactNode;
	label: string;
	noteBelow?: boolean;
	head?: BarHead;
	valueFirst?: boolean;
	// Fixed column widths for a list whose values are grades or ranges, so the bars of several lists start on one line
	columns?: "grades" | "intervals";
}) => {
	const ranked = rows.some((row) => row.rank !== undefined);
	return (
		<div
			className={clsx(
				"ds-barlist",
				noteBelow && "ds-barlist-stacked",
				valueFirst && "ds-barlist-value-first",
				ranked && "ds-barlist-ranked",
				columns && COLUMNS_CLASS[columns],
			)}
			role="list"
			aria-label={label}
		>
			{head ? <BarListHead head={head} ranked={ranked} /> : null}
			{rows.map((row) => (
				<BarListRow key={row.key} row={row} />
			))}
			{scale ? <BarListScale scale={scale} ranked={ranked} /> : null}
		</div>
	);
};

export type PairedCell = { bar: ReactNode; value: ReactNode };

export type PairedBarRow = {
	key: string;
	label: ReactNode;
	left: PairedCell;
	right: PairedCell;
};

// The same rows measured twice on shared columns, such as offense and defense, so one label serves both bars
export const PairedBarList = ({
	rows,
	headings,
	label,
}: {
	rows: PairedBarRow[];
	headings: readonly [string, string];
	label: string;
}) => (
	<div className="ds-barlist ds-barlist-paired" role="list" aria-label={label}>
		<div className="ds-barlist-row ds-barlist-head" aria-hidden="true">
			<span />
			<span>{headings[0]}</span>
			<span />
			<span>{headings[1]}</span>
			<span />
		</div>
		{rows.map((row) => (
			<div key={row.key} role="listitem" className="ds-barlist-row">
				<span className="ds-barlist-label">{row.label}</span>
				<span className="ds-barlist-bar">{row.left.bar}</span>
				<span className="ds-barlist-value">{row.left.value}</span>
				<span className="ds-barlist-bar">{row.right.bar}</span>
				<span className="ds-barlist-value">{row.right.value}</span>
			</div>
		))}
	</div>
);
