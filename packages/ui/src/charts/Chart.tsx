import clsx from "clsx";
import type { ReactNode } from "react";
import { useSize, type Domain } from "./scale.ts";

export type Margin = {
	top: number;
	right: number;
	bottom: number;
	left: number;
};

export type Plot = {
	width: number;
	height: number;
	inner: { width: number; height: number };
	margin: Margin;
};

const DEFAULT_MARGIN: Margin = {
	top: 16,
	right: 16,
	bottom: 28,
	left: 40,
};

const TICK_GAP = 8;
const X_LABEL_Y = 18;

// The measured box every chart draws in, cartesian or polar, so text, tooltips and overflow behave the same in all of them. With fill it grows to the height its panel has left, never below the height asked for, so a chart beside a taller panel leaves no empty band under it
export const ChartBox = ({
	height,
	label,
	children,
	overlay,
	fill,
}: {
	height: number;
	label: string;
	children: (width: number, height: number) => ReactNode;
	overlay?: ReactNode;
	fill?: boolean;
}) => {
	const box = useSize<HTMLDivElement>(0);
	const drawn = fill ? Math.max(height, box.height) : height;
	return (
		<div
			className={clsx("ds-chart", fill && "ds-chart-fill")}
			style={fill ? { minHeight: height } : undefined}
			ref={box.ref}
		>
			<svg width={box.width} height={drawn} role="img" aria-label={label}>
				{children(box.width, drawn)}
			</svg>
			{overlay}
		</div>
	);
};

export const Frame = ({
	height,
	margin = DEFAULT_MARGIN,
	label,
	children,
	overlay,
	fill,
}: {
	height: number;
	margin?: Margin;
	label: string;
	children: (plot: Plot) => ReactNode;
	overlay?: ReactNode;
	fill?: boolean;
}) => (
	<ChartBox height={height} label={label} overlay={overlay} fill={fill}>
		{(width, drawn) => {
			const inner = {
				width: Math.max(0, width - margin.left - margin.right),
				height: Math.max(0, drawn - margin.top - margin.bottom),
			};
			return (
				<g transform={`translate(${margin.left},${margin.top})`}>
					{children({ width, height: drawn, inner, margin })}
				</g>
			);
		}}
	</ChartBox>
);

type YGridProps = {
	values: number[];
	y: (v: number) => number;
	width: number;
	format: (v: number) => string;
};

// Solid hairlines with their value at the left edge. Grid lines are never dashed; dashes belong to reference lines
export const YGrid = ({ values, y, width, format }: YGridProps) => (
	<g>
		{values.map((value) => (
			<g key={value} transform={`translate(0,${y(value)})`}>
				<line className="ds-gridline" x2={width} />
				<text className="ds-tick" x={-TICK_GAP} dy="0.32em" textAnchor="end">
					{format(value)}
				</text>
			</g>
		))}
	</g>
);

export const XAxis = ({
	values,
	x,
	height,
	width,
	format,
}: {
	values: number[];
	x: (v: number) => number;
	height: number;
	width: number;
	format: (v: number) => string;
}) => (
	<g transform={`translate(0,${height})`}>
		<line className="ds-axis" x2={width} />
		{values.map((value) => (
			<text
				key={value}
				className="ds-tick"
				x={x(value)}
				y={X_LABEL_Y}
				textAnchor="middle"
			>
				{format(value)}
			</text>
		))}
	</g>
);

const X_TITLE_OFFSET = 44;

// The x axis title, centred under the plot. Columns sit it a little higher because their ticks are labels, not numbers
export const XTitle = ({
	plot,
	text,
	offset = X_TITLE_OFFSET,
}: {
	plot: Plot;
	text: string | undefined;
	offset?: number;
}) =>
	text === undefined ? null : (
		<text
			className="ds-label"
			x={plot.inner.width / 2}
			y={plot.inner.height + offset}
			textAnchor="middle"
		>
			{text}
		</text>
	);

export type RefTone = "ink" | "muted";

const REF_CLASS: Record<RefTone, string> = {
	ink: "ds-ref ds-ref-ink",
	muted: "ds-ref",
};

// A comparison line: league average, median, line of scrimmage, 50 percent. One dash pattern for every chart
export const RefLine = ({
	x1 = 0,
	x2 = x1,
	y1 = 0,
	y2 = y1,
	tone = "muted",
}: {
	x1?: number;
	x2?: number;
	y1?: number;
	y2?: number;
	tone?: RefTone;
}) => <line className={REF_CLASS[tone]} x1={x1} x2={x2} y1={y1} y2={y2} />;

export type ChartTip = { left: number; top: number; content: ReactNode };

export const ChartTooltip = ({ tip }: { tip: ChartTip | undefined }) =>
	tip ? (
		<div className="ds-chart-tip" style={{ left: tip.left, top: tip.top }}>
			{tip.content}
		</div>
	) : null;

export const padDomain = (dom: Domain, share: number): Domain => {
	const pad = (dom[1] - dom[0]) * share;
	return [dom[0] - pad, dom[1] + pad];
};
