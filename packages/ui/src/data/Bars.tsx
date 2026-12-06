import { clamp, snapRange } from "@fne/kernel";
import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";
import { rangeText } from "../text/format.ts";
import type { Domain } from "../charts/scale.ts";

const PERCENT = 100;

const percentOf = (value: number, [lo, hi]: Domain) =>
	clamp(((value - lo) / (hi - lo)) * PERCENT, 0, PERCENT);

export type BarTone = "accent" | "grey" | "better" | "worse";

const TONE_CLASS: Record<BarTone, string> = {
	accent: "ds-tone-accent",
	grey: "ds-tone-grey",
	better: "ds-tone-better",
	worse: "ds-tone-worse",
};

type MeterProps = {
	value: number;
	domain?: Domain;
	tone?: BarTone;
	reference?: number;
};

// One amount on a shared scale: salaries, shares, snap counts. The subject is accent, every other bar grey. The reference tick marks a comparison such as the league average
export const Meter = ({
	value,
	domain = [0, 1],
	tone = "grey",
	reference,
}: MeterProps) => (
	<span className="ds-meter">
		<i
			className={TONE_CLASS[tone]}
			style={{ width: `${percentOf(value, domain)}%` }}
		/>
		{reference !== undefined ? (
			<b
				className="ds-meter-ref"
				style={{ left: `${percentOf(reference, domain)}%` }}
			/>
		) : null}
	</span>
);

const HALF = 50;

// "result" colors the bar by the outcome its sign stands for, as a point margin: positive is a win, negative a loss
export type DivergeTone = BarTone | "result";

const divergeClass = (tone: DivergeTone, value: number) => {
	if (tone !== "result") {
		return TONE_CLASS[tone];
	}
	return value < 0 ? "ds-tone-loss" : "ds-tone-win";
};

type DivergingBarProps = {
	value: number;
	max: number;
	tone?: DivergeTone;
};

// A signed amount from a center line, such as EPA added or allowed. The domain is symmetric so equal amounts draw equal lengths on both sides
export const DivergingBar = ({
	value,
	max,
	tone = "grey",
}: DivergingBarProps) => {
	const length = max > 0 ? Math.min(HALF, (Math.abs(value) / max) * HALF) : 0;
	return (
		<span className="ds-diverge">
			<i
				className={divergeClass(tone, value)}
				style={{
					left: `${value < 0 ? HALF - length : HALF}%`,
					width: `${length}%`,
				}}
			/>
			<em />
		</span>
	);
};

export type Segment = {
	value: number;
	label: string;
	color?: string;
	tone?: BarTone;
};

const segmentStyle = (seg: Segment, total: number): CSSProperties => ({
	flexGrow: total > 0 ? seg.value / total : 1,
	...(seg.color ? { background: seg.color } : {}),
});

// Parts of one whole side by side: yard share, cap split, snap split. Each segment names itself for screen readers
export const SplitBar = ({ segments }: { segments: Segment[] }) => {
	const total = segments.reduce((sum, seg) => sum + seg.value, 0);
	return (
		<span className="ds-split">
			{segments
				.filter((seg) => seg.value > 0)
				.map((seg) => (
					<i
						key={seg.label}
						className={seg.tone ? TONE_CLASS[seg.tone] : undefined}
						style={segmentStyle(seg, total)}
						title={seg.label}
					/>
				))}
		</span>
	);
};

// A range widens outward to multiples of the step and never collapses to one value, so a rounded estimate never looks more precise than it is
export const roundRangeTo = ([lo, hi]: Domain, step: number): Domain =>
	snapRange({ lo, hi }, step);

const bandStyle = (
	range: Domain,
	domain: Domain,
	step: number,
): CSSProperties => {
	const [lo, hi] = roundRangeTo(range, step);
	const left = percentOf(lo, domain);
	return { left: `${left}%`, width: `${percentOf(hi, domain) - left}%` };
};

type RangeBarProps = {
	range: Domain;
	step: number;
	domain?: Domain;
	reference?: number;
	behind?: Domain;
	muted?: boolean;
};

// A range rounded outward to the step on a fixed scale, with an optional earlier or consensus range and a reference line. Never a midpoint
export const RangeBar = ({
	range,
	step,
	domain = [0, 100],
	reference,
	behind,
	muted,
}: RangeBarProps) => (
	<span
		className={clsx("ds-range", muted && "ds-range-muted")}
		aria-label={rangeText(...roundRangeTo(range, step))}
		role="img"
	>
		{behind ? <u style={bandStyle(behind, domain, step)} /> : null}
		<i style={bandStyle(range, domain, step)} />
		{reference !== undefined ? (
			<em style={{ left: `${percentOf(reference, domain)}%` }} />
		) : null}
	</span>
);

// Tick labels placed under a bar on the same scale
export const Ticks = ({
	values,
	domain,
	format = String,
}: {
	values: readonly number[];
	domain: Domain;
	format?: (value: number) => string;
}) => (
	<span className="ds-ticks" aria-hidden="true">
		{values.map((value) => (
			<span key={value} style={{ left: `${percentOf(value, domain)}%` }}>
				{format(value)}
			</span>
		))}
	</span>
);

// A range bar followed by its label, for a table cell where bars share one width
export const RangeCell = ({ children }: { children: ReactNode }) => (
	<span className="ds-cell-range">{children}</span>
);

// A column title with tick labels under it, on the same width as the range bars below
export const ScaleHead = ({
	label,
	values,
	domain,
}: {
	label: ReactNode;
	values: readonly number[];
	domain: Domain;
}) => (
	<>
		{label}
		<span className="ds-head-scale">
			<Ticks values={values} domain={domain} />
		</span>
	</>
);
