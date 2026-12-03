import type { CSSProperties } from "react";

const PCT = 100;

const positionOf = (value: number, lo: number, hi: number) =>
	hi === lo ? PCT / 2 : ((value - lo) / (hi - lo)) * PCT;

const at = (left: number): CSSProperties => ({ left: `${left}%` });

type DotStripProps = {
	values: readonly number[];
	subject: number;
	median?: number;
	label: string;
};

// Every team's value of one measure on a line, in real units: the subject is the large dot and the tick is the league median, so where it sits reads without a percentile
export const DotStrip = ({ values, subject, median, label }: DotStripProps) => {
	const lo = Math.min(subject, ...values);
	const hi = Math.max(subject, ...values);
	return (
		<span className="ds-dots" role="img" aria-label={label}>
			{values.map((value, i) => (
				<i key={i} style={at(positionOf(value, lo, hi))} />
			))}
			{median === undefined ? null : (
				<i className="ds-dots-median" style={at(positionOf(median, lo, hi))} />
			)}
			<i className="ds-dots-subject" style={at(positionOf(subject, lo, hi))} />
		</span>
	);
};
