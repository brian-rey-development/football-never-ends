import clsx from "clsx";
import { VisuallyHidden } from "../text/VisuallyHidden.tsx";
import { Meter, type BarTone } from "./Bars.tsx";

export type CountBar = {
	key: string;
	label: string;
	count: number;
	// Why the row matters, such as a roster need. The label turns the warning color, and the words go to screen readers and the hover tip, so the caller names flagged rows in visible text nearby too
	flag?: string;
	tone?: BarTone;
};

const Row = ({ row, max }: { row: CountBar; max: number }) => (
	<li className="ds-count-bar" title={row.flag}>
		<span
			className={clsx("ds-count-bar-label", row.flag && "ds-count-bar-flagged")}
		>
			{row.label}
			{row.flag ? <VisuallyHidden>{`, ${row.flag}`}</VisuallyHidden> : null}
		</span>
		<Meter value={row.count} domain={[0, max]} tone={row.tone ?? "accent"} />
		<span className="ds-count-bar-value">{row.count}</span>
	</li>
);

// Counts per category as short bars, as many to a line as the width allows and read across, so a dozen rows stay three or four lines tall. Every bar shares one scale, and a row at 0 still shows, so a gap reads as plainly as a strength
export const CountBars = ({
	rows,
	label,
}: {
	rows: readonly CountBar[];
	label: string;
}) => {
	const max = Math.max(1, ...rows.map((row) => row.count));
	return (
		<ul className="ds-count-bars" aria-label={label}>
			{rows.map((row) => (
				<Row key={row.key} row={row} max={max} />
			))}
		</ul>
	);
};
