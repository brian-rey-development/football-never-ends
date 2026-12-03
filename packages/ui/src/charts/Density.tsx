import { clamp } from "@fne/kernel";
import { useId } from "react";
import type { Domain } from "./scale.ts";
import { densityCurve, summarize } from "./densityMath.ts";

const WIDTH = 200;
const HEIGHT = 32;

const xOf = (value: number, [lo, hi]: Domain) =>
	((value - lo) / (hi - lo)) * WIDTH;

const clampX = (x: number) => clamp(x, 0, WIDTH);

export type DensitySubject = { value: number; label: string };

const VLine = ({ x, className }: { x: number; className: string }) => (
	<line
		className={className}
		x1={x}
		x2={x}
		y1={0}
		y2={HEIGHT}
		vectorEffect="non-scaling-stroke"
	/>
);

const areaPath = (ys: number[]) => {
	const step = WIDTH / (ys.length - 1);
	const points = ys.map(
		(y, i) =>
			`${(i * step).toFixed(1)},${(HEIGHT - y * (HEIGHT - 2)).toFixed(1)}`,
	);
	return `M0,${HEIGHT} L${points.join(" L")} L${WIDTH},${HEIGHT} Z`;
};

type MidBandClipProps = {
	id: string;
	summary: NonNullable<ReturnType<typeof summarize>>;
	domain: Domain;
};

const MidBandClip = ({ id, summary, domain }: MidBandClipProps) => {
	const q1 = xOf(summary.q1, domain);
	return (
		<clipPath id={id}>
			<rect
				x={q1}
				y={0}
				width={Math.max(xOf(summary.q3, domain) - q1, 1)}
				height={HEIGHT}
			/>
		</clipPath>
	);
};

// The league's spread of one measure: the curve shows where players bunch up, the shaded band is the middle half and the line is the median. A subject is an accent line, and a reference such as the position average is a dashed one
export const Density = ({
	values,
	domain,
	label,
	subject,
	reference,
}: {
	values: readonly number[];
	domain: Domain;
	label: string;
	subject?: DensitySubject;
	reference?: number;
}) => {
	const clipId = useId();
	const summary = summarize(values);
	if (!summary) {
		return null;
	}
	const ys = densityCurve(values, domain);
	const median = xOf(summary.median, domain);
	return (
		<svg
			className="ds-density"
			viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
			preserveAspectRatio="none"
			role="img"
			aria-label={subject ? `${label}. ${subject.label}` : label}
		>
			<MidBandClip id={clipId} summary={summary} domain={domain} />
			<path className="ds-density-all" d={areaPath(ys)} />
			<path
				className="ds-density-mid"
				d={areaPath(ys)}
				clipPath={`url(#${clipId})`}
			/>
			{reference === undefined ? null : (
				<VLine className="ds-density-ref" x={clampX(xOf(reference, domain))} />
			)}
			<VLine className="ds-density-median" x={median} />
			{subject ? (
				<VLine
					className="ds-density-subject"
					x={clampX(xOf(subject.value, domain))}
				/>
			) : null}
		</svg>
	);
};
