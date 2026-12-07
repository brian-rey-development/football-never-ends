import type { ReactNode } from "react";
import { Meter, type BarTone } from "./Bars.tsx";

export type CountBar = {
	key: string;
	label: string;
	count: number;
	// A short word after the label that says why the row matters, such as a roster need
	note?: ReactNode;
	tone?: BarTone;
};

const DEFAULT_COLUMNS = 3;

const chunked = <T,>(rows: readonly T[], columns: number) => {
	const size = Math.max(1, Math.ceil(rows.length / columns));
	return Array.from({ length: Math.ceil(rows.length / size) }, (_, i) =>
		rows.slice(i * size, (i + 1) * size),
	);
};

const Row = ({ row, max }: { row: CountBar; max: number }) => (
	<li className="ds-count-bar">
		<span className="ds-count-bar-label">
			{row.label}
			{row.note ? <span className="ds-count-bar-note">{row.note}</span> : null}
		</span>
		<Meter value={row.count} domain={[0, max]} tone={row.tone ?? "accent"} />
		<span className="ds-count-bar-value">{row.count}</span>
	</li>
);

// Counts per category as short bars, flowed down a few columns so a dozen rows stay a few lines tall. Every bar shares one scale, and a row at 0 still shows, so a gap reads as plainly as a strength
export const CountBars = ({
	rows,
	label,
	columns = DEFAULT_COLUMNS,
}: {
	rows: readonly CountBar[];
	label: string;
	columns?: number;
}) => {
	const max = Math.max(1, ...rows.map((row) => row.count));
	return (
		<div className="ds-count-bars" role="group" aria-label={label}>
			{chunked(rows, columns).map((chunk) => (
				<ul key={chunk[0]?.key} className="ds-count-bars-column">
					{chunk.map((row) => (
						<Row key={row.key} row={row} max={max} />
					))}
				</ul>
			))}
		</div>
	);
};
