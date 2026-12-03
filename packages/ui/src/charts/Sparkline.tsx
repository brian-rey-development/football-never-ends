import clsx from "clsx";
import {
	bandExtent,
	bandPath,
	linePath,
	sparkDomain,
	sparkPoints,
	sparkY,
	stripShare,
	symmetricCap,
	SPARK_SPAN,
	type Band,
} from "./sparklineMath.ts";
import type { Domain } from "./scale.ts";

type SparkBase = {
	label: string;
	reference?: number;
	domain?: Domain;
	subject?: boolean;
};

type LineSpark = SparkBase & { values: readonly number[]; band?: undefined };
type BandSpark = SparkBase & { band: readonly Band[]; values?: undefined };

const UNIT = SPARK_SPAN;

const dotStyle = (x: number, y: number) => ({
	left: `calc(var(--spark-pad) + (100% - 2 * var(--spark-pad)) * ${x / UNIT})`,
	top: `calc(var(--spark-pad) + (100% - 2 * var(--spark-pad)) * ${y / UNIT})`,
});

type ShapeProps = {
	props: LineSpark | BandSpark;
	domain: Domain;
};

const Shape = ({ props, domain }: ShapeProps) => {
	if (props.band) {
		const d = bandPath(props.band, domain);
		return d ? <path className="ds-spark-band" d={d} /> : null;
	}
	if (props.values.length < 2) {
		return null;
	}
	return (
		<path
			className="ds-spark-line"
			d={linePath(sparkPoints(props.values, domain))}
			vectorEffect="non-scaling-stroke"
		/>
	);
};

const EndDot = ({
	values,
	domain,
}: {
	values: readonly number[];
	domain: Domain;
}) => {
	const last = sparkPoints(values.slice(-1), domain)[0];
	const x = values.length < 2 ? UNIT / 2 : UNIT;
	return last ? (
		<i className="ds-spark-dot" style={dotStyle(x, last.y)} />
	) : null;
};

// One measure over time in a table cell, such as a quarterback's EPA per play by week. Pass the same domain to every row so rows compare. A band draws a scouted range as a shaded area and never as a precise line
export const Sparkline = (props: LineSpark | BandSpark) => {
	const { label, reference, subject } = props;
	const series = props.band ? bandExtent(props.band) : props.values;
	if (series.length === 0) {
		return null;
	}
	const domain = sparkDomain(series, reference, props.domain);
	return (
		<span
			className={clsx("ds-spark", subject && "ds-spark-subject")}
			role="img"
			aria-label={label}
		>
			<svg
				viewBox={`0 0 ${UNIT} ${UNIT}`}
				preserveAspectRatio="none"
				aria-hidden
			>
				{reference === undefined ? null : (
					<line
						className="ds-spark-ref"
						x1={0}
						x2={UNIT}
						y1={sparkY(reference, domain)}
						y2={sparkY(reference, domain)}
						vectorEffect="non-scaling-stroke"
					/>
				)}
				<Shape props={props} domain={domain} />
			</svg>
			{props.band ? null : <EndDot values={props.values} domain={domain} />}
		</span>
	);
};

export type FormResult = "W" | "L" | "T";

const FORM_CLASS: Record<FormResult, string> = {
	W: "ds-form-win",
	L: "ds-form-loss",
	T: "ds-form-tie",
};

type StripProps = {
	label: string;
	cells: { key: number; className: string; share?: number }[];
};

const Strip = ({ label, cells }: StripProps) => (
	<span className="ds-form" role="img" aria-label={label}>
		{cells.map((cell) => (
			<b key={cell.key} className="ds-form-cell">
				<i
					className={cell.className}
					style={
						cell.share === undefined
							? undefined
							: { height: `${Math.abs(cell.share) * 50}%` }
					}
				/>
			</b>
		))}
	</span>
);

// Recent results, oldest at the left and newest at the right. A win rises above the center line, a loss drops below it and a tie is a short dash, so the result never depends on color
export const FormStrip = ({
	results,
	label,
}: {
	results: readonly FormResult[];
	label: string;
}) =>
	results.length === 0 ? null : (
		<Strip
			label={label}
			cells={results.map((result, key) => ({
				key,
				className: FORM_CLASS[result],
			}))}
		/>
	);

type MarginStripProps = {
	margins: readonly number[];
	label: string;
	max?: number;
};

// The same strip with each bar as tall as the margin of the game. Give every row the same max so heights compare across rows
export const MarginStrip = ({ margins, label, max }: MarginStripProps) => {
	if (margins.length === 0) {
		return null;
	}
	const cap = max ?? symmetricCap(margins);
	return (
		<Strip
			label={label}
			cells={margins.map((margin, key) => {
				const kind: FormResult = margin > 0 ? "W" : margin < 0 ? "L" : "T";
				const share = kind === "T" ? undefined : stripShare(margin, cap);
				return { key, className: FORM_CLASS[kind], share };
			})}
		/>
	);
};
