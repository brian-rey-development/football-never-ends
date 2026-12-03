import clsx from "clsx";
import type { ReactNode } from "react";
import { VisuallyHidden } from "../text/VisuallyHidden.tsx";
import { STEPS, step, type HeatScale } from "./heatmapMath.ts";

export type HeatRow = { key: string; label: ReactNode; subject?: boolean };
export type HeatCol = { key: string; label: ReactNode };
export type HeatCell = { value: number; text?: string; title?: string };

const STEP_LIST = Array.from({ length: STEPS }, (_, i) => i + 1);

const cellKind = (scale: HeatScale) =>
	scale.kind === "diverging" ? "ds-heat-div" : "ds-heat-seq";

const HeatLegend = ({ low, high }: { low: string; high: string }) => (
	<div className="ds-heat-legend" aria-hidden="true">
		<span>{low}</span>
		{STEP_LIST.map((n) => (
			<i key={n} className={`ds-heat-s${n}`} />
		))}
		<span>{high}</span>
	</div>
);

const HeatBody = ({
	rows,
	cols,
	cell,
	scale,
	higherIsBetter,
	showValues,
	format,
}: {
	rows: Props["rows"];
	cols: Props["cols"];
	cell: Props["cell"];
	scale: HeatScale;
	higherIsBetter: boolean;
	showValues: boolean;
	format: Props["format"];
}) => (
	<tbody>
		{rows.map((row) => (
			<tr key={row.key} className={clsx(row.subject && "ds-heat-subject")}>
				<th scope="row">{row.label}</th>
				{cols.map((col) => {
					const data = cell(row.key, col.key);
					if (!data) {
						return <td key={col.key} className="ds-heat-empty" />;
					}
					const text = data.text ?? format(data.value);
					return (
						<td
							key={col.key}
							className={`ds-heat-s${step(data.value, scale, higherIsBetter)}`}
							title={data.title ?? text}
						>
							{showValues ? text : <VisuallyHidden>{text}</VisuallyHidden>}
						</td>
					);
				})}
			</tr>
		))}
	</tbody>
);

type Props = {
	rows: readonly HeatRow[];
	cols: readonly HeatCol[];
	cell: (rowKey: string, colKey: string) => HeatCell | undefined;
	scale: HeatScale;
	higherIsBetter?: boolean;
	label: string;
	showValues?: boolean;
	format: (value: number) => string;
	legend?: { low: string; high: string };
};

// A grid of two dimensions colored by one measure: head-to-head win percent, ranks by position unit, schedule difficulty. Every cell prints its figure, so color only adds the pattern
export const Heatmap = ({
	rows,
	cols,
	cell,
	scale,
	higherIsBetter = true,
	label,
	showValues = true,
	format,
	legend,
}: Props) => (
	<div className={clsx("ds-heat", cellKind(scale))}>
		<div className="ds-heat-scroll">
			<table className="ds-heat-table">
				<caption className="ds-sr-only">{label}</caption>
				<thead>
					<tr>
						<td />
						{cols.map((col) => (
							<th key={col.key} scope="col">
								{col.label}
							</th>
						))}
					</tr>
				</thead>
				<HeatBody
					rows={rows}
					cols={cols}
					cell={cell}
					scale={scale}
					higherIsBetter={higherIsBetter}
					showValues={showValues}
					format={format}
				/>
			</table>
		</div>
		{legend ? <HeatLegend low={legend.low} high={legend.high} /> : null}
	</div>
);
