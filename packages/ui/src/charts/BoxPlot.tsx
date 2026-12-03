import clsx from "clsx";
import type { ReactNode } from "react";
import { niceDomain, percentOf, ticks } from "./scale.ts";
import { Ticks } from "../data/Bars.tsx";
import type { Domain } from "./scale.ts";
import { boxStats, type BoxStats, type Whisker } from "./boxMath.ts";

export type BoxRow = {
	key: string;
	label: ReactNode;
	values: readonly number[];
	subject?: number;
	muted?: boolean;
};

export type BoxHead = { label: ReactNode; box: ReactNode; value?: ReactNode };

type Props = {
	rows: readonly BoxRow[];
	domain?: Domain;
	format: (value: number) => string;
	label: string;
	head?: BoxHead;
	whisker?: Whisker;
	value?: (row: BoxRow, stats: BoxStats | undefined) => ReactNode;
	describe?: (row: BoxRow, stats: BoxStats) => string;
};

const TICK_COUNT = 4;

const sharedDomain = (rows: readonly BoxRow[], whisker: Whisker): Domain => {
	const ends = rows.flatMap((row) => {
		const stats = boxStats(row.values, whisker);
		const subject = row.subject === undefined ? [] : [row.subject];
		return stats ? [stats.low, stats.high, ...subject] : subject;
	});
	return ends.length === 0 ? [0, 1] : niceDomain(ends, TICK_COUNT);
};

const spanStyle = (lo: number, hi: number, domain: Domain) => ({
	left: `${percentOf(lo, domain)}%`,
	width: `${percentOf(hi, domain) - percentOf(lo, domain)}%`,
});

const BoxTrack = ({
	row,
	stats,
	domain,
	text,
}: {
	row: BoxRow;
	stats: BoxStats | undefined;
	domain: Domain;
	text: string | undefined;
}) => (
	<span
		className={clsx("ds-boxplot-track", row.muted && "ds-boxplot-muted")}
		role="img"
		aria-label={text}
	>
		{stats ? (
			<>
				<i
					className="ds-boxplot-whisker"
					style={spanStyle(stats.low, stats.high, domain)}
				/>
				<b
					className="ds-boxplot-box"
					style={spanStyle(stats.q1, stats.q3, domain)}
				/>
				<em
					className="ds-boxplot-median"
					style={{ left: `${percentOf(stats.median, domain)}%` }}
				/>
			</>
		) : null}
		{row.subject === undefined ? null : (
			<u
				className="ds-boxplot-subject"
				style={{ left: `${percentOf(row.subject, domain)}%` }}
			/>
		)}
	</span>
);

const defaultText = (
	row: BoxRow,
	stats: BoxStats,
	format: (v: number) => string,
) =>
	[stats.low, stats.q1, stats.median, stats.q3, stats.high]
		.map(format)
		.join(", ") + (row.subject === undefined ? "" : `, ${format(row.subject)}`);

// How one measure spreads across groups, such as career AV by draft round. The box is the middle half, the tick the median, the whiskers the 10th and 90th percentile, and a dot marks the subject
export const BoxPlot = ({
	rows,
	domain,
	format,
	label,
	head,
	whisker = "p10p90",
	value,
	describe,
}: Props) => {
	const dom = domain ?? sharedDomain(rows, whisker);
	const hasValue = value !== undefined || head?.value !== undefined;
	return (
		<div
			className={clsx("ds-boxplot", hasValue && "ds-boxplot-valued")}
			role="list"
			aria-label={label}
		>
			{head ? (
				<div className="ds-boxplot-row ds-boxplot-head">
					<span className="ds-boxplot-label">{head.label}</span>
					<span>{head.box}</span>
					{hasValue ? (
						<span className="ds-boxplot-value">{head.value}</span>
					) : null}
				</div>
			) : null}
			{rows.map((row) => {
				const stats = boxStats(row.values, whisker);
				const text = stats
					? (describe?.(row, stats) ?? defaultText(row, stats, format))
					: undefined;
				return (
					<div key={row.key} role="listitem" className="ds-boxplot-row">
						<span className="ds-boxplot-label">{row.label}</span>
						<BoxTrack row={row} stats={stats} domain={dom} text={text} />
						{hasValue ? (
							<span className="ds-boxplot-value">{value?.(row, stats)}</span>
						) : null}
					</div>
				);
			})}
			<div className="ds-boxplot-row ds-boxplot-axis" aria-hidden="true">
				<span />
				<Ticks values={ticks(dom, TICK_COUNT)} domain={dom} format={format} />
				{hasValue ? <span /> : null}
			</div>
		</div>
	);
};
