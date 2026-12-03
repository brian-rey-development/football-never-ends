import { pct } from "@fne/kernel";
import { copy, fill } from "../../copy.ts";
import { useState, type MouseEvent } from "react";
import { ChartTooltip, Frame, RefLine, YGrid, type ChartTip } from "@fne/ui";
import { linear } from "@fne/ui";

type Props = {
	values: number[];
	team: string;
	height: number;
	label: string;
};

const MARGIN = { top: 16, right: 16, bottom: 32, left: 44 };
const Y_TICKS = [0, 0.25, 0.5, 0.75, 1];
const HALF = 0.5;
const X_LABEL_Y = 22;
const SNAP_TICK = 25;

const pathOf = (
	values: number[],
	x: (i: number) => number,
	y: (v: number) => number,
) => values.map((v, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(v)}`).join("");

const snapTicks = (count: number) =>
	Array.from(
		{ length: Math.floor((count - 1) / SNAP_TICK) + 1 },
		(_, i) => i * SNAP_TICK,
	);

// One team's chance to win before every snap and at the final whistle, with even odds dashed
export const WinProbability = ({ values, team, height, label }: Props) => {
	const [tip, setTip] = useState<ChartTip>();
	return (
		<Frame
			height={height}
			label={label}
			margin={MARGIN}
			overlay={<ChartTooltip tip={tip} />}
		>
			{(plot) => {
				const last = Math.max(1, values.length - 1);
				const x = linear([0, last], [0, plot.inner.width]);
				const y = linear([0, 1], [plot.inner.height, 0]);
				const onMove = (e: MouseEvent<SVGRectElement>) => {
					const box = e.currentTarget.getBoundingClientRect();
					const i = Math.round(((e.clientX - box.left) / box.width) * last);
					const v = values[i];
					setTip(
						v === undefined
							? undefined
							: {
									left: x(i) + MARGIN.left,
									top: y(v) + MARGIN.top,
									content:
										i === last
											? fill(copy.viz.winProbability.final, {
													team,
													percent: pct(v),
												})
											: fill(copy.viz.winProbability.snap, {
													snap: i + 1,
													team,
													percent: pct(v),
												}),
								},
					);
				};
				return (
					<>
						<YGrid
							values={Y_TICKS}
							y={y}
							width={plot.inner.width}
							format={pct}
						/>
						<RefLine x2={plot.inner.width} y1={y(HALF)} />
						<g transform={`translate(0,${plot.inner.height})`}>
							<line className="ds-axis" x2={plot.inner.width} />
							{snapTicks(values.length).map((i) => (
								<text
									key={i}
									className="ds-tick"
									x={x(i)}
									y={X_LABEL_Y}
									textAnchor="middle"
								>
									{i === 0 ? copy.viz.winProbability.firstSnap : i + 1}
								</text>
							))}
						</g>
						<path className="ds-series" d={pathOf(values, x, y)} />
						<rect
							width={plot.inner.width}
							height={plot.inner.height}
							fill="transparent"
							onMouseMove={onMove}
							onMouseLeave={() => setTip(undefined)}
						/>
					</>
				);
			}}
		</Frame>
	);
};
