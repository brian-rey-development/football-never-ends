import type { ReactNode } from "react";
import type { StatRow } from "./model.ts";

const FULL = 100;

// Each pair shares its own scale, from zero to the larger of the two figures
const widthOf = (row: StatRow, value: number) => {
	const max = Math.max(row.away.value, row.home.value);
	return { width: `${max > 0 ? (value / max) * FULL : 0}%` };
};

// Both teams on one line with the stat named between them, each bar growing out from the middle in its team's color
export const MirrorBars = ({
	rows,
	label,
	head,
}: {
	rows: StatRow[];
	label: string;
	head: ReactNode;
}) => (
	<div className="cg-mirror" role="list" aria-label={label}>
		<div className="cg-mirror-head" aria-hidden="true">
			{head}
		</div>
		{rows.map((row) => (
			<div key={row.key} role="listitem" className="cg-mirror-row">
				<span className="cg-mirror-value">{row.away.text}</span>
				<span className="cg-mirror-track cg-away">
					<i style={widthOf(row, row.away.value)} />
				</span>
				<span className="cg-mirror-label">{row.label}</span>
				<span className="cg-mirror-track cg-home">
					<i style={widthOf(row, row.home.value)} />
				</span>
				<span className="cg-mirror-value">{row.home.text}</span>
			</div>
		))}
	</div>
);

// A category's rates for both teams, the away bar over the home bar, with the two figures after them
export const PairBars = ({
	rows,
	title,
}: {
	rows: StatRow[];
	title: string;
}) => (
	<div className="cg-pairs">
		<h3 className="ds-section">{title}</h3>
		<div role="list" aria-label={title}>
			{rows.map((row) => (
				<div key={row.key} role="listitem" className="cg-pair-row">
					<span className="cg-pair-label">{row.label}</span>
					<span className="cg-pair-bars">
						<i className="cg-away" style={widthOf(row, row.away.value)} />
						<i className="cg-home" style={widthOf(row, row.home.value)} />
					</span>
					<span className="cg-pair-value cg-away-ink">{row.away.text}</span>
					<span className="cg-pair-value cg-home-ink">{row.home.text}</span>
				</div>
			))}
		</div>
	</div>
);
